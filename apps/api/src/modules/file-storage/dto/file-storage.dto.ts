import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class RegisterBase64FileDto {
  @IsString()
  @MaxLength(200)
  originalName!: string;

  @IsIn(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
  mimeType!: string;

  @IsString()
  base64Content!: string;

  @IsOptional()
  @IsIn(['product', 'category', 'logo', 'store_banner', 'ai_garment', 'ai_reference', 'instagram', 'invoice'])
  purpose = 'product';
}
