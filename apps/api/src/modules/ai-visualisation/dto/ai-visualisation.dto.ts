import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateAiVisualisationJobDto {
  @IsOptional()
  @IsUUID('4')
  productId?: string;

  @IsUUID('4')
  garmentAssetId!: string;

  @IsOptional()
  @IsUUID('4')
  referenceAssetId?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(600)
  prompt!: string;

  @IsBoolean()
  consentAccepted!: boolean;
}

export class AttachAiOutputToProductDto {
  @IsUUID('4')
  productId!: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}
