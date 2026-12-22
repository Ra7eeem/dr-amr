import { AttachmentsService } from './attachments.service';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';

describe('Local File Storage System Tests (Phase 5.1)', () => {
  // 1x1 transparent PNG file bytes
  const validPngBase64 =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const createdFiles: string[] = [];

  afterAll(async () => {
    for (const filePath of createdFiles) {
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath).catch(() => {});
      }
    }
  });

  it('1. Should save a valid PNG file to local disk with unique UUID filename and return metadata', async () => {
    const attachment = await AttachmentsService.saveFile('test-patient-scan.png', validPngBase64, 'reports');

    expect(attachment).toBeDefined();
    expect(attachment.id).toBeDefined();
    expect(attachment.fileName).toBe('test-patient-scan.png');
    expect(attachment.mimeType).toBe('image/png');
    expect(attachment.url).toMatch(/^\/api\/v1\/attachments\/file\/[a-f0-9-]+\.png$/);

    // Verify file actually exists on local disk
    const fileInfo = AttachmentsService.getFilePath(path.basename(attachment.url));
    createdFiles.push(fileInfo.filePath);
    expect(fs.existsSync(fileInfo.filePath)).toBe(true);
    expect(fileInfo.mimeType).toBe('image/png');
  });

  it('2. Should reject forged file extension when magic bytes do not match', async () => {
    // Plain text masquerading as PNG
    const fakePng = Buffer.from('THIS IS NOT A REAL PNG FILE HEADER');

    await expect(
      AttachmentsService.saveFile('malicious.png', fakePng, 'appointments')
    ).rejects.toThrow('نوع الملف غير صالح أو تم التلاعب به');
  });

  it('3. Should prevent directory traversal in getFilePath', async () => {
    expect(() => {
      AttachmentsService.getFilePath('../../windows/system32/cmd.exe');
    }).toThrow('File not found');
  });

  it('4. Should stream-save a valid Sonar MP4 file into sonar folder and resolve video/mp4 MIME type', async () => {
    // Minimal valid ISO BMFF / MP4 ftyp header bytes recognized by file-type
    const minimalMp4 = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, // size=24, 'ftyp'
      0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00, // 'mp42', minor=0
      0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d, // compatible: 'mp42', 'isom'
    ]);

    const stream = Readable.from([minimalMp4]);
    const attachment = await AttachmentsService.saveStreamFile(stream, 'renal-ultrasound-clip.mp4', 'sonar');

    expect(attachment).toBeDefined();
    expect(attachment.mimeType).toBe('video/mp4');
    expect(attachment.fileSize).toBe(minimalMp4.length);
    expect(attachment.url).toMatch(/^\/api\/v1\/attachments\/file\/[a-f0-9-]+\.mp4$/);

    const fileInfo = AttachmentsService.getFilePath(path.basename(attachment.url));
    createdFiles.push(fileInfo.filePath);
    expect(fs.existsSync(fileInfo.filePath)).toBe(true);
    expect(fileInfo.mimeType).toBe('video/mp4');
  });

  it('5. Should store Sonar video under the visit-date folder and filename when visitDate is passed', async () => {
    const minimalMp4 = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70,
      0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00,
      0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d,
    ]);

    const stream = Readable.from([minimalMp4]);
    const attachment = await AttachmentsService.saveStreamFile(
      stream,
      'renal-sonar-dated.mp4',
      'sonar',
      '2026-12-21',
    );

    expect(attachment.visitDate).toBe('2026-12-21');
    expect(attachment.url).toMatch(/^\/api\/v1\/attachments\/file\/2026-12-21_[a-f0-9-]+\.mp4$/);

    const fileInfo = AttachmentsService.getFilePath(path.basename(attachment.url));
    createdFiles.push(fileInfo.filePath);
    expect(fs.existsSync(fileInfo.filePath)).toBe(true);
    expect(fileInfo.filePath).toContain(`${path.sep}sonar${path.sep}2026-12-21${path.sep}2026-12-21_`);
  });

  it('6. Should name Sonar video with patient name and visit date on disk and attachment metadata', async () => {
    const minimalMp4 = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70,
      0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00,
      0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d,
    ]);

    const stream = Readable.from([minimalMp4]);
    const attachment = await AttachmentsService.saveStreamFile(
      stream,
      'raw-clip.mp4',
      'sonar',
      '2026-12-21',
      'أحمد محمد علي',
    );

    expect(attachment.visitDate).toBe('2026-12-21');
    expect(attachment.fileName).toBe('أحمد محمد علي - 2026-12-21.mp4');

    const decodedBase = decodeURIComponent(path.basename(attachment.url));
    expect(decodedBase).toMatch(/^أحمد_محمد_علي_2026-12-21_[a-f0-9-]+\.mp4$/);

    const fileInfo = AttachmentsService.getFilePath(decodedBase);
    createdFiles.push(fileInfo.filePath);
    expect(fs.existsSync(fileInfo.filePath)).toBe(true);
  });
});

