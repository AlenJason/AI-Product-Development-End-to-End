// Chạy migration còn thiếu lên database cấu hình trong env (DB_TYPE=mysql → TiDB/MySQL, còn lại SQLite).
// Thay cho scripts/sync-tidb-schema.mjs (synchronize có thể xoá cột kèm dữ liệu). Chạy sau `npm run build`:
//   node --env-file=.env scripts/db-migrate.mjs     hoặc     npm run db:migrate
// Backend cũng tự chạy migration lúc khởi động trừ khi DATABASE_RUN_MIGRATIONS=false.
import { DataSource } from 'typeorm';
import { resolveDataSourceOptions } from '../dist/database/data-source-options.js';

const config = { get: (key) => process.env[key] };
const ds = new DataSource({ ...resolveDataSourceOptions(config), migrationsRun: false });
await ds.initialize();
const ran = await ds.runMigrations();
console.log(ran.length ? `Đã chạy ${ran.length} migration: ${ran.map((m) => m.name).join(', ')}` : 'Database đã ở phiên bản mới nhất.');
await ds.destroy();
