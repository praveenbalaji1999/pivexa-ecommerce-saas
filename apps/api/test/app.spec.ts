import { describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { AppController } from '../src/app.controller';
import { PrismaService } from '../src/database/prisma.service';

describe('AppController', () => {
  it('returns health status with connected database', async () => {
    const checkHealth = jest.fn<() => Promise<boolean>>().mockResolvedValue(true);
    const moduleRef = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: PrismaService,
          useValue: { checkHealth },
        },
      ],
    }).compile();

    const controller = moduleRef.get(AppController);
    const result = await controller.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('pivexa-api');
    expect(result.database).toBe('connected');
    expect(checkHealth).toHaveBeenCalledTimes(1);
  });

  it('returns degraded status when database is unavailable', async () => {
    const checkHealth = jest.fn<() => Promise<boolean>>().mockResolvedValue(false);
    const moduleRef = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: PrismaService,
          useValue: { checkHealth },
        },
      ],
    }).compile();

    const controller = moduleRef.get(AppController);
    const result = await controller.getHealth();

    expect(result.status).toBe('degraded');
    expect(result.database).toBe('disconnected');
    expect(checkHealth).toHaveBeenCalledTimes(1);
  });
});
