import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StoreSettingsController } from './store-settings.controller';
import { TenantsController } from './tenants.controller';
import { TenantsService } from './tenants.service';

@Module({
  imports: [AuthModule],
  controllers: [TenantsController, StoreSettingsController],
  providers: [TenantsService],
  exports: [TenantsService],
})
export class TenantsModule {}
