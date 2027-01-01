import { Module } from '@nestjs/common';
import { FulfilmentController } from './fulfilment.controller';

@Module({
  controllers: [FulfilmentController],
})
export class FulfilmentModule {}
