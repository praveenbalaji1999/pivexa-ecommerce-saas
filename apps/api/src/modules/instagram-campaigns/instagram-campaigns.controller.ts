import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions, TenantScoped } from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireFeature } from '../../common/decorators/entitlement.decorators';
import { TenantContext } from '../../common/types/request-context.type';
import {
  CreateInstagramCampaignDto,
  GenerateInstagramCopyDto,
  UpdateInstagramCampaignStatusDto,
} from './dto/instagram-campaigns.dto';
import { InstagramCampaignsService } from './instagram-campaigns.service';

@ApiTags('Instagram Advertisement Support')
@ApiBearerAuth()
@Controller('instagram-campaigns')
@TenantScoped()
@RequireFeature('INSTAGRAM_CAMPAIGNS')
@RequirePermissions('tenant:marketing:manage')
export class InstagramCampaignsController {
  constructor(private readonly campaignsService: InstagramCampaignsService) {}

  @Post('generate-copy')
  @ApiOperation({ summary: 'Generate Instagram caption, hashtags, brief, UTM & ad setup checklist' })
  generateCopy(@CurrentTenant() tenant: TenantContext, @Body() dto: GenerateInstagramCopyDto) {
    return this.campaignsService.generateCreativeCopy(tenant.slug, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List Instagram campaign workspaces for current tenant' })
  list(@CurrentTenant() tenant: TenantContext) {
    return this.campaignsService.list(tenant.tenantId);
  }

  @Post()
  @ApiOperation({ summary: 'Save Instagram campaign brief, creative, and tracking fields' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateInstagramCampaignDto) {
    return this.campaignsService.create(tenant.tenantId, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update Instagram campaign workspace status' })
  updateStatus(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateInstagramCampaignStatusDto,
  ) {
    return this.campaignsService.updateStatus(tenant.tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete Instagram campaign' })
  remove(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.campaignsService.remove(tenant.tenantId, id);
  }
}
