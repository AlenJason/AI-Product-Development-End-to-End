import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AppService, type HealthStatus } from './app.service.js';

@ApiTags('health')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('health')
  @ApiOkResponse({
    description:
      'gemini = "configured" khi đã có GEMINI_API_KEY, "fallback" khi đang dùng dữ liệu mẫu; ' +
      'auth_mode = "mock" (đăng nhập giả lập) hoặc "google"; ' +
      'google_login = "enabled" | "mock" (chỉ khi phát triển) | "disabled" (production chưa bật Google); ' +
      'password_reset = "enabled" | "disabled" (production chưa cấu hình gửi email)',
  })
  getHealth(): HealthStatus {
    return this.appService.getHealth();
  }
}
