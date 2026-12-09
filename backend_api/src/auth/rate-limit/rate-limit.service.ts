import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CLOCK } from '../password-reset/password-reset.service.js';

export interface RateLimitResult {
  allowed: boolean;
  // 0 khi còn lượt; ngược lại số giây tới khi cửa sổ hiện tại hết.
  retryAfterSeconds: number;
}

// Bộ đếm cửa sổ cố định trong DB (đúng cả khi chạy nhiều instance). Mỗi lần tăng là một câu upsert atomic.
@Injectable()
export class RateLimitService {
  constructor(
    private readonly ds: DataSource,
    @Inject(CLOCK) private readonly now: () => Date,
  ) {}

  async hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const id = hashKey(key);
    const now = this.now().getTime();
    const expired = now - windowMs;
    if (this.ds.options.type === 'mysql') {
      // MySQL gán lần lượt từ trái sang phải: `count` tính trước, lúc window_start_ms vẫn là giá trị cũ.
      await this.ds.query(
        'INSERT INTO `auth_rate_limits` (`key`, `window_start_ms`, `count`) VALUES (?, ?, 1) ' +
          'ON DUPLICATE KEY UPDATE `count` = IF(`window_start_ms` <= ?, 1, `count` + 1), ' +
          '`window_start_ms` = IF(`window_start_ms` <= ?, VALUES(`window_start_ms`), `window_start_ms`)',
        [id, now, expired, expired],
      );
    } else {
      // SQLite tính mọi biểu thức SET trên giá trị cũ rồi mới gán.
      await this.ds.query(
        'INSERT INTO auth_rate_limits (key, window_start_ms, count) VALUES (?, ?, 1) ' +
          'ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start_ms <= ? THEN 1 ELSE count + 1 END, ' +
          'window_start_ms = CASE WHEN window_start_ms <= ? THEN excluded.window_start_ms ELSE window_start_ms END',
        [id, now, expired, expired],
      );
    }
    const row = await this.read(id);
    return result(row, limit, windowMs, now, true);
  }

  // Đọc mà không tăng: chặn trước khi xử lý request.
  async peek(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = this.now().getTime();
    return result(await this.read(hashKey(key)), limit, windowMs, now, false);
  }

  async reset(key: string): Promise<void> {
    await this.ds.query(this.ds.options.type === 'mysql' ? 'DELETE FROM `auth_rate_limits` WHERE `key` = ?' : 'DELETE FROM auth_rate_limits WHERE key = ?', [hashKey(key)]);
  }

  private async read(id: string): Promise<{ count: number; start: number } | null> {
    const rows = (await this.ds.query(
      this.ds.options.type === 'mysql'
        ? 'SELECT `count`, `window_start_ms` FROM `auth_rate_limits` WHERE `key` = ?'
        : 'SELECT count, window_start_ms FROM auth_rate_limits WHERE key = ?',
      [id],
    )) as { count: number | string; window_start_ms: number | string }[];
    return rows[0] ? { count: Number(rows[0].count), start: Number(rows[0].window_start_ms) } : null;
  }
}

function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

// hit: lượt vừa đếm phải ≤ limit. peek: còn chỗ cho thêm một lượt (count < limit).
function result(
  row: { count: number; start: number } | null,
  limit: number,
  windowMs: number,
  now: number,
  counted: boolean,
): RateLimitResult {
  if (!row || row.start + windowMs <= now) return { allowed: true, retryAfterSeconds: 0 };
  const allowed = counted ? row.count <= limit : row.count < limit;
  return { allowed, retryAfterSeconds: allowed ? 0 : Math.ceil((row.start + windowMs - now) / 1000) };
}
