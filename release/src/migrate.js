import pg from 'pg';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, '..', 'sql', 'migrations');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required. Add it to .env before running migrations.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = (await fs.readdir(migrationsDir))
      .filter(name => name.endsWith('.sql'))
      .sort();

    const applied = new Set((await client.query('SELECT filename FROM schema_migrations')).rows.map(row => row.filename));
    let count = 0;

    for (const filename of files) {
      if (applied.has(filename)) continue;
      const sql = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
      console.log(`Applying ${filename}...`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(filename) VALUES($1)', [filename]);
        await client.query('COMMIT');
        count += 1;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }

    console.log(count ? `Applied ${count} migration(s).` : 'Database is already up to date.');
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(error => {
  console.error('Migration failed:', error.message);
  process.exit(1);
});
