import { Table, type MigrationInterface, type QueryRunner } from 'typeorm';

// Giới hạn đăng nhập sai / gửi mã quên mật khẩu (BRD 2.8.0).
export class AuthRateLimits1796400000000 implements MigrationInterface {
  name = 'AuthRateLimits1796400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'auth_rate_limits',
        columns: [
          { name: 'key', type: 'varchar', length: '64', isPrimary: true },
          { name: 'window_start_ms', type: 'bigint' },
          { name: 'count', type: 'integer' },
        ],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('auth_rate_limits');
  }
}
