// routes/sign.js
// サービス提供記録本人確認・電子署名ルート

const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { getCurrentDate, getCurrentTime } = require('../utils/date-time');

module.exports = (dbGet, dbAll, dbRun) => {

  // 署名用ログイン（userロールのみ）
  router.post('/login', async (req, res) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ success: false, error: 'ユーザー名とパスワードを入力してください' });
      }

      const user = await dbGet(
        'SELECT * FROM users WHERE username = ? AND is_active = 1 AND role = ?',
        [username, 'user']
      );

      if (!user) {
        return res.status(401).json({ success: false, error: 'ユーザー名またはパスワードが正しくありません' });
      }

      const isValid = await bcrypt.compare(password, user.password);
      if (!isValid) {
        return res.status(401).json({ success: false, error: 'ユーザー名またはパスワードが正しくありません' });
      }

      req.session.signUser = {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        service_type: user.service_type
      };

      console.log(`[署名ログイン] ${user.name} - ${getCurrentDate()} ${getCurrentTime()}`);

      res.json({
        success: true,
        user: { id: user.id, name: user.name }
      });
    } catch (error) {
      console.error('署名ログインエラー:', error);
      res.status(500).json({ success: false, error: 'ログイン処理でエラーが発生しました' });
    }
  });

  // 署名用ログアウト
  router.post('/logout', (req, res) => {
    try {
      const userName = req.session.signUser ? req.session.signUser.name : '不明';
      delete req.session.signUser;
      console.log(`[署名ログアウト] ${userName} - ${getCurrentDate()} ${getCurrentTime()}`);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: 'ログアウトに失敗しました' });
    }
  });

  // 署名認証チェック
  router.get('/check-auth', (req, res) => {
    if (req.session && req.session.signUser) {
      res.json({ success: true, authenticated: true, user: req.session.signUser });
    } else {
      res.json({ success: true, authenticated: false });
    }
  });

  // 当日の日報提出者リスト（ログイン画面のプルダウン用、認証不要）
  router.get('/today-reporters', async (req, res) => {
    try {
      const { getCurrentDate } = require('../utils/date-time');
      const today = getCurrentDate();
      const reporters = await dbAll(
        `SELECT u.username, u.name FROM daily_reports dr
         JOIN users u ON dr.user_id = u.id
         WHERE dr.date = ? AND u.role = 'user' AND u.is_active = 1
         ORDER BY u.name`,
        [today]
      );
      res.json({ success: true, reporters });
    } catch (error) {
      console.error('日報提出者リスト取得エラー:', error);
      res.status(500).json({ success: false, error: '取得に失敗しました' });
    }
  });

  // 署名用認証ミドルウェア
  const requireSignAuth = (req, res, next) => {
    if (!req.session.signUser) {
      return res.status(401).json({ success: false, error: '署名認証が必要です' });
    }
    next();
  };

  // 当日の確認データ取得
  router.get('/today', requireSignAuth, async (req, res) => {
    try {
      const userId = req.session.signUser.id;
      const today = getCurrentDate();

      const data = await getConfirmationData(userId, today, dbGet, dbAll);
      res.json({ success: true, ...data });
    } catch (error) {
      console.error('確認データ取得エラー:', error);
      res.status(500).json({ success: false, error: 'データの取得に失敗しました' });
    }
  });

  // 指定日の確認データ取得
  router.get('/data/:date', requireSignAuth, async (req, res) => {
    try {
      const userId = req.session.signUser.id;
      const { date } = req.params;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ success: false, error: '日付形式が不正です' });
      }

      const data = await getConfirmationData(userId, date, dbGet, dbAll);
      res.json({ success: true, ...data });
    } catch (error) {
      console.error('確認データ取得エラー:', error);
      res.status(500).json({ success: false, error: 'データの取得に失敗しました' });
    }
  });

  // 当月の署名状況取得
  router.get('/monthly-status', requireSignAuth, async (req, res) => {
    try {
      const userId = req.session.signUser.id;
      const today = getCurrentDate();
      const yearMonth = today.substring(0, 7);
      const startDate = `${yearMonth}-01`;
      const endDate = `${yearMonth}-31`;

      const signatures = await dbAll(
        'SELECT date FROM signatures WHERE user_id = ? AND date BETWEEN ? AND ?',
        [userId, startDate, endDate]
      );

      const attendance = await dbAll(
        'SELECT date FROM attendance WHERE user_id = ? AND date BETWEEN ? AND ? AND clock_out IS NOT NULL',
        [userId, startDate, endDate]
      );

      res.json({
        success: true,
        signedDates: signatures.map(s => s.date),
        attendanceDates: attendance.map(a => a.date)
      });
    } catch (error) {
      console.error('月次署名状況取得エラー:', error);
      res.status(500).json({ success: false, error: '署名状況の取得に失敗しました' });
    }
  });

  // 署名保存
  router.post('/save', requireSignAuth, async (req, res) => {
    try {
      const userId = req.session.signUser.id;
      const { date, signatureData } = req.body;

      if (!date || !signatureData) {
        return res.status(400).json({ success: false, error: '署名データが不正です' });
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ success: false, error: '日付形式が不正です' });
      }

      // 当月分のみ許可
      const today = getCurrentDate();
      if (date.substring(0, 7) !== today.substring(0, 7)) {
        return res.status(400).json({ success: false, error: '署名は当月分のみ可能です' });
      }

      // 既に署名済みかチェック
      const existing = await dbGet(
        'SELECT id FROM signatures WHERE user_id = ? AND date = ?',
        [userId, date]
      );

      if (existing) {
        return res.status(409).json({ success: false, error: 'この日は既に署名済みです' });
      }

      const now = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Tokyo' }).replace(' ', 'T').slice(0, 19).replace('T', ' ');
      await dbRun(
        'INSERT INTO signatures (user_id, date, signature_data, confirmed_at) VALUES (?, ?, ?, ?)',
        [userId, date, signatureData, now]
      );

      console.log(`[署名完了] ${req.session.signUser.name} - ${date}`);

      // マスター画像が10件未満なら自動蓄積
      const masterCount = await dbGet(
        'SELECT COUNT(*) as cnt FROM signature_masters WHERE user_id = ?', [userId]
      );
      if (masterCount.cnt < 10) {
        await dbRun(
          'INSERT INTO signature_masters (user_id, image_data) VALUES (?, ?)',
          [userId, signatureData]
        );
      }

      res.json({ success: true });
    } catch (error) {
      console.error('署名保存エラー:', error);
      res.status(500).json({ success: false, error: '署名の保存に失敗しました' });
    }
  });

  // 署名削除（再署名用）
  router.delete('/delete', requireSignAuth, async (req, res) => {
    try {
      const userId = req.session.signUser.id;
      const { date } = req.body;
      if (!date) {
        return res.status(400).json({ success: false, error: '日付が必要です' });
      }
      await dbRun('DELETE FROM signatures WHERE user_id = ? AND date = ?', [userId, date]);
      console.log(`[署名削除（再署名）] ${req.session.signUser.name} - ${date}`);
      res.json({ success: true });
    } catch (error) {
      console.error('署名削除エラー:', error);
      res.status(500).json({ success: false, error: '署名の削除に失敗しました' });
    }
  });

  // マスター署名のランダム取得（5件溜まっているユーザーのみ）
  router.get('/master-random', requireSignAuth, async (req, res) => {
    try {
      const userId = req.session.signUser.id;
      const countRow = await dbGet(
        'SELECT COUNT(*) as cnt FROM signature_masters WHERE user_id = ?', [userId]
      );
      if (countRow.cnt < 5) {
        return res.json({ success: false, error: 'マスター画像が不足しています', count: countRow.cnt });
      }
      const master = await dbGet(
        'SELECT image_data FROM signature_masters WHERE user_id = ? ORDER BY RANDOM() LIMIT 1', [userId]
      );
      res.json({ success: true, imageData: master.image_data });
    } catch (error) {
      console.error('マスター署名取得エラー:', error);
      res.status(500).json({ success: false, error: 'マスター署名の取得に失敗しました' });
    }
  });

  // マスター署名の件数確認
  router.get('/master-count', requireSignAuth, async (req, res) => {
    try {
      const userId = req.session.signUser.id;
      const row = await dbGet(
        'SELECT COUNT(*) as cnt FROM signature_masters WHERE user_id = ?', [userId]
      );
      res.json({ success: true, count: row.cnt });
    } catch (error) {
      res.status(500).json({ success: false, error: '件数取得に失敗しました' });
    }
  });

  // 署名データ取得（staff/admin用 - 通常セッション認証を使用）
  router.get('/signature/:userId/:date', async (req, res) => {
    try {
      if (!req.session.user || !['staff', 'admin'].includes(req.session.user.role)) {
        return res.status(403).json({ success: false, error: '権限がありません' });
      }

      const { userId, date } = req.params;
      const signature = await dbGet(
        'SELECT signature_data, confirmed_at FROM signatures WHERE user_id = ? AND date = ?',
        [userId, date]
      );

      if (!signature) {
        return res.status(404).json({ success: false, error: '署名が見つかりません' });
      }

      // 確認画面と同じデータも返す
      const confirmData = await getConfirmationData(parseInt(userId), date, dbGet, dbAll);

      res.json({ success: true, signature, confirmData });
    } catch (error) {
      console.error('署名データ取得エラー:', error);
      res.status(500).json({ success: false, error: '署名データの取得に失敗しました' });
    }
  });

  // 署名有無の一括チェック（staff/admin用）
  router.get('/status/:userId/:yearMonth', async (req, res) => {
    try {
      if (!req.session.user || !['staff', 'admin'].includes(req.session.user.role)) {
        return res.status(403).json({ success: false, error: '権限がありません' });
      }

      const { userId, yearMonth } = req.params;
      const startDate = `${yearMonth}-01`;
      const endDate = `${yearMonth}-31`;

      const signatures = await dbAll(
        'SELECT date, confirmed_at FROM signatures WHERE user_id = ? AND date BETWEEN ? AND ?',
        [userId, startDate, endDate]
      );

      const signedMap = {};
      signatures.forEach(s => { signedMap[s.date] = s.confirmed_at; });

      res.json({ success: true, signatures: signedMap });
    } catch (error) {
      console.error('署名状況取得エラー:', error);
      res.status(500).json({ success: false, error: '署名状況の取得に失敗しました' });
    }
  });

  return router;
};

// 確認画面用データ取得
async function getConfirmationData(userId, date, dbGet, dbAll) {
  const user = await dbGet('SELECT name, service_type FROM users WHERE id = ?', [userId]);

  const attendance = await dbGet(
    'SELECT clock_in, clock_out, break_start, break_end, nakanuke_minutes FROM attendance WHERE user_id = ? AND date = ?',
    [userId, date]
  );

  // 休憩時間算出（break_records or break_start/break_end）
  let breakMinutes = 0;
  if (attendance) {
    const breakRecords = await dbAll(
      'SELECT duration FROM break_records WHERE user_id = ? AND date = ? AND duration IS NOT NULL',
      [userId, date]
    );
    if (breakRecords.length > 0) {
      breakMinutes = breakRecords.reduce((sum, r) => sum + r.duration, 0);
    } else if (attendance.break_start && attendance.break_end) {
      breakMinutes = timeToMinutes(attendance.break_end) - timeToMinutes(attendance.break_start);
    }
  }

  // 作業時間算出
  let workHours = 0;
  if (attendance && attendance.clock_in && attendance.clock_out) {
    const totalMinutes = timeToMinutes(attendance.clock_out) - timeToMinutes(attendance.clock_in);
    const nakanukeMinutes = attendance.nakanuke_minutes || 0;
    workHours = Math.max(0, totalMinutes - breakMinutes - nakanukeMinutes) / 60;
  }

  // 日報の作業内容
  const report = await dbGet(
    'SELECT work_content FROM daily_reports WHERE user_id = ? AND date = ?',
    [userId, date]
  );

  // 支援内容（全スタッフの日報から検索）
  let supportContent = '';
  const staffReports = await dbAll(
    'SELECT staff_id, work_report FROM staff_daily_reports WHERE date = ?',
    [date]
  );
  for (const r of staffReports) {
    if (!r.work_report) continue;
    try {
      const parsed = JSON.parse(r.work_report);
      const entries = (parsed && parsed.entries && Array.isArray(parsed.entries))
        ? parsed.entries : (Array.isArray(parsed) ? parsed : []);
      const found = entries.find(e => e.user_id === userId);
      if (found && found.support_content) {
        supportContent = found.support_content;
        break;
      }
    } catch { /* 旧形式は無視 */ }
  }

  // 署名済みかチェック（画像も取得）
  const signature = await dbGet(
    'SELECT signature_data, confirmed_at FROM signatures WHERE user_id = ? AND date = ?',
    [userId, date]
  );

  return {
    date,
    userName: user ? user.name : '',
    serviceType: user ? user.service_type : '',
    attendance: attendance ? {
      clockIn: attendance.clock_in,
      clockOut: attendance.clock_out,
      breakMinutes,
      workHours: Math.round(workHours * 100) / 100
    } : null,
    workContent: report ? report.work_content : '',
    supportContent,
    isSigned: !!signature,
    signatureData: signature ? signature.signature_data : null,
    signedAt: signature ? signature.confirmed_at : null
  };
}

function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}
