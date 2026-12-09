import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, NotFoundException, Post, Put, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiServiceUnavailableResponse,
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
import { GoogleLoginDto } from './dto/google-login.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { CurrentUser, JwtAuthGuard } from './jwt-auth.guard.js';

@ApiTags('auth')
@Controller('api/v1')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Post('auth/password/forgot')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gửi mã OTP 6 số đặt lại mật khẩu qua email (không lộ email có tồn tại hay không)' })
  @ApiOkResponse({ type: ForgotPasswordResponseDto })
  @ApiServiceUnavailableResponse({ description: 'Máy chủ chưa cấu hình gửi email (MAIL_MODE)' })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<ForgotPasswordResponseDto> {
    await this.passwordReset.requestCode(dto.email);
    return { message: 'Nếu email đã đăng ký, mã xác nhận đã được gửi.', resend_after_seconds: RESEND_AFTER_SECONDS };
  }

  @Post('auth/password/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đặt mật khẩu mới bằng mã OTP; thành công thì đăng nhập luôn' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiBadRequestResponse({ description: 'Mã sai, hết hạn hoặc đã hết lượt thử' })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<AuthResponseDto> {
    const user = await this.passwordReset.resetPassword(dto.email, dto.code, dto.new_password);
    return this.auth.issueToken(user);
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
  loginWithPassword(@Body() dto: LoginDto): Promise<AuthResponseDto> {
    return this.auth.login(dto);
  }

  @Post('auth/change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Đổi mật khẩu cho tài khoản đang đăng nhập; mọi phiên khác bị đăng xuất, response có token mới cho máy này',
  })
  @ApiOkResponse({ type: ChangePasswordResponseDto })
  @ApiUnauthorizedResponse({ description: 'Chưa đăng nhập hoặc mật khẩu hiện tại không đúng' })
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
