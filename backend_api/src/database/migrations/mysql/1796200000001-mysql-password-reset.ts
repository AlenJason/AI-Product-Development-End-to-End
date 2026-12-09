import type { MigrationInterface, QueryRunner } from 'typeorm';

// Quên mật khẩu bằng OTP (BRD 2.7.0): bảng password_reset_codes và thời điểm cấp mã gần nhất trên users.
export class MysqlPasswordReset1796200000001 implements MigrationInterface {
  name = 'MysqlPasswordReset1796200000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("CREATE TABLE `password_reset_codes` (`id` varchar(36) NOT NULL, `user_id` varchar(36) NOT NULL, `code_hash` varchar(64) NOT NULL, `expires_at` datetime NOT NULL, `attempts` int NOT NULL DEFAULT '0', `consumed_at` datetime NULL, `created_at` datetime NOT NULL, INDEX `IDX_d8dbdac50f22ba4c8738fd4552` (`user_id`, `created_at`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await queryRunner.query("ALTER TABLE `users` ADD `password_reset_requested_at` datetime NULL");
    await queryRunner.query("ALTER TABLE `password_reset_codes` ADD CONSTRAINT `FK_421ca49f5a7b180365035267ca6` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION");
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("ALTER TABLE `password_reset_codes` DROP FOREIGN KEY `FK_421ca49f5a7b180365035267ca6`");
    await queryRunner.query("ALTER TABLE `users` DROP COLUMN `password_reset_requested_at`");
    await queryRunner.query("DROP INDEX `IDX_d8dbdac50f22ba4c8738fd4552` ON `password_reset_codes`");
    await queryRunner.query("DROP TABLE `password_reset_codes`");
  }
}
