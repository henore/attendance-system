// scripts/reset-signature-masters.js
// 指定ユーザーの署名マスター画像を全削除（次の5回の署名で再蓄積される）
// 使い方: node scripts/reset-signature-masters.js <username>
// 全ユーザー: node scripts/reset-signature-masters.js --all

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '..', 'database', 'attendance.db');
const db = new sqlite3.Database(dbPath);

const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
});
const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
});
const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function(err) { err ? reject(err) : resolve(this); });
});

async function main() {
  const arg = process.argv[2];

  if (!arg) {
    console.log('使い方: node scripts/reset-signature-masters.js <username>');
    console.log('        node scripts/reset-signature-masters.js --all');
    process.exit(1);
  }

  if (arg === '--all') {
    const users = await dbAll(
      'SELECT u.id, u.username, u.name, COUNT(sm.id) as cnt FROM users u JOIN signature_masters sm ON u.id = sm.user_id GROUP BY u.id'
    );
    if (users.length === 0) {
      console.log('マスター画像を持つユーザーがいません');
      return;
    }
    for (const u of users) {
      const result = await dbRun('DELETE FROM signature_masters WHERE user_id = ?', [u.id]);
      console.log(`✅ ${u.name}（${u.username}）: ${u.cnt}件のマスター画像を削除`);
    }
    console.log('✅ 全ユーザーのマスター画像をリセットしました');
  } else {
    const user = await dbGet('SELECT id, name FROM users WHERE username = ?', [arg]);
    if (!user) {
      console.error(`❌ ユーザー "${arg}" が見つかりません`);
      process.exit(1);
    }
    const count = await dbGet('SELECT COUNT(*) as cnt FROM signature_masters WHERE user_id = ?', [user.id]);
    if (count.cnt === 0) {
      console.log(`${user.name} のマスター画像は0件です`);
      return;
    }
    await dbRun('DELETE FROM signature_masters WHERE user_id = ?', [user.id]);
    console.log(`✅ ${user.name}（${arg}）: ${count.cnt}件のマスター画像を削除しました`);
    console.log('次の5回の署名で新しいマスター画像が蓄積されます');
  }
}

main()
  .catch(err => console.error('❌ エラー:', err))
  .finally(() => db.close());
