import type { MigrationInterface, QueryRunner } from 'typeorm';

// MySQL `datetime` mặc định bỏ phần mili-giây → hai plan tạo trong cùng một giây bị sắp xếp ngẫu nhiên trong lịch sử.
// Đổi kiểu tại chỗ: InnoDB tự cập nhật index (user_id, created_at). Không DROP INDEX như SQL TypeORM sinh — index đó
// đang phục vụ khoá ngoại plan_records.user_id nên MySQL từ chối xoá.
export class MysqlPlanCreatedAtMs1796200000002 implements MigrationInterface {
  name = 'MysqlPlanCreatedAtMs1796200000002';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `plan_records` MODIFY `created_at` datetime(3) NOT NULL');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `plan_records` MODIFY `created_at` datetime NOT NULL');
  }
}
