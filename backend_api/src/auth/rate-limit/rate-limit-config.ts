export interface RateLimitConfig {
  // false khi RATE_LIMIT_AUTH=off (test); production luôn bật.
  enabled: boolean;
  // Số proxy đứng trước backend (Render = 1) để Express lấy đúng IP từ X-Forwarded-For; 0 = dùng IP kết nối.
  trustProxyHops: number;
}

export const RATE_LIMIT_CONFIG = Symbol('RATE_LIMIT_CONFIG');

// Sai cấu hình → ném lỗi, backend không khởi động.
export function resolveRateLimitConfig(env: (key: string) => string | undefined): RateLimitConfig {
  const mode = env('RATE_LIMIT_AUTH')?.trim() ?? '';
  if (mode !== '' && mode !== 'off') {
    throw new Error(`RATE_LIMIT_AUTH chỉ nhận "off" hoặc để trống (đang là "${mode}").`);
  }
  const hops = env('TRUST_PROXY_HOPS')?.trim() || '0';
  if (!/^\d+$/.test(hops)) {
    throw new Error(`TRUST_PROXY_HOPS phải là số nguyên ≥ 0 (đang là "${hops}").`);
  }
  return { enabled: mode !== 'off', trustProxyHops: Number(hops) };
}
