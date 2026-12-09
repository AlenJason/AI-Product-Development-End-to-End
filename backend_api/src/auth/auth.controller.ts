import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Post,
  Put,
  Req,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { User } from '../database/entities/user.entity.js';
import { AUTH_CONFIG, type AuthConfig } from './auth-config.js';
import { AuthService } from './auth.service.js';
import { AuthResponseDto, ChangePasswordResponseDto } from './dto/auth-response.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { ForgotPasswordDto, ForgotPasswordResponseDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { PasswordResetService, RESEND_AFTER_SECONDS } from './password-reset/password-reset.service.js';
import { AuthThrottle, TooManyAttemptsFilter } from './rate-limit/auth-throttle.js';
import { normalizeIp } from './rate-limit/client-ip.js';
import { GoogleLoginDto } from './dto/google-login.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { CurrentUser, JwtAuthGuard } from './jwt-auth.guard.js';

@ApiTags('auth')
@Controller('api/v1')
@UseFilters(TooManyAttemptsFilter)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    private readonly passwordReset: PasswordResetService,
    private readonly throttle: AuthThrottle,
  ) {}

  @Post('auth/password/forgot')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gửi mã OTP 6 số đặt lại mật khẩu qua email (không lộ email có tồn tại hay không)' })
  @ApiOkResponse({ type: ForgotPasswordResponseDto })
  @ApiServiceUnavailableResponse({ description: 'Máy chủ chưa cấu hình gửi email (MAIL_MODE)' })
  @ApiTooManyRequestsResponse({ description: 'Quá 10 lần/giờ từ cùng một IP' })
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request): Promise<ForgotPasswordResponseDto> {
    await this.throttle.beforeForgot(normalizeIp(req.ip));
    await this.passwordReset.requestCode(dto.email);
    return { message: 'Nếu email đã đăng ký, mã xác nhận đã được gửi.', resend_after_seconds: RESEND_AFTER_SECONDS };
  }

  @Post('auth/password/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đặt mật khẩu mới bằng mã OTP; thành công thì đăng nhập luôn' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiBadRequestResponse({ description: 'Mã sai, hết hạn hoặc đã hết lượt thử' })
  @ApiTooManyRequestsResponse({ description: 'Quá 20 lần nhập sai/giờ từ cùng một IP' })
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request): Promise<AuthResponseDto> {
    const ip = normalizeIp(req.ip);
    await this.throttle.beforeReset(ip);
    try {
      const user = await this.passwordReset.resetPassword(dto.email, dto.code, dto.new_password);
      return await this.auth.issueToken(user);
    } catch (error) {
      if (error instanceof BadRequestException) await this.throttle.failedReset(ip);
      throw error;
    }
  }

  @Post('auth/register')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng ký tài khoản mới bằng email và mật khẩu' })
  @ApiOkResponse({ type: AuthResponseDto })
  register(@Body() dto: RegisterDto): Promise<AuthResponseDto> {
    return this.auth.register(dto);
  }

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập bằng email và mật khẩu' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: 'Email hoặc mật khẩu không đúng' })
  @ApiTooManyRequestsResponse({ description: 'Sai quá 5 lần/15 phút (email + IP) hoặc 30 lần/15 phút (IP)' })
  async loginWithPassword(@Body() dto: LoginDto, @Req() req: Request): Promise<AuthResponseDto> {
    const ip = normalizeIp(req.ip);
    await this.throttle.beforeLogin(dto.email, ip);
    try {
      const result = await this.auth.login(dto);
      await this.throttle.succeededLogin(dto.email, ip);
      return result;
    } catch (error) {
      if (error instanceof UnauthorizedException) await this.throttle.failedLogin(dto.email, ip);
      throw error;
    }
  }

  @Post('auth/change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Đổi mật khẩu cho tài khoản đang đăng nhập; mọi phiên khác bị đăng xuất, response có token mới cho máy này',
  })
  @ApiOkResponse({ type: ChangePasswordResponseDto })
  @ApiBadRequestResponse({ description: 'Mật khẩu hiện tại không đúng' })
  @ApiUnauthorizedResponse({ description: 'Chưa đăng nhập hoặc phiên đã hết hiệu lực' })
  changePassword(
    @CurrentUser() user: User,
    @Body() dto: ChangePasswordDto,
  ): Promise<ChangePasswordResponseDto> {
    return this.auth.changePassword(user.id, dto);
  }

  @Post('auth/google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đổi Google ID Token lấy JWT của SmartFit (BRD FR-6)' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: 'ID Token không xác minh được' })
  @ApiNotFoundResponse({ description: 'Production chưa bật đăng nhập Google (AUTH_MODE=mock)' })
  login(@Body() dto: GoogleLoginDto): Promise<AuthResponseDto> {
    if (this.config.googleLogin === 'disabled') {
      throw new NotFoundException('Đăng nhập Google chưa được bật trên máy chủ này.');
    }
    return this.auth.loginWithGoogle(dto.id_token);
  }

  @Get('me/profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy thông tin thể trạng đã lưu của tài khoản' })
  getProfile(@CurrentUser() user: User): Promise<{ profile: Record<string, unknown> | null }> {
    return this.auth.getProfile(user.id);
  }

  @Put('me/profile')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lưu hoặc cập nhật thông tin thể trạng của tài khoản' })
  updateProfile(
    @CurrentUser() user: User,
    @Body() profile: Record<string, unknown>,
  ): Promise<{ success: boolean; profile: Record<string, unknown> }> {
    return this.auth.updateProfile(user.id, profile);
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xoá tài khoản và toàn bộ lịch sử kế hoạch (BRD FR-6.4)' })
  @ApiNoContentResponse({ description: 'Đã xoá' })
  @ApiUnauthorizedResponse({ description: 'Chưa đăng nhập hoặc token sai' })
  async deleteAccount(@CurrentUser() user: User): Promise<void> {
    await this.auth.deleteAccount(user.id);
  }
}
