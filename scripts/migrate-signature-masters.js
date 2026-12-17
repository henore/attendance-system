// scripts/migrate-signature-masters.js
// 署名マスター画像テーブル追加マイグレーション

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '..', 'database', 'attendance.db');
const db = new sqlite3.Database(dbPath);

console.log('🔧 署名マスター画像テーブル追加マイグレーション開始...');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS signature_masters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    image_data TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`, (err) => {
    if (err) {
      console.error('  ❌ テーブル作成エラー:', err.message);
    } else {
      console.log('  ✅ signature_masters テーブル作成完了');
    }
  });
});

db.close((err) => {
  if (err) {
    console.error('データベースクローズエラー:', err);
  } else {
    console.log('✅ マイグレーション完了');
  }
});
