import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class AddCustomDomainDto {
  @IsString()
  @MinLength(4)
  @MaxLength(253)
  @Matches(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i, {
    message: 'Domain must be a valid hostname (e.g. shop.example.com).',
  })
  domain!: string;
}
