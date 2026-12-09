import type { DataSource } from 'typeorm';
import { createMemoryDataSource } from '../../test/memory-data-source.js';

describe('database migrations', () => {
  let dataSource: DataSource;

  beforeEach(async () => {
    dataSource = await createMemoryDataSource();
  });

  afterEach(async () => {
    if (dataSource.isInitialized) await dataSource.destroy();
  });

  // Sửa entity mà quên viết migration → test này in ra đúng câu SQL còn thiếu.
  it('creates exactly the schema the entities describe', async () => {
    const { upQueries } = await dataSource.driver.createSchemaBuilder().log();
    expect(upQueries.map((query) => query.query)).toEqual([]);
  });

  it('dựng lại plan_records (created_at mili-giây) không làm mất món ăn/bài tập của plan cũ', async () => {
    await dataSource.undoLastMigration();
    await dataSource.undoLastMigration();
    await dataSource.undoLastMigration();
    await dataSource.query("INSERT INTO users (id, email, name, created_at) VALUES ('u1', 'a@b.vn', 'A', '2026-12-01 00:00:00')");
    await dataSource.query(
      "INSERT INTO plan_records (id, target_calories, plan_json, created_at, user_id) VALUES ('p1', 1800, '{}', '2026-12-01T00:00:00.123Z', 'u1')",
    );
    await dataSource.query(
      "INSERT INTO plan_meal_items (id, plan_id, day_number, meal_type, meal_name, calories, created_at) VALUES ('m1', 'p1', 1, 'breakfast', 'Phở', 400, '2026-12-01 00:00:00')",
    );
    await dataSource.query(
      "INSERT INTO plan_workout_items (id, plan_id, day_number, exercise_name, created_at) VALUES ('w1', 'p1', 1, 'Plank', '2026-12-01 00:00:00')",
    );
    await dataSource.runMigrations();
    expect(await dataSource.query('SELECT id FROM plan_meal_items')).toEqual([{ id: 'm1' }]);
    expect(await dataSource.query('SELECT id FROM plan_workout_items')).toEqual([{ id: 'w1' }]);
    expect(await dataSource.query('SELECT created_at FROM plan_records')).toEqual([{ created_at: '2026-12-01T00:00:00.123Z' }]);
  });

  it('enforces foreign keys, so deleting a user deletes their plans', async () => {
    expect(await dataSource.query('PRAGMA foreign_keys')).toEqual([
      { foreign_keys: 1 },
    ]);
  });

  it('reverts cleanly', async () => {
    await dataSource.undoLastMigration();
    expect(await dataSource.query("SELECT name FROM sqlite_master WHERE name = 'auth_rate_limits'")).toEqual([]);
    await dataSource.undoLastMigration();
    const columns = (await dataSource.query("PRAGMA table_info('users')")) as { name: string }[];
    expect(columns.map((c) => c.name)).not.toContain('token_version');
    await dataSource.undoLastMigration();
    await dataSource.undoLastMigration();
    const userColumns = (await dataSource.query("PRAGMA table_info('users')")) as { name: string }[];
    expect(userColumns.map((c) => c.name)).not.toContain('password_reset_requested_at');
    await dataSource.undoLastMigration();
    expect(
      await dataSource.query("SELECT name FROM sqlite_master WHERE name = 'password_reset_codes'"),
    ).toEqual([]);
    await dataSource.undoLastMigration();
    await dataSource.undoLastMigration();
    await dataSource.undoLastMigration();
    await dataSource.undoLastMigration();
    expect(
      await dataSource.query(
        "SELECT name FROM sqlite_master WHERE name = 'feedback_receipts'",
      ),
    ).toEqual([]);
    await dataSource.undoLastMigration();
    const tables = await dataSource.query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users', 'plan_records')",
    );
    expect(tables).toEqual([]);
  });
});
