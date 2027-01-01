import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireFeature } from '../../common/decorators/entitlement.decorators';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import { AiVisualisationService } from './ai-visualisation.service';
import {
  AttachAiOutputToProductDto,
  CreateAiVisualisationJobDto,
} from './dto/ai-visualisation.dto';

@ApiTags('AI Clothing Visualisation')
@ApiBearerAuth()
@Controller('ai-visualisation')
@TenantScoped()
@RequireFeature('AI_VISUALISATION')
export class AiVisualisationController {
  constructor(private readonly aiService: AiVisualisationService) {}

  @Get('usage')
  @RequirePermissions('tenant:ai:use')
  @ApiOperation({ summary: 'Get monthly AI visualisation quota, spend, and provider readiness' })
  getUsage(@CurrentTenant() tenant: TenantContext) {
    return this.aiService.getUsage(tenant.tenantId);
  }

  @Get('jobs')
  @RequirePermissions('tenant:ai:use')
  @ApiOperation({ summary: 'List AI clothing visualisation jobs for current tenant' })
  listJobs(@CurrentTenant() tenant: TenantContext) {
    return this.aiService.listJobs(tenant.tenantId);
  }

  @Post('jobs')
  @RequirePermissions('tenant:ai:use')
  @ApiOperation({ summary: 'Submit AI clothing visualisation job (consent, quota & provider gated)' })
  createJob(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreateAiVisualisationJobDto,
  ) {
    return this.aiService.createJob(tenant.tenantId, actor.id, dto);
  }

  @Post('jobs/:id/attach-to-product')
  @RequirePermissions('tenant:products:write')
  @ApiOperation({ summary: 'Attach generated AI preview asset to a tenant product' })
  attachToProduct(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: AttachAiOutputToProductDto,
  ) {
    return this.aiService.attachOutputToProduct(tenant.tenantId, id, dto);
  }
}
