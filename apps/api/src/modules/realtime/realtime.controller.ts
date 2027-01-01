import { BadRequestException, Controller, Get, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { TenantContext } from '../../common/types/request-context.type';
import { RealtimeEventsService } from './realtime-events.service';

@ApiTags('Realtime Sync (SSE)')
@Controller('realtime')
export class RealtimeController {
  constructor(private readonly realtime: RealtimeEventsService) {}

  @ApiBearerAuth()
  @Get('tenant-stream')
  @TenantScoped()
  @RequirePermissions('tenant:orders:read')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Authenticated tenant-isolated SSE push stream for POS & Merchant Admin (zero polling)',
  })
  tenantStream(
    @CurrentTenant() tenant: TenantContext,
    @Req() req: Request,
    @Res() res: Response,
  ): void {
    this.initSseHeaders(res);
    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', scope: 'TENANT', timestamp: new Date().toISOString() })}\n\n`);

    const sub = this.realtime.forTenant(tenant.tenantId).subscribe((evt) => {
      res.write(
        `data: ${JSON.stringify({
          type: evt.type,
          orderNumber: evt.orderNumber,
          channel: evt.channel,
          productIds: evt.productIds,
          timestamp: evt.timestamp,
        })}\n\n`,
      );
    });

    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sub.unsubscribe();
      res.end();
    });
  }

  @Public()
  @Get('storefront-stream')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Public domain-scoped SSE stream emitting privacy-safe STOCK_UPDATED events for live shoppers',
  })
  storefrontStream(
    @CurrentTenant() tenant: TenantContext | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): void {
    if (!tenant) {
      throw new BadRequestException({
        code: 'STORE_DOMAIN_REQUIRED',
        message: 'A verified X-Store-Domain header is required.',
      });
    }
    this.initSseHeaders(res);
    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', scope: 'STOREFRONT', timestamp: new Date().toISOString() })}\n\n`);

    const sub = this.realtime.forTenant(tenant.tenantId).subscribe((evt) => {
      // Strictly privacy-safe: never expose customer names, emails, or order details publicly
      const publicType = evt.type === 'STORE_SETTINGS_UPDATED' ? 'STORE_SETTINGS_UPDATED' : 'STOCK_UPDATED';
      res.write(
        `data: ${JSON.stringify({
          type: publicType,
          productIds: evt.productIds ?? [],
          timestamp: evt.timestamp,
        })}\n\n`,
      );
    });

    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sub.unsubscribe();
      res.end();
    });
  }

  private initSseHeaders(res: Response): void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
  }
}
