import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CampaignStatus } from '@prisma/client';

export class GenerateInstagramCopyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  productName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  offerText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  targetAudience?: string;
}

export class CreateInstagramCampaignDto {
  @IsOptional()
  @IsUUID('4')
  productId?: string;

  @IsOptional()
  @IsUUID('4')
  creativeAssetId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2200)
  caption!: string;

  @IsArray()
  @IsString({ each: true })
  hashtags!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  briefText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  utmCampaign?: string;
}

export class UpdateInstagramCampaignStatusDto {
  @IsEnum(CampaignStatus)
  status!: CampaignStatus;
}
