import { resolveRateLimitConfig } from './rate-limit-config.js';

const resolve = (env: Record<string, string>) => resolveRateLimitConfig((key) => env[key]);

describe('resolveRateLimitConfig', () => {
  it('mặc định bật, không tin proxy', () => {
    expect(resolve({})).toEqual({ enabled: true, trustProxyHops: 0 });
  });
  it('RATE_LIMIT_AUTH=off tắt', () => {
    expect(resolve({ RATE_LIMIT_AUTH: 'off' }).enabled).toBe(false);
  });
  it('TRUST_PROXY_HOPS=1 (Render)', () => {
    expect(resolve({ TRUST_PROXY_HOPS: '1' }).trustProxyHops).toBe(1);
  });
  it.each([
    [{ RATE_LIMIT_AUTH: 'tắt' }, /RATE_LIMIT_AUTH/],
    [{ TRUST_PROXY_HOPS: '-1' }, /TRUST_PROXY_HOPS/],
    [{ TRUST_PROXY_HOPS: 'abc' }, /TRUST_PROXY_HOPS/],
  ])('giá trị sai %j → không khởi động', (env, message) => {
    expect(() => resolve(env)).toThrow(message);
  });
});
