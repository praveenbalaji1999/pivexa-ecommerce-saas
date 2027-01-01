import { Module } from '@nestjs/common';
import { InstagramCampaignsController } from './instagram-campaigns.controller';
import { InstagramCampaignsService } from './instagram-campaigns.service';

@Module({
  controllers: [InstagramCampaignsController],
  providers: [InstagramCampaignsService],
  exports: [InstagramCampaignsService],
})
export class InstagramCampaignsModule {}
