import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { AttachmentsService } from '../services/attachments.service';
import { StorageService } from '../services/storage.service';
import { asyncHandler } from '../middleware/asyncHandler';
import { BadRequestError } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { config } from '../config/env';

export class AttachmentsController {
  getPresignedUrl = asyncHandler(async (req: Request, res: Response) => {
    const { fileName, mimeType, folder } = req.body;
    const result = await StorageService.getPresignedUploadUrl(fileName, mimeType, folder);
    sendSuccess(res, result, {
      message: 'Presigned upload URL generated successfully',
    });
  });

  upload = asyncHandler(async (req: Request, res: Response) => {
    // Accepts single file { name, data } or multiple { files: [...] }
    if (req.body.files && Array.isArray(req.body.files)) {
      const results = await AttachmentsService.saveMultipleFiles(req.body.files);
      sendSuccess(res, { attachments: results }, { code: 201, message: 'Files uploaded successfully' });
      return;
    }

    if (req.body.name && req.body.data) {
      const result = await AttachmentsService.saveFile(req.body.name, req.body.data);
      sendSuccess(res, { attachment: result }, { code: 201, message: 'File uploaded successfully' });
      return;
    }

    throw new BadRequestError('Request must include file data (name and base64 data)');
  });

  /**
   * Direct binary stream upload for large ultrasound/sonar videos & snapshots (up to 500MB).
   * Metadata is passed via headers: x-file-name (URI-encoded) and x-file-category (default: sonar).
   */
  uploadStream = asyncHandler(async (req: Request, res: Response) => {
    const rawHeaderName = String(req.headers['x-file-name'] || 'sonar-capture.mp4');
    let decodedName = rawHeaderName;
    try {
      decodedName = decodeURIComponent(rawHeaderName);
    } catch {
      decodedName = rawHeaderName;
    }
    const category = String(req.headers['x-file-category'] || 'sonar').trim() || 'sonar';
    const rawVisitDate = req.headers['x-visit-date']
      ? String(req.headers['x-visit-date']).trim()
      : undefined;
    const rawPatientHeader = req.headers['x-patient-name']
      ? String(req.headers['x-patient-name'])
      : undefined;
    let decodedPatientName = rawPatientHeader;
    if (rawPatientHeader) {
      try {
        decodedPatientName = decodeURIComponent(rawPatientHeader);
      } catch {
        decodedPatientName = rawPatientHeader;
      }
    }
    const result = await AttachmentsService.saveStreamFile(
      req,
      decodedName,
      category,
      rawVisitDate,
      decodedPatientName,
    );
    sendSuccess(res, { attachment: result }, { code: 201, message: 'Sonar media uploaded successfully' });
  });

  /**
   * Special case: Binary media file stream.
   * Supports HTTP Range (206 Partial Content) for smooth HTML5 video seeking & playback.
   */
  getFile = asyncHandler(async (req: Request, res: Response) => {
    const filename = req.params.filename;

    // 1. Try streaming from Tigris S3 if S3 driver is active
    if (config.storage.driver === 's3' && config.storage.accessKeyId) {
      try {
        const fileKey = `appointments/${filename}`;
        const { stream, contentType, contentLength } = await StorageService.getFileStream(fileKey);
        res.setHeader('Content-Type', contentType);
        if (contentLength) res.setHeader('Content-Length', contentLength);
        res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
        return (stream as any).pipe(res);
      } catch (err: any) {
        // If not in S3, fall through to check local disk
      }
    }

    // 2. Local disk fallback with HTTP Range (206 Partial Content) support for videos
    const { filePath, mimeType } = AttachmentsService.getFilePath(filename);
    const stat = await fs.promises.stat(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(path.basename(filePath))}`,
    );

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': mimeType,
      });

      const stream = fs.createReadStream(filePath, { start, end });
      stream.pipe(res);
      return;
    }

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', fileSize);
    fs.createReadStream(filePath).pipe(res);
  });
}

export const attachmentsController = new AttachmentsController();
