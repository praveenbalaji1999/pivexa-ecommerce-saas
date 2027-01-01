import { describe, expect, it, jest } from '@jest/globals';
import { ArgumentsHost, BadRequestException, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GlobalHttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { PrismaService } from '../src/database/prisma.service';
import { FileStorageService } from '../src/modules/file-storage/file-storage.service';
import { EntitlementService } from '../src/modules/subscriptions/entitlement.service';

describe('Phase 8 — Security Hardening (Uploads, Error Sanitization & Tenant Scoping)', () => {
  const entitlementStub = {
    assertQuotaAvailable: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  } as unknown as EntitlementService;

  it('rejects disguised executable/HTML upload pretending to be image/png (magic-byte check)', async () => {
    const fileService = new FileStorageService(
      {} as PrismaService,
      new ConfigService({ MAX_UPLOAD_SIZE_MB: '5', STORAGE_BUCKET: 'pivexa-assets' }),
      entitlementStub,
    );

    const maliciousHtml = Buffer.from('<script>alert("xss")</script>').toString('base64');
    await expect(
      fileService.uploadValidatedFile('tenant-a', 'owner-a', {
        originalName: 'avatar.png',
        mimeType: 'image/png',
        base64Content: maliciousHtml,
        purpose: 'product',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects oversized uploads exceeding MAX_UPLOAD_SIZE_MB', async () => {
    const fileService = new FileStorageService(
      {} as PrismaService,
      new ConfigService({ MAX_UPLOAD_SIZE_MB: '1', STORAGE_BUCKET: 'pivexa-assets' }),
      entitlementStub,
    );

    // 1.1 MB payload with PNG header
    const bigBuf = Buffer.alloc(1_150_000, 0);
    bigBuf[0] = 0x89;
    bigBuf[1] = 0x50;
    bigBuf[2] = 0x4e;
    bigBuf[3] = 0x47;

    await expect(
      fileService.uploadValidatedFile('tenant-a', 'owner-a', {
        originalName: 'huge.png',
        mimeType: 'image/png',
        base64Content: bigBuf.toString('base64'),
        purpose: 'product',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks Tenant A from deleting a FileAsset owned by Tenant B', async () => {
    const prismaMock = {
      fileAsset: {
        findFirst: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const fileService = new FileStorageService(
      prismaMock,
      new ConfigService(),
      entitlementStub,
    );

    await expect(fileService.deleteAsset('tenant-a', 'file-of-tenant-b')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('GlobalHttpExceptionFilter sanitizes unexpected internal errors and preserves requestId', () => {
    const filter = new GlobalHttpExceptionFilter();
    let capturedStatus = 0;
    let capturedBody: Record<string, unknown> = {};

    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ requestId: 'req_sec_test', method: 'GET', url: '/api/v1/test' }),
        getResponse: () => ({
          status: (s: number) => {
            capturedStatus = s;
            return {
              json: (body: Record<string, unknown>) => {
                capturedBody = body;
              },
            };
          },
        }),
      }),
    } as unknown as ArgumentsHost;

    // Raw internal database error containing sensitive SQL/connection info
    filter.catch(new Error('FATAL: password authentication failed for user "pivexa"'), host);

    expect(capturedStatus).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(capturedBody.success).toBe(false);
    expect(JSON.stringify(capturedBody)).not.toContain('password');
    expect((capturedBody.meta as { requestId: string }).requestId).toBe('req_sec_test');

    // Structured HttpException preserves error code
    filter.catch(
      new HttpException({ code: 'PLAN_LIMIT_EXCEEDED', message: 'Upgrade required' }, HttpStatus.FORBIDDEN),
      host,
    );
    expect(capturedStatus).toBe(HttpStatus.FORBIDDEN);
    expect((capturedBody.error as { code: string }).code).toBe('PLAN_LIMIT_EXCEEDED');
  });
});
