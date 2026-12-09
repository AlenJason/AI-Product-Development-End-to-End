import { Column, Entity, PrimaryColumn } from 'typeorm';

// Bộ đếm giới hạn đăng nhập sai / gửi mã (cửa sổ cố định). Khoá là SHA-256 của "loại:email|ip" — không lưu email/IP.
@Entity('auth_rate_limits')
export class AuthRateLimit {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  key: string;

  // Thời điểm mở cửa sổ, mili-giây epoch (số để câu upsert so sánh giống nhau trên SQLite và MySQL).
  @Column({ type: 'bigint' })
  window_start_ms: number;

  @Column({ type: 'integer' })
  count: number;
}
