import { Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentActor } from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List notifications for authenticated user or customer' })
  list(@CurrentActor() actor: AuthenticatedActor, @CurrentTenant() tenant?: TenantContext) {
    return this.notificationsService.listForRecipient(actor.id, tenant?.tenantId ?? actor.tenantId);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notification count' })
  unreadCount(@CurrentActor() actor: AuthenticatedActor, @CurrentTenant() tenant?: TenantContext) {
    return this.notificationsService.getUnreadCount(actor.id, tenant?.tenantId ?? actor.tenantId);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a notification as read' })
  markRead(@CurrentActor() actor: AuthenticatedActor, @Param('id') id: string) {
    return this.notificationsService.markRead(actor.id, id);
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllRead(@CurrentActor() actor: AuthenticatedActor) {
    return this.notificationsService.markAllRead(actor.id);
  }
}
