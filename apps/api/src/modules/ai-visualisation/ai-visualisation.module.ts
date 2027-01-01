import { Module } from '@nestjs/common';
import { AiVisualisationController } from './ai-visualisation.controller';
import { AiVisualisationService } from './ai-visualisation.service';

@Module({
  controllers: [AiVisualisationController],
  providers: [AiVisualisationService],
  exports: [AiVisualisationService],
})
export class AiVisualisationModule {}
