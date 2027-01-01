import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { StockMovementType } from '@prisma/client';

export class AdjustStockDto {
  @IsUUID('4')
  inventoryBalanceId!: string;

  @IsEnum([StockMovementType.STOCK_IN, StockMovementType.STOCK_OUT, StockMovementType.ADJUSTMENT])
  type!: StockMovementType;

  /**
   * Positive integer for STOCK_IN, positive integer to deduct for STOCK_OUT,
   * or signed delta for ADJUSTMENT.
   */
  @Type(() => Number)
  @IsInt()
  quantity!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
