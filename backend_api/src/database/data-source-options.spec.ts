import type { ConfigService } from '@nestjs/config';
import { resolveDataSourceOptions } from './data-source-options.js';

const config = (env: Record<string, string>) => ({ get: (key: string) => env[key] }) as unknown as ConfigService;
const sslOf = (env: Record<string, string>) =>
  (resolveDataSourceOptions(config({ DB_TYPE: 'mysql', DB_SSL: 'true', ...env })) as { ssl?: { rejectUnauthorized: boolean } }).ssl;

describe('resolveDataSourceOptions — TLS tới MySQL/TiDB', () => {
  it('mặc định không kiểm chứng chỉ (giữ hành vi bản deploy hiện tại)', () => {
    expect(sslOf({})?.rejectUnauthorized).toBe(false);
  });

  it('DB_SSL_REJECT_UNAUTHORIZED=true bật kiểm chứng chỉ', () => {
    expect(sslOf({ DB_SSL_REJECT_UNAUTHORIZED: 'true' })?.rejectUnauthorized).toBe(true);
  });

  it('không bật DB_SSL thì không dùng TLS', () => {
    expect((resolveDataSourceOptions(config({ DB_TYPE: 'mysql' })) as { ssl?: unknown }).ssl).toBeUndefined();
  });
});
