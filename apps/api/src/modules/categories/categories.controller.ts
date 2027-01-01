import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { TenantContext } from '../../common/types/request-context.type';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/categories.dto';

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Public()
  @Get('storefront')
  @ApiOperation({ summary: 'List active categories for storefront (resolved via X-Store-Domain)' })
  listStorefront(@CurrentTenant() tenant?: TenantContext) {
    if (!tenant) {
      throw new BadRequestException({
        code: 'STORE_DOMAIN_REQUIRED',
        message: 'A verified X-Store-Domain header is required.',
      });
    }
    return this.categoriesService.list(tenant.tenantId, true);
  }

  @ApiBearerAuth()
  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:categories:read')
  @ApiOperation({ summary: 'List all categories for current tenant' })
  list(@CurrentTenant() tenant: TenantContext) {
    return this.categoriesService.list(tenant.tenantId, false);
  }

  @ApiBearerAuth()
  @Post()
  @TenantScoped()
  @RequirePermissions('tenant:categories:write')
  @ApiOperation({ summary: 'Create category in current tenant' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(tenant.tenantId, dto);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @TenantScoped()
  @RequirePermissions('tenant:categories:write')
  @ApiOperation({ summary: 'Update category in current tenant' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(tenant.tenantId, id, dto);
  }

  @ApiBearerAuth()
  @Delete(':id')
  @TenantScoped()
  @RequirePermissions('tenant:categories:write')
  @ApiOperation({ summary: 'Delete (soft-archive) category in current tenant' })
  remove(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.categoriesService.remove(tenant.tenantId, id);
  }
}
