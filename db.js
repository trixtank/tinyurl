const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const databasePath = process.env.DATABASE_PATH || "./data/links.db";
const resolvedDatabasePath = path.resolve(__dirname, databasePath);
const databaseDirectory = path.dirname(resolvedDatabasePath);

fs.mkdirSync(databaseDirectory, { recursive: true });

const db = new sqlite3.Database(resolvedDatabasePath);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) {
        reject(error);
        return;
      }

      resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(rows);
    });
  });
}

async function initDb() {
  await run(`
    CREATE TABLE IF NOT EXISTS links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      short_code TEXT UNIQUE NOT NULL,
      short_url TEXT NOT NULL,
      original_url TEXT NOT NULL,
      title TEXT,
      created_by TEXT,
      vendor_name TEXT,
      clicks INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_clicked_at DATETIME
    )
  `);

  await run("CREATE INDEX IF NOT EXISTS idx_links_short_code ON links(short_code)");
  await run("CREATE INDEX IF NOT EXISTS idx_links_created_at ON links(created_at)");
}

function mapLink(row) {
  if (!row) {
    return null;
  }

  return {
    shortCode: row.short_code,
    shortUrl: row.short_url,
    originalUrl: row.original_url,
    title: row.title,
    createdBy: row.created_by,
    vendorName: row.vendor_name,
    clicks: row.clicks,
    createdAt: row.created_at,
    lastClickedAt: row.last_clicked_at
  };
}

async function createLink(link) {
  await run(
    `
      INSERT INTO links (
        short_code,
        short_url,
        original_url,
        title,
        created_by,
        vendor_name
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `,
    [
      link.shortCode,
      link.shortUrl,
      link.originalUrl,
      link.title || null,
      link.createdBy || null,
      link.vendorName || null
    ]
  );

  return getLinkByCode(link.shortCode);
}

async function getLinkByCode(shortCode) {
  const row = await get("SELECT * FROM links WHERE short_code = ?", [shortCode]);
  return mapLink(row);
}

async function listLinks() {
  const rows = await all("SELECT * FROM links ORDER BY datetime(created_at) DESC, id DESC");
  return rows.map(mapLink);
}

async function incrementClick(shortCode) {
  return run(
    `
      UPDATE links
      SET clicks = clicks + 1,
          last_clicked_at = CURRENT_TIMESTAMP
      WHERE short_code = ?
    `,
    [shortCode]
  );
}

module.exports = {
  initDb,
  createLink,
  getLinkByCode,
  listLinks,
  incrementClick
};
