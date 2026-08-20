import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { db, getDbPath, withTransaction } from './index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function runMigrations() {
  const migrationsDir = path.join(__dirname, 'migrations')
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  const applied = new Set(
    (db.prepare('SELECT id FROM _migrations').all() as Array<{ id: string }>).map(
      (r) => r.id,
    ),
  )

  for (const file of files) {
    if (applied.has(file)) continue
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8')
    withTransaction(() => {
      db.exec(sql)
      db.prepare('INSERT INTO _migrations (id) VALUES (?)').run(file)
    })
    console.log(`Applied migration: ${file}`)
  }
}

runMigrations()
console.log(`SQLite ready: ${getDbPath()}`)
