import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PaymentProvider } from '@prisma/client';

export class CreateSubscriptionCheckoutDto {
  @IsUUID('4')
  invoiceId!: string;

  @IsEnum(PaymentProvider)
  provider!: PaymentProvider;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  idempotencyKey?: string;
}

export class VerifySubscriptionPaymentDto {
  @IsUUID('4')
  platformPaymentId!: string;

  @IsString()
  @MinLength(3)
  providerOrderId!: string;

  @IsString()
  @MinLength(3)
  providerPaymentId!: string;

  @IsString()
  @MinLength(8)
  signature!: string;
}

export class ManualMarkPaidDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  referenceNote?: string;
}
