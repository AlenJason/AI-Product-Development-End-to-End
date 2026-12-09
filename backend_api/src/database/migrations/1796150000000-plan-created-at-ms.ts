import { TableColumn, type MigrationInterface, type QueryRunner } from 'typeorm';

// plan_records.created_at kiểu datetime(3) (cùng entity với MySQL, nơi datetime mặc định mất phần mili-giây).
// SQLite không đổi kiểu cột tại chỗ được: changeColumn của TypeORM tự dựng lại bảng và giữ khoá ngoại của
// plan_meal_items / plan_workout_items (SQL thô RENAME/DROP làm hỏng các khoá ngoại đó).
export class PlanCreatedAtMs1796150000000 implements MigrationInterface {
  name = 'PlanCreatedAtMs1796150000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.changeColumn(
      'plan_records',
      'created_at',
      new TableColumn({ name: 'created_at', type: 'datetime', precision: 3 }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.changeColumn(
      'plan_records',
      'created_at',
      new TableColumn({ name: 'created_at', type: 'datetime' }),
    );
  }
}
