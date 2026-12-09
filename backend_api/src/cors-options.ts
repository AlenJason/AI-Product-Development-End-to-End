import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';

// Khi phát triển, Flutter web chạy ở cổng ngẫu nhiên trên localhost (`flutter run -d chrome`).
const DEV_ORIGINS = [/^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];

// CORS chỉ cần cho bản web của app — trình duyệt chặn request khác origin nếu backend không cho phép.
// App mobile không gửi Origin nên không bị ảnh hưởng. Không dùng cookie (đăng nhập bằng header Authorization),
// nên credentials: false. Sai cấu hình → ném lỗi, backend không khởi động.
export function resolveCorsOptions(env: (key: string) => string | undefined): CorsOptions | null {
  const listed = (env('CORS_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  for (const origin of listed) {
    if (!/^https?:\/\/[^/\s]+$/.test(origin)) {
      throw new Error(`CORS_ORIGINS: "${origin}" phải có dạng http(s)://host[:port], không có đường dẫn.`);
    }
  }
  // Deploy mà không khai báo origin → tắt CORS, chỉ app mobile gọi được.
  // Không mở rộng cho *.vercel.app: ai cũng tạo được domain đó. Web app trên Vercel phải được khai trong CORS_ORIGINS.
  if (listed.length === 0 && env('NODE_ENV')?.trim() === 'production') return null;
  return {
    // Mục localhost/127.0.0.1 trong danh sách mở cho mọi cổng của chính host đó (flutter run -d chrome đổi cổng).
    origin:
      listed.length === 0 ? DEV_ORIGINS : [...listed, ...DEV_ORIGINS.filter((rx) => listed.some((item) => rx.test(item)))],
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
    maxAge: 600,
  };
}
