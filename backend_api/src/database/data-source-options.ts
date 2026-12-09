import type { ConfigService } from '@nestjs/config';
import type { DataSourceOptions } from 'typeorm';
import { PlanRecord } from './entities/plan-record.entity.js';
import { User } from './entities/user.entity.js';
import { FeedbackReceipt } from './entities/feedback-receipt.entity.js';
import { PasswordResetCode } from './entities/password-reset-code.entity.js';
import { PlanMealItem } from './entities/plan-meal-item.entity.js';
import { PlanWorkoutItem } from './entities/plan-workout-item.entity.js';
import { InitialSchema1790208000000 } from './migrations/1790208000000-initial-schema.js';
import { FeedbackReceipts1793498400000 } from './migrations/1793498400000-feedback-receipts.js';
import { UserPasswords1794000000000 } from './migrations/1794000000000-user-passwords.js';
import { UserProfile1794500000000 } from './migrations/1794500000000-user-profile.js';
import { ReadableSchema1795540000000 } from './migrations/1795540000000-readable-schema.js';
import { PasswordResetCodes1796000000000 } from './migrations/1796000000000-password-reset-codes.js';
import { PasswordResetCooldown1796100000000 } from './migrations/1796100000000-password-reset-cooldown.js';

export const DEFAULT_DATABASE_PATH = 'database.sqlite';
const ENTITIES = [User, PlanRecord, FeedbackReceipt, PlanMealItem, PlanWorkoutItem, PasswordResetCode];

// Dùng chung cho DatabaseModule và test. Không bao giờ bật `synchronize` cho SQLite: TypeORM có thể xoá cột
// và dữ liệu khi entity đổi. Đổi entity = viết migration mới.
export function dataSourceOptions(database: string): DataSourceOptions {
  return {
    type: 'better-sqlite3',
    database,
    entities: ENTITIES,
    migrations: [
      InitialSchema1790208000000,
      FeedbackReceipts1793498400000,
      UserPasswords1794000000000,
      UserProfile1794500000000,
      ReadableSchema1795540000000,
      PasswordResetCodes1796000000000,
      PasswordResetCooldown1796100000000,
    ],
    migrationsRun: true,
    synchronize: false,
  };
}

/** Chọn cấu hình MySQL hoặc SQLite dựa theo biến môi trường DB_TYPE. */
export function resolveDataSourceOptions(config: ConfigService): DataSourceOptions {
  const dbType = config.get<string>('DB_TYPE')?.trim().toLowerCase();
  if (dbType === 'mysql') {
    const useSsl = config.get<string>('DB_SSL')?.trim().toLowerCase() === 'true';
    // Mặc định không kiểm chứng chỉ để giữ hành vi bản deploy hiện tại; bật DB_SSL_REJECT_UNAUTHORIZED=true để chống
    // nghe lén giữa backend và TiDB (docs/DEPLOY_CHECKLIST.md).
    const verifyCert = config.get<string>('DB_SSL_REJECT_UNAUTHORIZED')?.trim().toLowerCase() === 'true';
    return {
      type: 'mysql',
      host: config.get<string>('DB_HOST')?.trim() || 'localhost',
      port: Number(config.get<string>('DB_PORT')) || 3306,
      username: config.get<string>('DB_USERNAME')?.trim() || 'root',
      password: config.get<string>('DB_PASSWORD') ?? '',
      database: config.get<string>('DB_DATABASE')?.trim() || 'smartfit_db',
      entities: ENTITIES,
      synchronize: true,
      bigNumberStrings: false,
      charset: 'utf8mb4',
      ssl: useSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: verifyCert } : undefined,
    };
  }
  return dataSourceOptions(
    config.get<string>('DATABASE_PATH')?.trim() || DEFAULT_DATABASE_PATH,
  );
}
