import { randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';

// Database MySQL tạm cho test: tên ngẫu nhiên, tạo khi cần, xoá khi xong. Không bao giờ đụng DB có sẵn.
// TEST_MYSQL_URL dạng mysql://user:pass@host:port (không kèm tên database).
export interface MysqlTarget {
  host: string;
  port: number;
  username: string;
  password: string;
}

export function mysqlTarget(url = process.env.TEST_MYSQL_URL ?? ''): MysqlTarget {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port) || 3306,
    username: decodeURIComponent(parsed.username) || 'root',
    password: decodeURIComponent(parsed.password),
  };
}

export async function createTempDatabase(prefix = 'smartfit_test'): Promise<{ name: string; drop: () => Promise<void> }> {
  const target = mysqlTarget();
  const name = `${prefix}_${randomBytes(6).toString('hex')}`;
  const conn = await mysql.createConnection({ host: target.host, port: target.port, user: target.username, password: target.password });
  await conn.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4`);
  await conn.end();
  return {
    name,
    drop: async () => {
      const c = await mysql.createConnection({ host: target.host, port: target.port, user: target.username, password: target.password });
      await c.query(`DROP DATABASE IF EXISTS \`${name}\``);
      await c.end();
    },
  };
}
