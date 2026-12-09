import type { ConfigService } from '@nestjs/config';
import type { DataSourceOptions } from 'typeorm';
import { PlanRecord } from './entities/plan-record.entity.js';
import { User } from './entities/user.entity.js';
import { FeedbackReceipt } from './entities/feedback-receipt.entity.js';
import { PasswordResetCode } from './entities/password-reset-code.entity.js';
import { AuthRateLimit } from './entities/auth-rate-limit.entity.js';
import { PlanMealItem } from './entities/plan-meal-item.entity.js';
import { PlanWorkoutItem } from './entities/plan-workout-item.entity.js';
import { InitialSchema1790208000000 } from './migrations/1790208000000-initial-schema.js';
import { FeedbackReceipts1793498400000 } from './migrations/1793498400000-feedback-receipts.js';
import { UserPasswords1794000000000 } from './migrations/1794000000000-user-passwords.js';
import { UserProfile1794500000000 } from './migrations/1794500000000-user-profile.js';
import { ReadableSchema1795540000000 } from './migrations/1795540000000-readable-schema.js';
import { PasswordResetCodes1796000000000 } from './migrations/1796000000000-password-reset-codes.js';
import { PasswordResetCooldown1796100000000 } from './migrations/1796100000000-password-reset-cooldown.js';
import { PlanCreatedAtMs1796150000000 } from './migrations/1796150000000-plan-created-at-ms.js';
import { TokenVersion1796300000000 } from './migrations/1796300000000-token-version.js';
import { AuthRateLimits1796400000000 } from './migrations/1796400000000-auth-rate-limits.js';
import { MysqlBaseline1796200000000 } from './migrations/mysql/1796200000000-mysql-baseline.js';
import { MysqlPasswordReset1796200000001 } from './migrations/mysql/1796200000001-mysql-password-reset.js';
import { MysqlPlanCreatedAtMs1796200000002 } from './migrations/mysql/1796200000002-mysql-plan-created-at-ms.js';
import { MysqlTokenVersion1796300000000 } from './migrations/mysql/1796300000000-mysql-token-version.js';
import { MysqlAuthRateLimits1796400000000 } from './migrations/mysql/1796400000000-mysql-auth-rate-limits.js';

export const DEFAULT_DATABASE_PATH = 'database.sqlite';
const ENTITIES = [User, PlanRecord, FeedbackReceipt, PlanMealItem, PlanWorkoutItem, PasswordResetCode, AuthRateLimit];

// Bộ migration riêng cho MySQL/TiDB (cú pháp khác SQLite). Đổi entity = thêm migration cho CẢ HAI bộ.
export const MYSQL_MIGRATIONS = [
  MysqlBaseline1796200000000,
  MysqlPasswordReset1796200000001,
  MysqlPlanCreatedAtMs1796200000002,
  MysqlTokenVersion1796300000000,
  MysqlAuthRateLimits1796400000000,
];

export interface MysqlConnection {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  ssl?: { minVersion: 'TLSv1.2'; rejectUnauthorized: boolean };
}

// Dùng chung cho app, script db:migrate và test MySQL. Không bao giờ synchronize: TypeORM có thể xoá cột kèm dữ liệu
// khi entity đổi tên/kiểu — mọi thay đổi schema đi qua MYSQL_MIGRATIONS.
export function mysqlDataSourceOptions(conn: MysqlConnection, runMigrations = true): DataSourceOptions {
  return {
    type: 'mysql',
    ...conn,
    entities: ENTITIES,
    migrations: MYSQL_MIGRATIONS,
    migrationsRun: runMigrations,
    synchronize: false,
    bigNumberStrings: false,
    charset: 'utf8mb4',
  };
}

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
      PlanCreatedAtMs1796150000000,
      TokenVersion1796300000000,
      AuthRateLimits1796400000000,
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
    return mysqlDataSourceOptions(
      {
        host: config.get<string>('DB_HOST')?.trim() || 'localhost',
        port: Number(config.get<string>('DB_PORT')) || 3306,
        username: config.get<string>('DB_USERNAME')?.trim() || 'root',
        password: config.get<string>('DB_PASSWORD') ?? '',
        database: config.get<string>('DB_DATABASE')?.trim() || 'smartfit_db',
        ssl: useSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: verifyCert } : undefined,
      },
      // false: chỉ chạy migration bằng `npm run db:migrate` (ví dụ ở bước build), không chạy lúc khởi động.
      config.get<string>('DATABASE_RUN_MIGRATIONS')?.trim().toLowerCase() !== 'false',
    );
  }
  return dataSourceOptions(
    config.get<string>('DATABASE_PATH')?.trim() || DEFAULT_DATABASE_PATH,
  );
}
