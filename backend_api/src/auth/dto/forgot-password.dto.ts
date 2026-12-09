import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, MaxLength } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'minh@vku.edu.vn' })
  @IsEmail({}, { message: 'Email không hợp lệ.' })
  @MaxLength(320)
  email: string;
}

export class ForgotPasswordResponseDto {
  @ApiProperty({ example: 'Nếu email đã đăng ký, mã xác nhận đã được gửi.' })
  message: string;

  @ApiProperty({ example: 60, description: 'Số giây tối thiểu trước khi được gửi lại mã' })
  resend_after_seconds: number;
}
