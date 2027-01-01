import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { PaymentProvider } from '@prisma/client';

export class CheckoutDto {
  @IsOptional()
  @IsUUID('4')
  addressId?: string;

  @IsOptional()
  @IsObject()
  shippingAddress?: Record<string, string>;

  @IsEnum([
    PaymentProvider.RAZORPAY,
    PaymentProvider.CASHFREE,
    PaymentProvider.PHONEPE,
    PaymentProvider.COD,
  ])
  paymentProvider!: PaymentProvider;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  couponCode?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  shippingAmount = 0;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotencyKey?: string;
}
