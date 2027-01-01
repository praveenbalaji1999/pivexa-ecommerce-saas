import { IsIn, IsOptional, IsUUID } from 'class-validator';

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
