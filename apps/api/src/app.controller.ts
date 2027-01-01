import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthCheckDto } from '@pivexa/api-contracts';
import { Public } from './common/decorators/auth.decorators';
import { PrismaService } from './database/prisma.service';

@ApiTags('Health')
@Controller('health')
export class AppController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Service & database health probe' })
  async getHealth(): Promise<HealthCheckDto> {
    const dbConnected = await this.prisma.checkHealth();
    return {
      status: dbConnected ? 'ok' : 'degraded',
      service: 'pivexa-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      database: dbConnected ? 'connected' : 'disconnected',
    };
  }
}
