import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export const QR_LABEL_FORMATS = ['SMALL_38X25', 'MEDIUM_50X25', 'LARGE_75X50', 'A4_SHEET'] as const;
export type QrLabelFormat = (typeof QR_LABEL_FORMATS)[number];

export class GenerateProductQrDto {
  @IsUUID('4')
  productId!: string;

  @IsOptional()
  @IsUUID('4')
  variantId?: string | null;

  @IsOptional()
  @IsIn(QR_LABEL_FORMATS)
  labelFormat?: QrLabelFormat;
}

export class BatchQrLabelItemDto {
  @IsUUID('4')
  qrId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(42)
  copies?: number;
}

export class BatchPrintQrLabelsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(42)
  @ValidateNested({ each: true })
  @Type(() => BatchQrLabelItemDto)
  items!: BatchQrLabelItemDto[];

  @IsOptional()
  @IsIn(QR_LABEL_FORMATS)
  format?: QrLabelFormat;
}
