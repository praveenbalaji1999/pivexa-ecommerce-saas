import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  PlatformOnly,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/request-context.type';
import { CreatePlanDto, UpdatePlanDto } from './dto/plans.dto';
import { PlansService } from './plans.service';

@ApiTags('Plans')
@Controller('plans')
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'List active public subscription plans for pricing & signup' })
  listPublic() {
    return this.plansService.listPublicPlans();
  }

  @ApiBearerAuth()
  @Get()
  @PlatformOnly()
  @RequirePermissions('platform:plans:manage')
  @ApiOperation({ summary: 'List all subscription plans with subscriber counts (Master Admin)' })
  listAll() {
    return this.plansService.listAllPlans();
  }

  @ApiBearerAuth()
  @Get(':id')
  @PlatformOnly()
  @RequirePermissions('platform:plans:manage')
  @ApiOperation({ summary: 'Get subscription plan details (Master Admin)' })
  getById(@Param('id') id: string) {
    return this.plansService.getPlanById(id);
  }

  @ApiBearerAuth()
  @Post()
  @PlatformOnly()
  @RequirePermissions('platform:plans:manage')
  @ApiOperation({ summary: 'Create a configurable subscription plan (Master Admin)' })
  create(@CurrentActor() actor: AuthenticatedActor, @Body() dto: CreatePlanDto) {
    return this.plansService.createPlan(actor.id, dto);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @PlatformOnly()
  @RequirePermissions('platform:plans:manage')
  @ApiOperation({ summary: 'Update subscription plan limits, pricing, and features (Master Admin)' })
  update(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: UpdatePlanDto,
  ) {
    return this.plansService.updatePlan(actor.id, id, dto);
  }

  @ApiBearerAuth()
  @Post(':id/activate')
  @PlatformOnly()
  @RequirePermissions('platform:plans:manage')
  @ApiOperation({ summary: 'Activate a subscription plan (Master Admin)' })
  activate(@CurrentActor() actor: AuthenticatedActor, @Param('id') id: string) {
    return this.plansService.setPlanActive(actor.id, id, true);
  }

  @ApiBearerAuth()
  @Post(':id/deactivate')
  @PlatformOnly()
  @RequirePermissions('platform:plans:manage')
  @ApiOperation({ summary: 'Deactivate a subscription plan (Master Admin)' })
  deactivate(@CurrentActor() actor: AuthenticatedActor, @Param('id') id: string) {
    return this.plansService.setPlanActive(actor.id, id, false);
  }

  @ApiBearerAuth()
  @Delete(':id')
  @PlatformOnly()
  @RequirePermissions('platform:plans:manage')
  @ApiOperation({ summary: 'Delete an eligible plan with no active subscribers (Master Admin)' })
  delete(@CurrentActor() actor: AuthenticatedActor, @Param('id') id: string) {
    return this.plansService.deleteEligiblePlan(actor.id, id);
  }
}
