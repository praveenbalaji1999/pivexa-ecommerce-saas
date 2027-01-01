import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaymentConnectionMode } from '@prisma/client';

export class UpsertTenantPaymentProviderDto {
  @IsOptional()
  @IsEnum(PaymentConnectionMode)
  mode?: PaymentConnectionMode;

  @IsBoolean()
  isEnabled!: boolean;

  @IsOptional()
  @IsBoolean()
  isTestMode?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  publicKey?: string;

  /**
   * Secret key or merchant salt — encrypted at rest with AES-256-GCM and never returned in API responses.
   */
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(500)
  secretKey?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(500)
  webhookSecret?: string;
}
