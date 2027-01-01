import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CurrentActor,
  Public,
  RequirePermissions,
  TenantScoped,
} from '../../common/decorators/auth.decorators';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthenticatedActor, TenantContext } from '../../common/types/request-context.type';
import {
  CustomerLoginDto,
  CustomerRegisterDto,
  ToggleWishlistDto,
  UpdateCustomerProfileDto,
  UpdateCustomerStatusDto,
  UpsertCustomerAddressDto,
} from './dto/customers.dto';
import { CustomersService } from './customers.service';

@ApiTags('Customers')
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/register')
  @ApiOperation({ summary: 'Customer registration scoped to verified store domain' })
  register(@CurrentTenant() tenant: TenantContext | undefined, @Body() dto: CustomerRegisterDto) {
    if (!tenant) {
      throw new BadRequestException({ code: 'STORE_DOMAIN_REQUIRED', message: 'Verified X-Store-Domain header required.' });
    }
    return this.customersService.registerCustomer(tenant.tenantId, dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/login')
  @ApiOperation({ summary: 'Customer login scoped to verified store domain' })
  login(@CurrentTenant() tenant: TenantContext | undefined, @Body() dto: CustomerLoginDto) {
    if (!tenant) {
      throw new BadRequestException({ code: 'STORE_DOMAIN_REQUIRED', message: 'Verified X-Store-Domain header required.' });
    }
    return this.customersService.loginCustomer(tenant.tenantId, dto);
  }

  @ApiBearerAuth()
  @Get('me')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Get authenticated customer profile and addresses' })
  getMe(@CurrentTenant() tenant: TenantContext, @CurrentActor() actor: AuthenticatedActor) {
    return this.customersService.getMyProfile(tenant.tenantId, actor.id);
  }

  @ApiBearerAuth()
  @Patch('me')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Update authenticated customer profile' })
  updateMe(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: UpdateCustomerProfileDto,
  ) {
    return this.customersService.updateMyProfile(tenant.tenantId, actor.id, dto);
  }

  @ApiBearerAuth()
  @Post('me/addresses')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Add address to customer address book' })
  addAddress(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: UpsertCustomerAddressDto,
  ) {
    return this.customersService.addAddress(tenant.tenantId, actor.id, dto);
  }

  @ApiBearerAuth()
  @Delete('me/addresses/:id')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Delete address from customer address book' })
  deleteAddress(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
  ) {
    return this.customersService.deleteAddress(tenant.tenantId, actor.id, id);
  }

  @ApiBearerAuth()
  @Get('me/wishlist')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'List authenticated customer wishlist items' })
  listWishlist(@CurrentTenant() tenant: TenantContext, @CurrentActor() actor: AuthenticatedActor) {
    return this.customersService.listWishlist(tenant.tenantId, actor.id);
  }

  @ApiBearerAuth()
  @Post('me/wishlist')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Add product to wishlist' })
  addWishlist(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: ToggleWishlistDto,
  ) {
    return this.customersService.addWishlistItem(tenant.tenantId, actor.id, dto);
  }

  @ApiBearerAuth()
  @Delete('me/wishlist/:id')
  @TenantScoped()
  @RequirePermissions('customer:self')
  @ApiOperation({ summary: 'Remove product from wishlist' })
  removeWishlist(
    @CurrentTenant() tenant: TenantContext,
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
  ) {
    return this.customersService.removeWishlistItem(tenant.tenantId, actor.id, id);
  }

  // Tenant Admin routes
  @ApiBearerAuth()
  @Get()
  @TenantScoped()
  @RequirePermissions('tenant:customers:read')
  @ApiOperation({ summary: 'List customers for current tenant (Tenant Admin)' })
  listTenantCustomers(@CurrentTenant() tenant: TenantContext, @Query() query: PaginationQueryDto) {
    return this.customersService.listTenantCustomers(tenant.tenantId, query);
  }

  @ApiBearerAuth()
  @Get(':id')
  @TenantScoped()
  @RequirePermissions('tenant:customers:read')
  @ApiOperation({ summary: 'Get customer profile, purchase history, and total spending (Tenant Admin)' })
  getTenantCustomer(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.customersService.getTenantCustomerDetail(tenant.tenantId, id);
  }

  @ApiBearerAuth()
  @Patch(':id/status')
  @TenantScoped()
  @RequirePermissions('tenant:customers:write')
  @ApiOperation({ summary: 'Activate or block a store customer (Tenant Admin)' })
  updateStatus(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerStatusDto,
  ) {
    return this.customersService.updateTenantCustomerStatus(tenant.tenantId, id, dto);
  }
}
