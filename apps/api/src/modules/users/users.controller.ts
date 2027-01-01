import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentActor,
  PlatformOnly,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthenticatedActor } from '../../common/types/request-context.type';
import {
  ChangePasswordDto,
  CreatePlatformUserDto,
  UpdateProfileDto,
  UpdateUserStatusDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile and active tenant memberships' })
  getMe(@CurrentActor() actor: AuthenticatedActor) {
    return this.usersService.getMe(actor.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update authenticated user profile' })
  updateMe(@CurrentActor() actor: AuthenticatedActor, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateMe(actor.id, dto);
  }

  @Post('me/change-password')
  @ApiOperation({ summary: 'Change password and revoke active sessions' })
  changePassword(@CurrentActor() actor: AuthenticatedActor, @Body() dto: ChangePasswordDto) {
    return this.usersService.changePassword(actor.id, dto);
  }

  @Get()
  @PlatformOnly()
  @RequirePermissions('platform:tenants:read')
  @ApiOperation({ summary: 'List platform users (Master Admin)' })
  listPlatformUsers(@Query() query: PaginationQueryDto) {
    return this.usersService.listPlatformUsers(query);
  }

  @Post()
  @PlatformOnly()
  @RequirePermissions('platform:tenants:write')
  @ApiOperation({ summary: 'Create platform user (Master Admin)' })
  createPlatformUser(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreatePlatformUserDto,
  ) {
    return this.usersService.createPlatformUser(actor.id, dto);
  }

  @Patch(':id/status')
  @PlatformOnly()
  @RequirePermissions('platform:tenants:write')
  @ApiOperation({ summary: 'Activate, suspend, or disable a platform user (Master Admin)' })
  updateUserStatus(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateUserStatus(actor.id, id, dto);
  }
}
