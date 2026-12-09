import { DataSource } from 'typeorm';
import { createTempDatabase, mysqlTarget } from '../../test/mysql-test-db.js';
import { mysqlDataSourceOptions } from './data-source-options.js';

// Chạy khi có TEST_MYSQL_URL (CI job mysql, hoặc local: TEST_MYSQL_URL=mysql://root@127.0.0.1:3306).
describe.skipIf(!process.env.TEST_MYSQL_URL)('Migration MySQL (production TiDB)', () => {
  let db: Awaited<ReturnType<typeof createTempDatabase>>;
  let ds: DataSource;

  beforeEach(async () => {
    db = await createTempDatabase('smartfit_mig');
    ds = new DataSource({ ...mysqlDataSourceOptions({ ...mysqlTarget(), database: db.name }), migrationsRun: false });
    await ds.initialize();
  });
  afterEach(async () => {
    await ds.destroy();
    await db.drop();
  });

  const pendingSchemaChanges = async () => (await ds.driver.createSchemaBuilder().log()).upQueries.map((q) => q.query);

  it('DB trống: chạy hết migration thì schema khớp đúng entities', async () => {
    await ds.runMigrations();
    expect(await pendingSchemaChanges()).toEqual([]);
  });

  it('DB cũ do synchronize tạo (có dữ liệu, chưa có bảng migrations): không lỗi, giữ nguyên dữ liệu', async () => {
    await ds.runMigrations();
    // Mô phỏng TiDB hiện tại: đúng schema baseline, có user thật, chưa từng chạy migration.
    // Bỏ mọi thứ thêm sau main@416f061 (mỗi migration mới thêm một dòng ở đây).
    await ds.query('DROP TABLE `auth_rate_limits`');
    await ds.query('DROP TABLE `password_reset_codes`');
    await ds.query('ALTER TABLE `users` DROP COLUMN `password_reset_requested_at`');
    await ds.query('ALTER TABLE `users` DROP COLUMN `token_version`');
    await ds.query('ALTER TABLE `plan_records` MODIFY `created_at` datetime NOT NULL');
    await ds.query('DROP TABLE `migrations`');
    await ds.query("INSERT INTO `users` (`id`, `email`, `name`) VALUES ('11111111-1111-4111-8111-111111111111', 'that@vku.edu.vn', 'Người dùng thật')");

    await ds.runMigrations();

    expect(await ds.query('SELECT `email` FROM `users`')).toEqual([{ email: 'that@vku.edu.vn' }]);
    expect(await pendingSchemaChanges()).toEqual([]);
  });

  it('undo được toàn bộ', async () => {
    const ran = await ds.runMigrations();
    for (let i = 0; i < ran.length; i++) await ds.undoLastMigration();
    const tables = (await ds.query('SHOW TABLES')) as Record<string, string>[];
    expect(tables.map((row) => Object.values(row)[0])).toEqual(['migrations']);
  });
});
