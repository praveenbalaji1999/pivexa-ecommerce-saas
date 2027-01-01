import { Body, Controller, Delete, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentActor, Public } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor, PivexaRequest } from '../../common/types/request-context.type';
import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  ResetPasswordDto,
  SwitchTenantDto,
  VerifyEmailDto,
} from './dto/auth.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @ApiOperation({ summary: 'Login for PIVEXA Master Admin or Tenant Admin users' })
  login(@Body() dto: LoginDto, @Req() req: PivexaRequest) {
    return this.authService.login(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and issue a fresh access token' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: PivexaRequest) {
    return this.authService.refresh(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Post('switch-tenant')
  @ApiOperation({ summary: 'Switch active tenant workspace (verified against TenantMembership)' })
  switchTenant(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: SwitchTenantDto,
    @Req() req: PivexaRequest,
  ) {
    return this.authService.switchTenant(actor.id, actor.sessionId, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Post('logout')
  @ApiOperation({ summary: 'Revoke current session' })
  logout(@CurrentActor() actor: AuthenticatedActor, @Req() req: PivexaRequest) {
    return this.authService.logout(actor.sessionId, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Post('logout-all')
  @ApiOperation({ summary: 'Revoke all active sessions for current user' })
  logoutAll(@CurrentActor() actor: AuthenticatedActor, @Req() req: PivexaRequest) {
    return this.authService.logoutAll(actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth()
  @Get('sessions')
  @ApiOperation({ summary: 'List active sessions for current user' })
  listSessions(@CurrentActor() actor: AuthenticatedActor) {
    return this.authService.listSessions(actor.id);
  }

  @ApiBearerAuth()
  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Revoke a specific session owned by current user' })
  revokeSession(@CurrentActor() actor: AuthenticatedActor, @Param('id') id: string) {
    return this.authService.revokeSession(actor.id, id);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  @ApiOperation({ summary: 'Request password reset token' })
  forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: PivexaRequest) {
    return this.authService.forgotPassword(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset-password')
  @ApiOperation({ summary: 'Reset password using single-use token and revoke all sessions' })
  resetPassword(@Body() dto: ResetPasswordDto, @Req() req: PivexaRequest) {
    return this.authService.resetPassword(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Public()
  @Post('verify-email')
  @ApiOperation({ summary: 'Verify account email address with single-use token' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }
}
