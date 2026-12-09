import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ example: 'minh@vku.edu.vn' })
  @IsEmail({}, { message: 'Email không hợp lệ.' })
  @MaxLength(320)
  email: string;

  @ApiProperty({ example: '123456', description: 'Mã 6 chữ số gửi qua email' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Mã xác nhận gồm 6 chữ số.' })
  code: string;

  // Cùng ràng buộc với RegisterDto.password.
  @ApiProperty({ example: 'matkhaumoi123' })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu tối thiểu 6 ký tự.' })
  @MaxLength(100)
  new_password: string;
}
