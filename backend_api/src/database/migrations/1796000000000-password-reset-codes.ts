import { Table, type MigrationInterface, type QueryRunner } from 'typeorm';

export class PasswordResetCodes1796000000000 implements MigrationInterface {
  name = 'PasswordResetCodes1796000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'password_reset_codes',
        columns: [
          { name: 'id', type: 'varchar', isPrimary: true },
          { name: 'user_id', type: 'varchar', length: '36' },
          { name: 'code_hash', type: 'varchar', length: '64' },
          { name: 'expires_at', type: 'datetime' },
          { name: 'attempts', type: 'integer', default: 0 },
          { name: 'consumed_at', type: 'datetime', isNullable: true },
          { name: 'created_at', type: 'datetime' },
        ],
        foreignKeys: [
          { columnNames: ['user_id'], referencedTableName: 'users', referencedColumnNames: ['id'], onDelete: 'CASCADE' },
        ],
        indices: [{ columnNames: ['user_id', 'created_at'] }],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('password_reset_codes');
  }
}
