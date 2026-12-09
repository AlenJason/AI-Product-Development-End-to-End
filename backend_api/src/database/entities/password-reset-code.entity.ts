import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { User } from './user.entity.js';

// Mã OTP quên mật khẩu (BRD FR-6). Chỉ lưu HMAC của mã, không lưu mã gốc.
@Entity('password_reset_codes')
@Index(['user_id', 'created_at'])
export class PasswordResetCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @Column({ type: 'varchar', length: 36 })
  user_id: string;

  // HMAC-SHA256(JWT_SECRET, "<user_id>:<mã>"), dạng hex.
  @Column({ type: 'varchar', length: 64 })
  code_hash: string;

  @Column({ type: 'datetime' })
  expires_at: Date;

  @Column({ type: 'integer', default: 0 })
  attempts: number;

  // Đã dùng hoặc bị thay bằng mã mới.
  @Column({ type: 'datetime', nullable: true })
  consumed_at: Date | null;

  // Gán trong code (đồng hồ của service) để tính thời gian chờ gửi lại chính xác tới mili giây.
  @Column({ type: 'datetime' })
  created_at: Date;
}
