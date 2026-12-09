import type { MigrationInterface, QueryRunner } from 'typeorm';

// Thu hồi phiên khi đổi / đặt lại mật khẩu (BRD 2.8.0). Tài khoản có sẵn nhận 0 — khớp token cũ không có `ver`.
export class MysqlTokenVersion1796300000000 implements MigrationInterface {
  name = 'MysqlTokenVersion1796300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `users` ADD `token_version` int NOT NULL DEFAULT 0');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `users` DROP COLUMN `token_version`');
  }
}
