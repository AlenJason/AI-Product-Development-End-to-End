import { TableColumn, type MigrationInterface, type QueryRunner } from 'typeorm';

// Thu hồi phiên khi đổi / đặt lại mật khẩu (BRD 2.8.0): JWT mang `ver`, khác users.token_version → 401.
export class TokenVersion1796300000000 implements MigrationInterface {
  name = 'TokenVersion1796300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn('users', new TableColumn({ name: 'token_version', type: 'integer', default: 0 }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('users', 'token_version');
  }
}
