import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { PrismaService } from '../../database/prisma.service';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { RegisterBase64FileDto } from './dto/file-storage.dto';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

const ALLOWED_MEDIA_PURPOSES = new Set([
  'product',
  'category',
  'logo',
  'store_banner',
  'ai_garment',
  'ai_reference',
  'instagram',
  'invoice',
]);

@Injectable()
export class FileStorageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly entitlementService: EntitlementService,
  ) {}

  private buildPublicUrl(storageKey: string): string {
    return `/uploads/${storageKey}`;
  }

  async listAssets(tenantId: string, purpose?: string) {
    const items = await this.prisma.fileAsset.findMany({
      where: { tenantId, ...(purpose ? { purpose } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return items.map((a) => ({
      ...a,
      publicUrl: this.buildPublicUrl(a.storageKey),
    }));
  }

  async uploadValidatedFile(tenantId: string, actorId: string, dto: RegisterBase64FileDto) {
    const maxMb = parseInt(this.configService.get<string>('MAX_UPLOAD_SIZE_MB', '10'), 10);
    const buffer = Buffer.from(dto.base64Content, 'base64');

    if (buffer.length === 0) {
      throw new BadRequestException({ code: 'EMPTY_FILE', message: 'Uploaded file is empty.' });
    }
    if (buffer.length > maxMb * 1024 * 1024) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `File exceeds maximum allowed size of ${maxMb} MB.`,
      });
    }

    // Magic-byte signature verification (prevents disguised executables / MIME spoofing)
    if (!this.matchesMagicBytes(buffer, dto.mimeType)) {
      throw new BadRequestException({
        code: 'INVALID_FILE_SIGNATURE',
        message: `File binary signature does not match declared MIME type "${dto.mimeType}".`,
      });
    }

    const sizeMb = buffer.length / (1024 * 1024);
    await this.entitlementService.assertQuotaAvailable(tenantId, 'storage', sizeMb);

    const ext = MIME_TO_EXT[dto.mimeType];
    const bucket = this.configService.get<string>('STORAGE_BUCKET', 'pivexa-assets');
    // Strictly tenant-scoped storage key
    const storageKey = `tenants/${tenantId}/${dto.purpose}/${crypto.randomUUID()}.${ext}`;

    // Local disk persistence for dev (S3/MinIO driver plugs in via STORAGE_DRIVER=s3 in production)
    const localBase = path.resolve(process.cwd(), 'uploads');
    const fullPath = path.join(localBase, storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);

    const asset = await this.prisma.fileAsset.create({
      data: {
        tenantId,
        storageKey,
        bucket,
        originalName: dto.originalName.trim().slice(0, 200),
        mimeType: dto.mimeType,
        sizeBytes: buffer.length,
        purpose: dto.purpose,
        uploadedById: actorId,
      },
    });

    return {
      ...asset,
      publicUrl: this.buildPublicUrl(asset.storageKey),
    };
  }

  async uploadMultipartMedia(
    tenantId: string,
    actorId: string,
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
    purpose = 'store_banner',
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException({ code: 'EMPTY_FILE', message: 'Please attach a valid video or image file.' });
    }

    const cleanPurpose = ALLOWED_MEDIA_PURPOSES.has(purpose) ? purpose : 'store_banner';
    const mime = (file.mimetype || '').toLowerCase();
    const isVideo = mime === 'video/mp4' || mime === 'video/webm';
    const isImage = mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp';
    if (!isVideo && !isImage) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Only MP4/WebM videos or JPG/PNG/WEBP images are supported for store banners.',
      });
    }

    const maxMb = isVideo
      ? parseInt(this.configService.get<string>('MAX_VIDEO_UPLOAD_SIZE_MB', '50'), 10)
      : parseInt(this.configService.get<string>('MAX_UPLOAD_SIZE_MB', '10'), 10);

    if (file.buffer.length > maxMb * 1024 * 1024) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `File exceeds maximum allowed size of ${maxMb} MB.`,
      });
    }

    if (!this.matchesMagicBytes(file.buffer, mime)) {
      throw new BadRequestException({
        code: 'INVALID_FILE_SIGNATURE',
        message: `Uploaded file signature does not match declared media type "${mime}".`,
      });
    }

    const sizeMb = file.buffer.length / (1024 * 1024);
    await this.entitlementService.assertQuotaAvailable(tenantId, 'storage', sizeMb);

    const ext = MIME_TO_EXT[mime];
    const bucket = this.configService.get<string>('STORAGE_BUCKET', 'pivexa-assets');
    const storageKey = `tenants/${tenantId}/${cleanPurpose}/${crypto.randomUUID()}.${ext}`;

    const localBase = path.resolve(process.cwd(), 'uploads');
    const fullPath = path.join(localBase, storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, file.buffer);

    const asset = await this.prisma.fileAsset.create({
      data: {
        tenantId,
        storageKey,
        bucket,
        originalName: (file.originalname || `banner.${ext}`).trim().slice(0, 200),
        mimeType: mime,
        sizeBytes: file.buffer.length,
        purpose: cleanPurpose,
        uploadedById: actorId,
      },
    });

    return {
      ...asset,
      publicUrl: this.buildPublicUrl(asset.storageKey),
    };
  }

  async deleteAsset(tenantId: string, assetId: string) {
    const existing = await this.prisma.fileAsset.findFirst({
      where: { id: assetId, tenantId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'FILE_ASSET_NOT_FOUND',
        message: 'File asset not found for this tenant.',
      });
    }

    await this.prisma.fileAsset.delete({ where: { id: existing.id } });
    const fullPath = path.resolve(process.cwd(), 'uploads', existing.storageKey);
    await fs.rm(fullPath, { force: true }).catch(() => {});

    return { deleted: true };
  }

  private matchesMagicBytes(buf: Buffer, mime: string): boolean {
    if (buf.length < 4) return false;
    if (mime === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mime === 'image/png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (mime === 'image/webp') {
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    if (mime === 'application/pdf') {
      return buf.subarray(0, 4).toString('ascii') === '%PDF';
    }
    if (mime === 'video/mp4') {
      return buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
    }
    if (mime === 'video/webm') {
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    }
    return false;
  }
}
