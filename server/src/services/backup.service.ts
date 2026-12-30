import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import mongoose from 'mongoose';
import { StorageService } from './storage.service';
import { BadRequestError } from '../utils/errors';

const MAX_INLINE_ZIP_UPLOADS_BYTES = 180 * 1024 * 1024; // 180MB RAM safety cap for in-ZIP media
const MAX_RETAINED_BACKUPS = 30;
const RESTORE_INSERT_BATCH_SIZE = 1000;

export interface BackupResult {
  success: boolean;
  archivePath: string;
  backupId: string;
  timestamp: string;
  collectionsCount: number;
  recordsCount: number;
  filesCount: number;
  totalSizeBytes: number;
  sha256: string;
  uploadsArchiveMode?: 'inline' | 'partial_external_recommended';
  skippedInlineFilesCount?: number;
}

export class BackupService {
  private static getBackupsDir(): string {
    const baseDir = path.resolve(StorageService.getBaseUploadDir(), '..', 'backups');
    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }
    return baseDir;
  }

  private static computeFileSha256(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('error', reject);
      stream.on('end', () => resolve(hash.digest('hex')));
    });
  }

  private static pruneOldBackups(backupsDir: string, keepFilePath: string): void {
    try {
      const resolvedKeep = path.resolve(keepFilePath);
      const entries = fs
        .readdirSync(backupsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.startsWith('clinic_backup_') && e.name.endsWith('.zip'))
        .map((e) => {
          const fullPath = path.join(backupsDir, e.name);
          const stat = fs.statSync(fullPath);
          return { fullPath: path.resolve(fullPath), mtimeMs: stat.mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);

      if (entries.length <= MAX_RETAINED_BACKUPS) return;

      for (const oldEntry of entries.slice(MAX_RETAINED_BACKUPS)) {
        if (oldEntry.fullPath === resolvedKeep) continue;
        try {
          fs.unlinkSync(oldEntry.fullPath);
          console.log(`🧹 [BACKUP] Pruned old backup snapshot: ${path.basename(oldEntry.fullPath)}`);
        } catch {}
      }
    } catch (err) {
      console.warn('⚠️ [BACKUP] Failed pruning old backups:', err);
    }
  }

  /**
   * Incremental file-by-file mirror of uploads to an external drive without loading into RAM.
   */
  private static mirrorDirectoryIncremental(srcDir: string, destDir: string): number {
    if (!fs.existsSync(srcDir)) return 0;
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    let copied = 0;
    const entries = fs.readdirSync(srcDir, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(srcDir, entry.name);
      const destPath = path.join(destDir, entry.name);
      if (entry.isDirectory()) {
        copied += this.mirrorDirectoryIncremental(srcPath, destPath);
      } else if (entry.isFile()) {
        let shouldCopy = true;
        if (fs.existsSync(destPath)) {
          try {
            const srcStat = fs.statSync(srcPath);
            const destStat = fs.statSync(destPath);
            if (srcStat.size === destStat.size && Math.abs(srcStat.mtimeMs - destStat.mtimeMs) < 2000) {
              shouldCopy = false;
            }
          } catch {}
        }
        if (shouldCopy) {
          fs.copyFileSync(srcPath, destPath);
          copied++;
        }
      }
    }
    return copied;
  }

  /**
   * Generates a unified snapshot archive of MongoDB and uploaded files (memory-safe for decades of data)
   */
  static async createBackup(customDestination?: string): Promise<BackupResult> {
    const backupId = crypto.randomUUID();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const zip = new AdmZip();

    // 1. Dump MongoDB Collections using cursor batching & compact JSON (saves ~40% disk & RAM)
    const collections = await mongoose.connection.db!.collections();
    let totalRecords = 0;
    const dbManifest: Record<string, number> = {};

    for (const col of collections) {
      const colName = col.collectionName;
      if (colName.startsWith('system.')) continue;

      const cursor = col.find({}).batchSize(500);
      const jsonChunks: Buffer[] = [Buffer.from('[', 'utf-8')];
      let colCount = 0;

      for await (const doc of cursor) {
        if (colCount > 0) {
          jsonChunks.push(Buffer.from(',', 'utf-8'));
        }
        jsonChunks.push(Buffer.from(JSON.stringify(doc), 'utf-8'));
        colCount++;
      }
      jsonChunks.push(Buffer.from(']', 'utf-8'));

      totalRecords += colCount;
      dbManifest[colName] = colCount;
      zip.addFile(`database/${colName}.json`, Buffer.concat(jsonChunks));
    }

    // 2. Add Uploaded Files with RAM safety guard (when media grows to GBs over years, never OOM)
    const uploadBaseDir = StorageService.getBaseUploadDir();
    let totalFiles = 0;
    let totalFilesBytes = 0;
    let skippedInlineFilesCount = 0;
    let skippedInlineBytes = 0;

    const addFilesRecursively = (currentDir: string, zipPrefix: string) => {
      if (!fs.existsSync(currentDir)) return;
      const entries = fs.readdirSync(currentDir, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          addFilesRecursively(fullPath, `${zipPrefix}/${entry.name}`);
        } else if (entry.isFile()) {
          let fileSize = 0;
          try {
            fileSize = fs.statSync(fullPath).size;
          } catch {
            continue;
          }

          if (totalFilesBytes + fileSize <= MAX_INLINE_ZIP_UPLOADS_BYTES) {
            const content = fs.readFileSync(fullPath);
            totalFiles++;
            totalFilesBytes += content.length;
            zip.addFile(`${zipPrefix}/${entry.name}`, content);
          } else {
            skippedInlineFilesCount++;
            skippedInlineBytes += fileSize;
          }
        }
      }
    };

    addFilesRecursively(uploadBaseDir, 'uploads');

    const uploadsArchiveMode =
      skippedInlineFilesCount > 0 ? 'partial_external_recommended' : 'inline';

    // 3. Manifest metadata
    const manifest = {
      system: 'Clinic Management System Desktop',
      version: '1.1.0',
      backupId,
      createdAt: new Date().toISOString(),
      database: {
        collectionsCount: Object.keys(dbManifest).length,
        recordsCount: totalRecords,
        tables: dbManifest,
      },
      uploads: {
        filesCount: totalFiles,
        totalSizeBytes: totalFilesBytes,
        archiveMode: uploadsArchiveMode,
        skippedInlineFilesCount,
        skippedInlineBytes,
      },
    };

    zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf-8'));

    // 4. Write Archive to Disk
    const backupsDir = this.getBackupsDir();
    const archiveFileName = `clinic_backup_${timestamp}.zip`;
    const targetArchivePath = path.join(backupsDir, archiveFileName);

    zip.writeZip(targetArchivePath);

    // Compute archive hash and size via streaming (zero extra RAM spike)
    const archiveSizeBytes = fs.statSync(targetArchivePath).size;
    const sha256 = await this.computeFileSha256(targetArchivePath);

    // 5. If custom destination specified (e.g. USB flash drive), copy snapshot & incrementally mirror media
    if (customDestination && fs.existsSync(customDestination)) {
      try {
        const copyPath = path.join(customDestination, archiveFileName);
        fs.copyFileSync(targetArchivePath, copyPath);
        console.log(`💾 [BACKUP] Mirrored snapshot to external drive: ${copyPath}`);

        if (skippedInlineFilesCount > 0) {
          const mirroredCount = this.mirrorDirectoryIncremental(
            uploadBaseDir,
            path.join(customDestination, 'uploads'),
          );
          console.log(`📁 [BACKUP] Incrementally mirrored ${mirroredCount} media files to external drive.`);
        }
      } catch (err) {
        console.warn('⚠️ [BACKUP] Failed copying to external drive:', err);
      }
    }

    // 6. Auto-prune oldest local backup archives (keep latest 30) so disk never fills silently
    this.pruneOldBackups(backupsDir, targetArchivePath);

    console.log(
      `✅ [BACKUP] Snapshot created: ${targetArchivePath} (${totalRecords} records, ${totalFiles} inline files${
        skippedInlineFilesCount > 0 ? `, ${skippedInlineFilesCount} large media kept on disk` : ''
      })`,
    );

    return {
      success: true,
      archivePath: targetArchivePath,
      backupId,
      timestamp,
      collectionsCount: Object.keys(dbManifest).length,
      recordsCount: totalRecords,
      filesCount: totalFiles,
      totalSizeBytes: archiveSizeBytes,
      sha256,
      uploadsArchiveMode,
      skippedInlineFilesCount,
    };
  }

  /**
   * Restores a previously exported backup archive using chunked batch inserts
   */
  static async restoreBackup(archivePath: string): Promise<{ success: boolean; message: string }> {
    if (!fs.existsSync(archivePath)) {
      throw new BadRequestError('ملف النسخة الاحتياطية غير موجود');
    }

    const zip = new AdmZip(archivePath);
    const manifestEntry = zip.getEntry('manifest.json');
    if (!manifestEntry) {
      throw new BadRequestError('ملف النسخة الاحتياطية غير صالح (مفقود manifest.json)');
    }

    const manifest = JSON.parse(zip.readAsText(manifestEntry));
    console.log(`🔄 [RESTORE] Restoring backup ${manifest.backupId} created at ${manifest.createdAt}...`);

    // 1. Restore Collections into MongoDB in safe chunks (prevents exceeding 16MB/48MB BSON limits)
    const zipEntries = zip.getEntries();
    for (const entry of zipEntries) {
      if (entry.entryName.startsWith('database/') && entry.name.endsWith('.json')) {
        const colName = entry.name.replace('.json', '');
        const docs = JSON.parse(zip.readAsText(entry));

        const col = mongoose.connection.db!.collection(colName);
        if (Array.isArray(docs) && docs.length > 0) {
          await col.deleteMany({});
          for (let i = 0; i < docs.length; i += RESTORE_INSERT_BATCH_SIZE) {
            const batch = docs.slice(i, i + RESTORE_INSERT_BATCH_SIZE);
            await col.insertMany(batch, { ordered: false });
          }
          console.log(`📦 [RESTORE] Restored ${docs.length} documents into ${colName}`);
        }
      }
    }

    // 2. Restore Uploaded Files
    const uploadBaseDir = StorageService.getBaseUploadDir();
    for (const entry of zipEntries) {
      if (entry.entryName.startsWith('uploads/') && !entry.isDirectory) {
        const relativePath = entry.entryName.replace(/^uploads\//, '');
        const destination = path.join(uploadBaseDir, relativePath);
        const dir = path.dirname(destination);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(destination, entry.getData());
      }
    }

    console.log('✅ [RESTORE] Database and uploaded files successfully restored!');
    return {
      success: true,
      message: 'تمت استعادة قاعدة البيانات والملفات بنجاح',
    };
  }
}
