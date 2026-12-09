import type { DataSource } from 'typeorm';
import { createMemoryDataSource } from '../../../test/memory-data-source.js';
import { RateLimitService } from './rate-limit.service.js';

const MINUTE = 60_000;

describe('RateLimitService (SQLite trong RAM)', () => {
  let ds: DataSource;
  let t: number;
  const build = () => new RateLimitService(ds, () => new Date(t));

  beforeEach(async () => {
    ds = await createMemoryDataSource();
    t = Date.parse('2026-12-10T00:00:00Z');
  });
  afterEach(async () => {
    await ds.destroy();
  });

  it('cho tới đúng giới hạn rồi chặn, kèm số giây còn lại của cửa sổ', async () => {
    const limiter = build();
    for (let i = 0; i < 5; i++) expect((await limiter.hit('login:a', 5, 15 * MINUTE)).allowed).toBe(true);
    t += 2 * MINUTE;
    const blocked = await limiter.hit('login:a', 5, 15 * MINUTE);
    expect(blocked).toEqual({ allowed: false, retryAfterSeconds: 13 * 60 });
    expect((await limiter.peek('login:a', 5, 15 * MINUTE)).allowed).toBe(false);
  });

  it('hết cửa sổ thì đếm lại từ đầu', async () => {
    const limiter = build();
    for (let i = 0; i < 6; i++) await limiter.hit('login:a', 5, 15 * MINUTE);
    t += 15 * MINUTE;
    expect((await limiter.peek('login:a', 5, 15 * MINUTE)).allowed).toBe(true);
    expect((await limiter.hit('login:a', 5, 15 * MINUTE)).allowed).toBe(true);
  });

  it('reset xoá bộ đếm của đúng khoá đó', async () => {
    const limiter = build();
    for (let i = 0; i < 5; i++) await limiter.hit('login:a', 5, 15 * MINUTE);
    await limiter.hit('login:b', 5, 15 * MINUTE);
    await limiter.reset('login:a');
    expect((await limiter.peek('login:a', 5, 15 * MINUTE)).allowed).toBe(true);
    expect((await ds.query('SELECT count FROM auth_rate_limits')) as unknown[]).toHaveLength(1);
  });

  it('đếm atomic: 20 lần song song được đếm đủ 20', async () => {
    const limiter = build();
    await Promise.all(Array.from({ length: 20 }, () => limiter.hit('login:a', 100, 15 * MINUTE)));
    expect(await ds.query('SELECT count FROM auth_rate_limits')).toEqual([{ count: 20 }]);
  });

  it('không lưu email/IP gốc, chỉ SHA-256', async () => {
    await build().hit('login:minh@vku.edu.vn|203.0.113.7', 5, 15 * MINUTE);
    const [row] = (await ds.query('SELECT key FROM auth_rate_limits')) as { key: string }[];
    expect(row.key).toMatch(/^[0-9a-f]{64}$/);
  });
});
