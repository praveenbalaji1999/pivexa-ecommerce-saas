import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorType, NotificationChannel, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

export interface DispatchNotificationInput {
  tenantId?: string | null;
  recipientType: ActorType;
  recipientId: string;
  channel?: NotificationChannel;
  title: string;
  body: string;
  dataJson?: Prisma.InputJsonValue;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async dispatch(input: DispatchNotificationInput) {
    const channel = input.channel ?? NotificationChannel.IN_APP;
    let sentAt: Date | null = channel === NotificationChannel.IN_APP ? new Date() : null;

    if (channel === NotificationChannel.PUSH) {
      const fcmProject = this.configService.get<string>('FCM_PROJECT_ID');
      if (!fcmProject) {
        this.logger.warn('FCM_PROJECT_ID not configured — push notification queued in DB only.');
      } else {
        sentAt = new Date();
      }
    }

    return this.prisma.notification.create({
      data: {
        tenantId: input.tenantId ?? null,
        recipientType: input.recipientType,
        recipientId: input.recipientId,
        channel,
        title: input.title,
        body: input.body,
        dataJson: input.dataJson ?? Prisma.JsonNull,
        sentAt,
      },
    });
  }

  listForRecipient(recipientId: string, tenantId?: string) {
    return this.prisma.notification.findMany({
      where: {
        recipientId,
        ...(tenantId ? { tenantId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getUnreadCount(recipientId: string, tenantId?: string) {
    const unreadCount = await this.prisma.notification.count({
      where: {
        recipientId,
        ...(tenantId ? { tenantId } : {}),
        readAt: null,
      },
    });
    return { unreadCount };
  }

  async markRead(recipientId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, recipientId, readAt: null },
      data: { readAt: new Date() },
    });
    return { read: true };
  }

  async markAllRead(recipientId: string) {
    const res = await this.prisma.notification.updateMany({
      where: { recipientId, readAt: null },
      data: { readAt: new Date() },
    });
    return { markedCount: res.count };
  }
}
