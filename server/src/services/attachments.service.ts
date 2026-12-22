import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { v4 as uuidv4 } from 'uuid';
import FileType from 'file-type';
import { BadRequestError } from '../utils/errors';
import { StorageService } from './storage.service';
import { config } from '../config/env';

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
];
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25MB for JSON/base64 uploads
const MAX_STREAM_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 500MB for direct Sonar video streams
const MAX_FILES_PER_BATCH = 100; // Unlimited / large batch support

const SAFE_CATEGORIES = new Set([
  'appointments',
  'patients',
  'reports',
  'prescriptions',
  'examination',
  'sonar',
]);

const EXT_MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.mkv': 'video/x-matroska',
};

export interface StoredAttachment {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  url: string;
  visitDate?: string;
  uploadedAt: Date;
}

export class AttachmentsService {
  private static normalizeVisitDate(rawDate?: string): string | undefined {
    const clean = String(rawDate || '').trim();
    const match = clean.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : undefined;
  }

  private static sanitizePatientDisplayName(rawName?: string): string | undefined {
    const cleaned = String(rawName || '')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
    return cleaned.length > 0 ? cleaned : undefined;
  }

  private static sanitizePatientDiskSlug(displayName?: string): string | undefined {
    if (!displayName) return undefined;
    const slug = displayName
      .replace(/\s+/g, '_')
      .replace(/\.+$/g, '')
      .replace(/^_+|_+$/g, '');
    return slug.length > 0 ? slug : undefined;
  }

  /**
   * Resolves the target upload directory on local disk
   */
  private static getTargetDir(category = 'appointments', subFolder?: string): string {
    const baseDir = StorageService.getBaseUploadDir();
    const targetDir = subFolder
      ? path.join(baseDir, category, subFolder)
      : path.join(baseDir, category);
    if (!fs.existsSync(targetDir)) {
      try {
        fs.mkdirSync(targetDir, { recursive: true });
      } catch (err) {
        console.warn('⚠️ [STORAGE] Directory creation warning:', err);
      }
    }
    return targetDir;
  }

  /**
   * Validates and saves an uploaded file (from base64 or raw buffer).
   * Verifies real file signature (magic bytes) to prevent forged file extensions.
   */
  static async saveFile(
    fileName: string,
    dataInput: string | Buffer,
    category = 'appointments',
  ): Promise<StoredAttachment> {
    let buffer: Buffer;

    if (Buffer.isBuffer(dataInput)) {
      buffer = dataInput;
    } else if (typeof dataInput === 'string') {
      // Handle base64 string or data URL
      const base64Data = dataInput.includes(';base64,')
        ? dataInput.split(';base64,')[1]
        : dataInput;
      buffer = Buffer.from(base64Data, 'base64');
    } else {
      throw new BadRequestError('Invalid file data provided');
    }

    if (buffer.length === 0) {
      throw new BadRequestError('Uploaded file is empty');
    }

    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestError('حجم الملف يتجاوز الحد الأقصى المسموح به (10 ميجابايت)');
    }

    // Inspect real file signature (magic bytes)
    const detectedType = await FileType.fromBuffer(buffer);
    if (!detectedType || !ALLOWED_MIME_TYPES.includes(detectedType.mime)) {
      throw new BadRequestError(
        'نوع الملف غير صالح أو تم التلاعب به. الصيغ المسموح بها هي صور (JPEG, PNG, WebP) وملفات PDF',
      );
    }

    const safeExt = detectedType.ext;
    const fileId = uuidv4();
    const storedFileName = `${fileId}.${safeExt}`;
    const safeOriginalName = path.basename(fileName || `attachment.${safeExt}`).substring(0, 100);

    // If S3 / Tigris cloud driver is explicitly enabled with valid credentials
    if (config.storage.driver === 's3' && config.storage.accessKeyId) {
      try {
        const uploadResult = await StorageService.uploadBuffer(
          buffer,
          storedFileName,
          detectedType.mime,
          category,
        );

        return {
          id: uploadResult.id,
          fileName: safeOriginalName,
          fileSize: buffer.length,
          mimeType: detectedType.mime,
          url: `/api/v1/attachments/file/${storedFileName}`,
          uploadedAt: new Date(),
        };
      } catch (s3Error: any) {
        console.warn('⚠️ [STORAGE] Tigris S3 upload failed, falling back to local disk:', s3Error?.message);
      }
    }

    // Local Disk Storage on Reception Server
    const targetDir = this.getTargetDir(category);
    const destinationPath = path.join(targetDir, storedFileName);

    await fs.promises.writeFile(destinationPath, buffer);

    return {
      id: fileId,
      fileName: safeOriginalName,
      fileSize: buffer.length,
      mimeType: detectedType.mime,
      url: `/api/v1/attachments/file/${storedFileName}`,
      uploadedAt: new Date(),
    };
  }

  static async saveMultipleFiles(
    files: Array<{ name: string; data: string | Buffer; category?: string }>,
    defaultCategory = 'appointments',
  ): Promise<StoredAttachment[]> {
    if (!Array.isArray(files) || files.length === 0) {
      throw new BadRequestError('No files provided');
    }

    if (files.length > MAX_FILES_PER_BATCH) {
      throw new BadRequestError(`الحد الأقصى المسموح به هو ${MAX_FILES_PER_BATCH} ملفات في المرة الواحدة`);
    }

    const results: StoredAttachment[] = [];
    for (const file of files) {
      const category = file.category || defaultCategory;
      const stored = await this.saveFile(file.name, file.data, category);
      results.push(stored);
    }

    return results;
  }

  /**
   * Streams a potentially large binary file (e.g. ultrasound/sonar video up to 500MB)
   * directly to disk without buffering the full payload in RAM, then verifies magic bytes.
   */
  static async saveStreamFile(
    stream: Readable,
    fileName: string,
    category = 'sonar',
    visitDate?: string,
    patientName?: string,
  ): Promise<StoredAttachment> {
    const safeCategory = SAFE_CATEGORIES.has(category) ? category : 'sonar';
    const cleanVisitDate = this.normalizeVisitDate(visitDate);
    const cleanPatientDisplay = this.sanitizePatientDisplayName(patientName);
    const cleanPatientDisk = this.sanitizePatientDiskSlug(cleanPatientDisplay);
    const targetDir = this.getTargetDir(safeCategory, cleanVisitDate);
    const fileId = uuidv4();
    const tempPath = path.join(targetDir, `.tmp-${fileId}`);
    let totalBytes = 0;

    try {
      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(tempPath);
        let settled = false;

        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          stream.unpipe(writeStream);
          writeStream.destroy();
          reject(err);
        };

        stream.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_STREAM_FILE_SIZE_BYTES) {
            fail(new BadRequestError('حجم ملف السونار يتجاوز الحد الأقصى المسموح به (500 ميجابايت)'));
          }
        });

        stream.on('error', fail);
        writeStream.on('error', fail);
        writeStream.on('finish', () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        });

        stream.pipe(writeStream);
      });

      if (totalBytes === 0) {
        throw new BadRequestError('Uploaded file is empty');
      }

      const detectedType = await FileType.fromFile(tempPath);
      const rawExt = path.extname(fileName || '').toLowerCase();

      let finalMime = detectedType?.mime || '';
      let safeExt = detectedType?.ext || '';

      // Some ultrasound capture devices emit valid MP4/AVI/MOV/BMP streams whose container brand maps cleanly
      if (!finalMime && EXT_MIME_MAP[rawExt]) {
        // Only allow fallback for video containers that FileType might not recognize (e.g. raw mpeg4/avi variants)
        if (['.avi', '.mkv', '.mov', '.mp4', '.m4v', '.webm'].includes(rawExt)) {
          finalMime = EXT_MIME_MAP[rawExt];
          safeExt = rawExt.replace(/^\./, '');
        }
      }

      if (finalMime === 'video/x-m4v') {
        finalMime = 'video/mp4';
        safeExt = 'mp4';
      }

      if (!finalMime || !ALLOWED_MIME_TYPES.includes(finalMime)) {
        throw new BadRequestError(
          'نوع الملف غير صالح أو تم التلاعب به. الصيغ المسموح بها هي فيديوهات وصور السونار وملفات PDF',
        );
      }

      const storedFileName =
        cleanPatientDisk && cleanVisitDate
          ? `${cleanPatientDisk}_${cleanVisitDate}_${fileId.slice(0, 8)}.${safeExt}`
          : cleanPatientDisk
          ? `${cleanPatientDisk}_${fileId.slice(0, 8)}.${safeExt}`
          : cleanVisitDate
          ? `${cleanVisitDate}_${fileId}.${safeExt}`
          : `${fileId}.${safeExt}`;
      const destinationPath = path.join(targetDir, storedFileName);
      await fs.promises.rename(tempPath, destinationPath);

      const safeOriginalName =
        cleanPatientDisplay && cleanVisitDate
          ? `${cleanPatientDisplay} - ${cleanVisitDate}.${safeExt}`
          : cleanPatientDisplay
          ? `${cleanPatientDisplay}.${safeExt}`
          : path
              .basename(fileName || `sonar-${fileId.slice(0, 8)}.${safeExt}`)
              .substring(0, 120);

      return {
        id: fileId,
        fileName: safeOriginalName,
        fileSize: totalBytes,
        mimeType: finalMime,
        url: `/api/v1/attachments/file/${encodeURIComponent(storedFileName)}`,
        ...(cleanVisitDate ? { visitDate: cleanVisitDate } : {}),
        uploadedAt: new Date(),
      };
    } catch (err) {
      if (fs.existsSync(tempPath)) {
        await fs.promises.unlink(tempPath).catch(() => {});
      }
      throw err;
    }
  }

  static getFilePath(filename: string): { filePath: string; mimeType: string } {
    // Sanitize filename to prevent directory traversal
    const safeName = path.basename(filename);
    const baseDir = StorageService.getBaseUploadDir();

    const candidateFolders = [
      'sonar',
      'appointments',
      'patients',
      'reports',
      'prescriptions',
      'examination',
      '',
    ];

    let foundPath: string | null = null;
    for (const folder of candidateFolders) {
      const candidate = folder ? path.join(baseDir, folder, safeName) : path.join(baseDir, safeName);
      if (fs.existsSync(candidate)) {
        foundPath = candidate;
        break;
      }
    }

    // البحث أيضاً داخل مجلدات التواريخ الفرعية في sonar/ أو appointments/ (مثل sonar/2026-12-21/...)
    if (!foundPath) {
      for (const parentFolder of ['sonar', 'appointments']) {
        const parentDir = path.join(baseDir, parentFolder);
        if (!fs.existsSync(parentDir)) continue;
        try {
          const subEntries = fs.readdirSync(parentDir, { withFileTypes: true });
          for (const entry of subEntries) {
            if (!entry.isDirectory()) continue;
            const nestedCandidate = path.join(parentDir, entry.name, safeName);
            if (fs.existsSync(nestedCandidate)) {
              foundPath = nestedCandidate;
              break;
            }
          }
        } catch {}
        if (foundPath) break;
      }
    }

    // Legacy fallback check
    if (!foundPath) {
      const legacyPath = path.resolve(process.cwd(), 'uploads/appointments', safeName);
      if (fs.existsSync(legacyPath)) {
        foundPath = legacyPath;
      }
    }

    if (!foundPath) {
      throw new BadRequestError('File not found');
    }

    const ext = path.extname(safeName).toLowerCase();

    return {
      filePath: foundPath,
      mimeType: EXT_MIME_MAP[ext] || 'application/octet-stream',
    };
  }
}
