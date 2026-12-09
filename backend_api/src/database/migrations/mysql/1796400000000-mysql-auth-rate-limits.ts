import type { MigrationInterface, QueryRunner } from 'typeorm';

// Giới hạn đăng nhập sai / gửi mã quên mật khẩu (BRD 2.8.0).
export class MysqlAuthRateLimits1796400000000 implements MigrationInterface {
  name = 'MysqlAuthRateLimits1796400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `auth_rate_limits` (`key` varchar(64) NOT NULL, `window_start_ms` bigint NOT NULL, `count` int NOT NULL, PRIMARY KEY (`key`)) ENGINE=InnoDB',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `auth_rate_limits`');
  }
}
