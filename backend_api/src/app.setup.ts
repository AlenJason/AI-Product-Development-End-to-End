import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { resolveRateLimitConfig } from './auth/rate-limit/rate-limit-config.js';
import { resolveCorsOptions } from './cors-options.js';

// Dùng chung cho main.ts và test e2e, để test chạy đúng cấu hình của server thật.
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const config = app.get(ConfigService);
  // Render đặt 1 proxy trước backend: Express lấy IP thật từ X-Forwarded-For (giới hạn đăng nhập sai đếm theo IP).
  // Không bao giờ đặt cao hơn số proxy thật — người dùng sẽ tự khai IP giả để né giới hạn.
  const { trustProxyHops } = resolveRateLimitConfig((key) => config.get<string>(key));
  if (trustProxyHops > 0) (app.getHttpAdapter().getInstance() as { set: (k: string, v: number) => void }).set('trust proxy', trustProxyHops);
  const cors = resolveCorsOptions((key) => config.get<string>(key));
  if (cors) app.enableCors(cors);

  const document = new DocumentBuilder()
    .setTitle('SmartFit AI API')
    .setDescription('Backend API cho SmartFit AI — xem BRD.md ở repo gốc')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, document));
}
