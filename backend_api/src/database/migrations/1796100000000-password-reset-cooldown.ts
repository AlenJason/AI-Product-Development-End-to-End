import { TableColumn, type MigrationInterface, type QueryRunner } from 'typeorm';

export class PasswordResetCooldown1796100000000 implements MigrationInterface {
  name = 'PasswordResetCooldown1796100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'users',
      new TableColumn({ name: 'password_reset_requested_at', type: 'datetime', isNullable: true }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('users', 'password_reset_requested_at');
  }
}
