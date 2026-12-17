// scripts/migrate-signature-masters.js
// 署名マスター画像テーブル追加 + 既存署名データからマスター初期投入

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '..', 'database', 'attendance.db');
const db = new sqlite3.Database(dbPath);

const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
});
const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, (err) => err ? reject(err) : resolve());
});

async function migrate() {
  console.log('🔧 署名マスター画像マイグレーション開始...');

  // テーブル作成
  await dbRun(`CREATE TABLE IF NOT EXISTS signature_masters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    image_data TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);
  console.log('  ✅ signature_masters テーブル作成完了');

  // 既存署名データからマスター初期投入（ユーザーごと最新5件）
  const users = await dbAll(
    'SELECT DISTINCT user_id FROM signatures'
  );

  for (const { user_id } of users) {
    const existing = await dbAll(
      'SELECT COUNT(*) as cnt FROM signature_masters WHERE user_id = ?', [user_id]
    );
    if (existing[0].cnt >= 5) {
      console.log(`  ⏭ user_id=${user_id}: 既にマスター5件あり、スキップ`);
      continue;
    }

    const need = 5 - existing[0].cnt;
    const sigs = await dbAll(
      'SELECT signature_data, confirmed_at FROM signatures WHERE user_id = ? ORDER BY date DESC LIMIT ?',
      [user_id, need]
    );

    for (const sig of sigs) {
      await dbRun(
        'INSERT INTO signature_masters (user_id, image_data, created_at) VALUES (?, ?, ?)',
        [user_id, sig.signature_data, sig.confirmed_at]
      );
    }
    console.log(`  ✅ user_id=${user_id}: ${sigs.length}件のマスター画像を投入`);
  }

  console.log('✅ マイグレーション完了');
}

migrate()
  .catch(err => console.error('❌ マイグレーションエラー:', err))
  .finally(() => db.close());
