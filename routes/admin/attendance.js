// routes/admin/attendance.js
// 管理者API - 出勤記録管理

const express = require('express');
const router = express.Router();
const { getCurrentDate } = require('../../utils/date-time');

// staff_daily_reportsに実データがあるか判定
function _hasStaffReportContent(record) {
  if (!record.staff_report_id) return false;
  if (record.sdr_communication && record.sdr_communication.trim()) return true;
  if (record.sdr_work_report) {
    try {
      const parsed = JSON.parse(record.sdr_work_report);
      const entries = (parsed && parsed.entries && Array.isArray(parsed.entries)) ? parsed.entries : [];
      return entries.some(e =>
        (e.work_content && e.work_content.trim()) ||
        (e.support_content && e.support_content.trim()) ||
        (e.user_condition && e.user_condition.trim()) ||
        (e.attendance_info && e.attendance_info.trim())
      );
    } catch { /* 旧形式 */ }
  }
  return false;
}

// スキル別の作業内容候補
const SKILL_TASK_MAP = {
    program: ['Progate HTML＆CSS基礎学習',
              'Progate HTML＆CSS基礎学習続き',
              'Progate Javascript基礎（if、for、オブジェクトなど）学習',
              'Progate Javascript応用学習（DOM操作、await、asyncなど）',
              'Progate React基礎学習',
              'Progate React編 props、state、コンポーネント分割',
              'Progate 復習',
              'Udemy React動画学習',
              'Udemy React応用',
              'ドットインストール プログラム学習（HTML、CSS）',
              'ドットインストール Javascriptの学習',
              'Progate HTML＆CSS基礎学習',
              'Progate HTML＆CSS基礎学習続き',
              'Progate Javascript基礎（if、for、オブジェクトなど）学習',
              'Progate Javascript応用学習（DOM操作、await、asyncなど）',
              'Progate React基礎学習',
              'Progate React編 props、state、コンポーネント分割',
              'Progate 復習',
              'Udemy React動画学習',
              'Udemy React応用',
              'ドットインストール プログラム学習 HTML＆CSS',
              'ドットインストール javascript',
              'Next.js 基礎の理解 ',
              'Node.js API連携、SQL構文の学習',
              'Node.js学習 nginxとの連携、CRUD',
              'バックエンドの学習 AWSデプロイ、git操作の基礎',
              'バックエンド SQL、API作成のやり方',
              'Next.js ルーティング、page.tsx概念、layout.tsxの学習',
              'Next.js server&client、Linkページ遷移、コンポーネント、use clent 学習',
              'Next.js 学習 fetch、APIルート、エラー処理、ダッシュボードUI、フォームバリデーション',
              'Next.js データ管理、デプロイ、DB連携、認証、パフォーマンス制御の学習'
            ],
    excel:   ['エクセル動画学習1話～6話まで',
              'Excel動画学習7話～13話まで',
              'エクセル動画学習14話～19話まで',
              'Excel動画学習20話～26話まで',
              'エクセル動画学習1話～6話まで',
              'Excel動画学習7話～13話まで',
              'エクセル動画学習14話～19話まで',
              'Excel動画学習20話～26話まで',
              'Excel動画学習1から13話見直し',
              'エクセル動画学習14話～24話見直し',
              'Excel動画学習　復習',
              'Excel MOS アソシエイト学習 SUM,AVERAGE関数など',
              'Excel MOS グラフ作成のやり方',
              'エクセル MOS 学習 条件付き書式 スパークラインなど',
              'エクセル MOS アソシエイト テーブル作成の学習',
              'Excel 学習 色々な関数の使い方',
              'Excel MOS アソシエイト学習 SUM,AVERAGE関数など',
              'Excel MOS グラフ作成のやり方',
              'エクセル MOS 学習 条件付き書式 スパークラインなど',
              'エクセル MOS アソシエイト テーブル作成の学習',
              'Excel 学習 色々な関数の使い方',
              'エクセルMOSエキスパート マクロの学習',
              'Excel学習 MOSエキスパート VLOOKUPやCOUNT、COUNTIF関数の学習',
              'エクセルMOS学習 フラッシュフィル',
              'Excel MOS 模擬試験チャレンジ',
              'Excel MOS アソシエイト 模試',
              'Excel MOS 模試'

               ],
    typing:  ['ピースエントリー', 'タイピング練習毎日５問','プレイグラムタイピング','マナビジョン','PC基本操作学習','PC基本操作復習'],
    design:  ['canva学習 スマホ用ショート動画作成',
              'canva学習 テキスト挿入など',
              'canva練習 サイズ変更、テキストのエフェクトなど',
              'canva学習 スマホ用ショート動画作成',
              'canva学習 テキスト挿入など',
              'canva練習 サイズ変更、テキストのエフェクトなど',
              'illustrator 画像作成',
              'illustrator アイコン、ロゴ制作のやり方',
              'Photoshop 学習 画像編集',
              'Photoshop サムネ、WEBバナーの作り方',
              'premium 動画編集、動画作成のやり方',
              'premium学習 テロップ、音声調整、BGM追加',
              'aftereffectの学習 アニメーション',
              'aftereffectのモーショングラフィックス、premium連携学習',
              'blender、オブジェクト選択、移動・回転・ズームのやり方',
              'blender学習、UV展開、FBX書き出し、Unity連携',
              'Unity C#、ゲーム構築',
              'Unity製ライブ配信アプリの研究、移動、UI設計など',
              'Clip stadio 学習 デッサン、線画、塗り、模写等',
              'Clip stadio 透過画像作成、依頼用データ作成',
              'live2d キャラクター作成 目の開閉、口の開閉、顔動きなど',
              'live2d 頭角度、紙揺れ、物理演算、軽量化、書き出し設定、VTube Studio連携学習',
              'Figma基礎学習 UI、スマホレスポンシブ',
              'Figma 画面構成、テキスト入力、移動拡大、レイヤー管理の学習',
              'HP案件用画像作成',
              'チラシ案件用画像作成',
              'HP案件用画像作成',
              'チラシ案件用画像作成'

            ]
};

// ユーザーのスキル設定から作業内容をランダム生成する
// - typingスキルがある場合は必ずタイピングから1つ取り出す
// - typing＋他スキルがある場合はタイピング1つ＋他から1つの計2つ
// - typingのみの場合はタイピングから1つ
// - typing無しで複数スキルの場合は従来通りランダム1〜2個
// - スキル未設定または該当なしの場合は 'PC作業' をデフォルト
function generateWorkContent(userSkills) {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    if (!userSkills || typeof userSkills !== 'string') return 'PC作業';

    const skillList = userSkills.split(',').map(s => s.trim()).filter(s => SKILL_TASK_MAP[s]);
    if (skillList.length === 0) return 'PC作業';

    const hasTyping = skillList.includes('typing');
    const otherSkills = skillList.filter(s => s !== 'typing');

    if (hasTyping) {
        // タイピングから必ず1つ取り出す
        const tasks = [pick(SKILL_TASK_MAP['typing'])];
        // 他スキルがあれば1つ追加
        if (otherSkills.length > 0) {
            const randomOther = pick(otherSkills);
            tasks.push(pick(SKILL_TASK_MAP[randomOther]));
        }
        return tasks.join('、');
    }

    // typing無し: 従来ロジック
    let pickedSkills;
    if (skillList.length === 1) {
        pickedSkills = skillList;
    } else {
        const numToPick = Math.random() < 0.5 ? 1 : 2;
        const shuffled = [...skillList].sort(() => Math.random() - 0.5);
        pickedSkills = shuffled.slice(0, Math.min(numToPick, skillList.length));
    }

    const tasks = pickedSkills.map(skill => pick(SKILL_TASK_MAP[skill]));
    return tasks.join('、');
}

// 日報自動生成用のランダムデータ生成
function generateRandomReportData(isHome, clockInValue, clockOutValue, userSkills) {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    // 作業内容: ユーザーのスキル登録に応じてランダム選択
    const workContent = generateWorkContent(userSkills);

    // 体温: 35.3〜36.4（0.1刻み）
    const temperature = +(35.3 + Math.floor(Math.random() * 12) * 0.1).toFixed(1);

    // 食欲: 良好 or なし
    const appetite = pick(['good', 'none']);

    // PC番号
    const pcNumber = isHome ? pick(['8', '9']) : pick(['8', '9']);

    // 就寝時間: 21:00〜23:45（15分刻み・HH:MM有効範囲内）
    // 24:00 以降は time入力のフォーマット仕様外となり日報フォームに反映されないため生成しない
    const bedMinutes = 21 * 60 + Math.floor(Math.random() * 12) * 15; // 21:00〜23:45
    const bedH = Math.floor(bedMinutes / 60);
    const bedM = bedMinutes % 60;
    const bedtime = `${String(bedH).padStart(2, '0')}:${String(bedM).padStart(2, '0')}`;

    // 起床時間: 05:30〜08:15（15分刻み）
    const wakeMinutes = 5 * 60 + 30 + Math.floor(Math.random() * 12) * 15; // 05:30〜08:15
    const wakeH = Math.floor(wakeMinutes / 60);
    const wakeM = wakeMinutes % 60;
    const wakeupTime = `${String(wakeH).padStart(2, '0')}:${String(wakeM).padStart(2, '0')}`;

    // 睡眠状態: 3パターン
    const sleepQuality = pick(['good', 'poor', 'bad']);

    // 振り返り・感想
    const reflections = [
        '今日も一日お疲れ様でした',
        '次回も頑張ります',
        '今日は上手くできませんでした',
        '今日は調子が良かったです',
        'うまくできてよかったです',
        '学習が少し進みました',
        '今日は疲れました',
        '集中できました',
        '難しかったです',
        '前回の復習をしました',
        '前回の続きをやりました',
        '次回も宜しくお願いします',
        'お疲れさまでした',
        '今日はいつもより頑張れました',
        '今日もありがとうございました',
        '無理せずやっていこうと思います',
        'この調子で進めていきたいです',
        '順調にできました',
        'このペースでやっていきたいです',
        '中々進まなかったですが次回頑張ります',
        'わからなかったところが今日わかって良かったです',
        '今日は上手く出来て嬉しかったです',
        '一歩前進できたと思います',
        'わかりやすかった',
        '理解できた',
        'スムーズに作業できました'

    ];
    const reflection = pick(reflections);

    return {
        workContent,
        workLocation: isHome ? 'home' : 'office',
        pcNumber,
        externalWorkLocation: isHome ? null : '施設外就労先名（佐藤美幸）',
        temperature,
        appetite,
        bedtime,
        wakeupTime,
        sleepQuality,
        reflection,
        contactTime1: isHome ? clockInValue : null,
        contactTime2: isHome ? clockOutValue : null
    };
}

// ヘルパー関数をエクスポート（audit.jsから参照）
module.exports = (dbGet, dbAll, dbRun, requireAuth, requireRole) => {
    // 今日の全体状況取得
    router.get('/status/today', requireAuth, requireRole(['admin']), async (req, res) => {
        try {
            const today = getCurrentDate();

            const users = await dbAll(`
                SELECT
                    u.*,
                    a.clock_in,
                    a.clock_out,
                    a.status,
                    dr.id as report_id,
                    sc.comment
                FROM users u
                LEFT JOIN attendance a ON u.id = a.user_id AND a.date = ?
                LEFT JOIN daily_reports dr ON u.id = dr.user_id AND dr.date = ?
                LEFT JOIN staff_comments sc ON u.id = sc.user_id AND sc.date = ?
                WHERE u.is_active = 1
                ORDER BY u.role, u.name
            `, [today, today, today]);

            res.json({
                success: true,
                users,
                date: today
            });

        } catch (error) {
            console.error('全体状況取得エラー:', error);
            res.status(500).json({
                success: false,
                error: '全体状況の取得に失敗しました'
            });
        }
    });

    router.get('/attendance/search', async (req, res) => {
  try {
    const { date, role, userId, serviceType } = req.query;

    if (!date) {
      return res.status(400).json({ success: false, error: '日付が指定されていません' });
    }

    let query = `
      SELECT
        a.id, a.user_id, a.date, a.clock_in, a.clock_out, a.status,
        a.break_start, a.break_end,
        a.nakanuke_start, a.nakanuke_minutes, a.nakanuke_reason,
        u.name as user_name, u.role as user_role, u.service_type, u.workweek as user_workweek,u.id as user_id,
        dr.id as report_id,
        sc.id as comment_id,
        br.start_time as br_start, br.end_time as br_end, br.duration as br_duration,
        sdr.id as staff_report_id,
        sdr.work_report as sdr_work_report,
        sdr.communication as sdr_communication
      FROM users u
      LEFT JOIN attendance a ON u.id = a.user_id AND a.date = ?
      LEFT JOIN daily_reports dr ON u.id = dr.user_id AND dr.date = ?
      LEFT JOIN staff_comments sc ON u.id = sc.user_id AND sc.date = ?
      LEFT JOIN break_records br ON u.id = br.user_id AND br.date = ?
      LEFT JOIN staff_daily_reports sdr ON u.id = sdr.staff_id AND sdr.date = ?
      WHERE u.is_active = 1
    `;

    const params = [date, date, date, date, date];

    if (role) {
      query += ' AND u.role = ?';
      params.push(role);
    }

    if (serviceType) {
      query += ' AND u.service_type = ?';
      params.push(serviceType);
    }

    if (userId) {
      query += ' AND u.id = ?';
      params.push(userId);
    }

    query += ' ORDER BY u.role, u.name';

    const records = await dbAll(query, params);

    // 休憩記録を統合
    const processedRecords = records.map(record => {
      const processed = {
        id: record.id,
        user_id: record.user_id,
        user_name: record.user_name,
        user_role: record.user_role,
        service_type: record.service_type,
        workweek: record.user_workweek,
        date: date,
        clock_in: record.clock_in,
        clock_out: record.clock_out,
        status: record.status || 'normal',
        report_id: record.report_id,
        comment_id: record.comment_id,
        staff_report_id: _hasStaffReportContent(record) ? record.staff_report_id : null,
        nakanuke_start: record.nakanuke_start,
        nakanuke_minutes: record.nakanuke_minutes || 0,
        nakanuke_reason: record.nakanuke_reason
      };

      // スタッフ・管理者の休憩情報
      if (record.user_role === 'staff' || record.user_role === 'admin') {
        processed.break_start = record.break_start;
        processed.break_end = record.break_end;
      }
      // 利用者の休憩情報
      else if (record.user_role === 'user') {
        if (record.br_start) {
          processed.breakRecord = {
            start_time: record.br_start,
            end_time: record.br_end,
            duration: record.br_duration
          };
        }
      }

      return processed;
    });

    // 承認待ちの申請を取得してレコードに付与
    const pendingLogs = await dbAll(
      `SELECT target_id, new_value FROM audit_log
       WHERE approval_status = 'pending'
         AND action_type IN ('staff_attendance_correction', 'staff_attendance_creation')`,
      []
    );

    const pendingByRecordId = new Set(pendingLogs.filter(l => l.target_id).map(l => l.target_id));
    const pendingByUserDate = new Set();
    pendingLogs.forEach(l => {
      try {
        const nv = JSON.parse(l.new_value);
        if (nv.user_id && nv.date) {
          pendingByUserDate.add(`${nv.user_id}_${nv.date}`);
        }
      } catch (e) { /* ignore */ }
    });

    // 署名状況取得
    const signedUsers = await dbAll(
      'SELECT user_id FROM signatures WHERE date = ?',
      [date]
    );
    const signedSet = new Set(signedUsers.map(s => s.user_id));

    processedRecords.forEach(r => {
      r.has_pending_correction = pendingByRecordId.has(r.id) || pendingByUserDate.has(`${r.user_id}_${r.date}`);
      r.has_signature = signedSet.has(r.user_id);
    });

    res.json({ success: true, records: processedRecords });
  } catch (error) {
    console.error('出勤記録検索エラー:', error);
    res.status(500).json({ success: false, error: '出勤記録の検索に失敗しました' });
  }
});
    // 出勤記録訂正（休憩時間編集対応）- 修正版
    router.post('/attendance/correct', requireAuth, requireRole(['admin']), async (req, res) => {
        try {
            const { recordId, userId, date, newClockIn, newClockOut, newBreakStart, newBreakEnd, nakanukeMinutes, status, reason } = req.body;

            // バリデーション
            // recordIdがある場合は既存記録の更新
            if (recordId) {
                // 現在の値を取得
                const oldRecord = await dbGet(
                    'SELECT * FROM attendance WHERE id = ?',
                    [recordId]
                );

                if (!oldRecord) {
                    return res.status(404).json({
                        success: false,
                        error: '記録が見つかりません'
                    });
                }

                // ユーザー情報取得
                const user = await dbGet(
                    'SELECT id, name, role FROM users WHERE id = ?',
                    [oldRecord.user_id]
                );

                // 空文字列をNULLに変換（欠勤対応）
                const clockInValue = newClockIn && newClockIn.trim() !== '' ? newClockIn : null;
                const clockOutValue = newClockOut && newClockOut.trim() !== '' ? newClockOut : null;

                // 出勤記録を更新
                await dbRun(
                    'UPDATE attendance SET clock_in = ?, clock_out = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                    [clockInValue, clockOutValue, status, recordId]
                );

                // 休憩記録の処理（利用者とスタッフで分岐）（空文字列をNULLに変換）
                const breakStartValue = newBreakStart && newBreakStart.trim() !== '' ? newBreakStart : null;
                const breakEndValue = newBreakEnd && newBreakEnd.trim() !== '' ? newBreakEnd : null;

                if (user.role === 'user') {
                    // 利用者の場合：break_recordsテーブルを更新
                    if (breakStartValue) {
                        const existingBreak = await dbGet(
                            'SELECT * FROM break_records WHERE user_id = ? AND date = ?',
                            [oldRecord.user_id, oldRecord.date]
                        );

                        if (existingBreak) {
                            // 既存の休憩記録を更新
                            await dbRun(
                                'UPDATE break_records SET start_time = ?, end_time = ?, duration = ? WHERE id = ?',
                                [breakStartValue, breakEndValue, breakEndValue ? 60 : null, existingBreak.id]
                            );
                        } else {
                            // 新しい休憩記録を作成
                            await dbRun(
                                'INSERT INTO break_records (user_id, date, start_time, end_time, duration) VALUES (?, ?, ?, ?, ?)',
                                [oldRecord.user_id, oldRecord.date, breakStartValue, breakEndValue, breakEndValue ? 60 : null]
                            );
                        }
                    } else {
                        // 休憩時間が削除された場合
                        await dbRun(
                            'DELETE FROM break_records WHERE user_id = ? AND date = ?',
                            [oldRecord.user_id, oldRecord.date]
                        );
                    }
                } else {
                    // スタッフ・管理者の場合：attendanceテーブルのbreak_start/break_endを更新
                    await dbRun(
                        'UPDATE attendance SET break_start = ?, break_end = ? WHERE id = ?',
                        [breakStartValue, breakEndValue, recordId]
                    );
                }

                // スタッフの中抜け経過分数を更新
                if (user.role === 'staff' && nakanukeMinutes !== undefined) {
                    const nakanukeVal = parseInt(nakanukeMinutes) || 0;
                    await dbRun(
                        'UPDATE attendance SET nakanuke_minutes = ? WHERE id = ?',
                        [nakanukeVal, recordId]
                    );
                }

                // スタッフの出勤記録訂正は監査ログに記録
                if (user.role === 'staff') {
                    await dbRun(
                        `INSERT INTO audit_log (admin_id, action_type, target_id, target_type, target_name, old_value, new_value, ip_address)
                         VALUES (?, 'attendance_correction', ?, 'user', ?, ?, ?, ?)`,
                        [
                            req.session.user.id,
                            oldRecord.user_id,
                            user.name,
                            JSON.stringify({
                                clock_in: oldRecord.clock_in,
                                clock_out: oldRecord.clock_out,
                                break_start: oldRecord.break_start,
                                break_end: oldRecord.break_end,
                                status: oldRecord.status
                            }),
                            JSON.stringify({
                                clock_in: clockInValue,
                                clock_out: clockOutValue,
                                break_start: breakStartValue,
                                break_end: breakEndValue,
                                status: status
                            }),
                            req.ip
                        ]
                    );
                }
            }
            // recordIdがない場合は新規記録の作成（欠勤の場合もnewClockInが空でもOK）
            else if (userId && date) {
                // ユーザー情報取得
                const user = await dbGet(
                    'SELECT id, name, role, service_type, skills FROM users WHERE id = ?',
                    [userId]
                );

                if (!user) {
                    return res.status(404).json({
                        success: false,
                        error: 'ユーザーが見つかりません'
                    });
                }

                // 空文字列をNULLに変換（欠勤対応）
                const clockInValue = newClockIn && newClockIn.trim() !== '' ? newClockIn : null;
                const clockOutValue = newClockOut && newClockOut.trim() !== '' ? newClockOut : null;

                // 新規出勤記録を作成
                const result = await dbRun(
                    `INSERT INTO attendance (user_id, date, clock_in, clock_out, status)
                     VALUES (?, ?, ?, ?, ?)
                     ON CONFLICT(user_id, date) DO UPDATE SET
                        clock_in = excluded.clock_in,
                        clock_out = excluded.clock_out,
                        status = excluded.status,
                        updated_at = CURRENT_TIMESTAMP`,
                    [userId, date, clockInValue, clockOutValue, status || 'normal']
                );

                // 休憩記録の処理（空文字列をNULLに変換）
                const breakStartValue = newBreakStart && newBreakStart.trim() !== '' ? newBreakStart : null;
                const breakEndValue = newBreakEnd && newBreakEnd.trim() !== '' ? newBreakEnd : null;

                if (breakStartValue && user.role === 'user') {
                    await dbRun(
                        `INSERT OR REPLACE INTO break_records (user_id, date, start_time, end_time, duration)
                         VALUES (?, ?, ?, ?, ?)`,
                        [userId, date, breakStartValue, breakEndValue, breakEndValue ? 60 : null]
                    );
                } else if (breakStartValue && user.role !== 'user') {
                    await dbRun(
                        'UPDATE attendance SET break_start = ?, break_end = ? WHERE user_id = ? AND date = ?',
                        [breakStartValue, breakEndValue, userId, date]
                    );
                }

                // 利用者の場合、欠勤でない（出勤・退勤時刻がある）場合は日報を自動生成
                if (user.role === 'user' && clockInValue && clockOutValue && status !== 'absence' && status !== 'paid_leave') {
                    // 既存の日報があるかチェック
                    const existingReport = await dbGet(
                        'SELECT id FROM daily_reports WHERE user_id = ? AND date = ?',
                        [userId, date]
                    );

                    if (!existingReport) {
                        const isHome = user.service_type === 'home';
                        const rd = generateRandomReportData(isHome, clockInValue, clockOutValue, user.skills);

                        await dbRun(
                            `INSERT OR IGNORE INTO daily_reports (
                                user_id, date, work_content, work_location, pc_number,
                                external_work_location, temperature, appetite, medication_time,
                                bedtime, wakeup_time, sleep_quality, reflection, interview_request,
                                contact_time_1, contact_time_2
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                            [
                                userId, date,
                                rd.workContent, rd.workLocation, rd.pcNumber,
                                rd.externalWorkLocation, rd.temperature, rd.appetite,
                                null, rd.bedtime, rd.wakeupTime, rd.sleepQuality,
                                rd.reflection, null, rd.contactTime1, rd.contactTime2
                            ]
                        );

                    }

                    // 署名の自動挿入（マスター画像が5件あるユーザーのみ）
                    const existingSig = await dbGet(
                        'SELECT id FROM signatures WHERE user_id = ? AND date = ?',
                        [userId, date]
                    );
                    if (!existingSig) {
                        const masterCount = await dbGet(
                            'SELECT COUNT(*) as cnt FROM signature_masters WHERE user_id = ?', [userId]
                        );
                        if (masterCount.cnt >= 5) {
                            const master = await dbGet(
                                'SELECT image_data FROM signature_masters WHERE user_id = ? ORDER BY RANDOM() LIMIT 1', [userId]
                            );
                            const now = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Tokyo' }).replace(' ', 'T').slice(0, 19).replace('T', ' ');
                            await dbRun(
                                'INSERT INTO signatures (user_id, date, signature_data, confirmed_at) VALUES (?, ?, ?, ?)',
                                [userId, date, master.image_data, now]
                            );
                        }
                    }
                }

                // スタッフの出勤記録新規作成は監査ログに記録
                if (user.role === 'staff') {
                    await dbRun(
                        `INSERT INTO audit_log (admin_id, action_type, target_id, target_type, target_name, new_value, ip_address)
                         VALUES (?, 'attendance_correction', ?, 'user', ?, ?, ?)`,
                        [
                            req.session.user.id,
                            userId,
                            user.name,
                            JSON.stringify({
                                date: date,
                                clock_in: clockInValue,
                                clock_out: clockOutValue,
                                break_start: breakStartValue,
                                break_end: breakEndValue,
                                status: status || 'normal'
                            }),
                            req.ip
                        ]
                    );
                }
            } else {
                return res.status(400).json({
                    success: false,
                    error: '必要なパラメータが不足しています（userIdまたはdateが必要）'
                });
            }

            req.app.locals.signEvents?.emit('sign-refresh');
            res.json({
                success: true,
                message: '出勤記録を正常に更新しました'
            });

        } catch (error) {
            console.error('出退勤訂正エラー:', error);
            res.status(500).json({
                success: false,
                error: '出勤記録の訂正に失敗しました'
            });
        }
    });

    // 利用者の休憩ステータス取得（管理者用）
    router.get('/user/:userId/break/status/:date', requireAuth, requireRole(['admin']), async (req, res) => {
        try {
            const { userId, date } = req.params;

            // ユーザー情報取得
            const user = await dbGet(
                'SELECT * FROM users WHERE id = ? AND is_active >= 1',
                [userId]
            );

            if (!user) {
                return res.status(404).json({
                    success: false,
                    error: 'ユーザーが見つかりません'
                });
            }

            let breakRecord = null;

            if (user.role === 'user') {
                // 利用者の場合はbreak_recordsテーブル
                breakRecord = await dbGet(
                    'SELECT * FROM break_records WHERE user_id = ? AND date = ?',
                    [userId, date]
                );
            } else {
                // スタッフ・管理者の場合はattendanceテーブル
                const attendance = await dbGet(
                    'SELECT break_start as start_time, break_end as end_time FROM attendance WHERE user_id = ? AND date = ?',
                    [userId, date]
                );

                if (attendance && attendance.start_time) {
                    breakRecord = {
                        start_time: attendance.start_time,
                        end_time: attendance.end_time,
                        duration: 60 // スタッフは固定60分
                    };
                }
            }

            res.json({
                success: true,
                breakRecord: breakRecord || null
            });

        } catch (error) {
            console.error('休憩ステータス取得エラー:', error);
            res.status(500).json({
                success: false,
                error: '休憩ステータスの取得に失敗しました'
            });
        }
    });

    // 出勤記録削除（管理者のみ）
    router.delete('/attendance/:recordId', requireAuth, requireRole(['admin']), async (req, res) => {
        try {
            const { recordId } = req.params;
            const { reason } = req.body;

            // 既存記録の確認
            const attendance = await dbGet(
                `SELECT a.*, u.name as user_name, u.role as user_role
                 FROM attendance a
                 JOIN users u ON a.user_id = u.id
                 WHERE a.id = ?`,
                [recordId]
            );

            if (!attendance) {
                return res.status(404).json({
                    success: false,
                    error: '出勤記録が見つかりません'
                });
            }

            // トランザクション開始
            await dbRun('BEGIN TRANSACTION');

            try {
                // スタッフの出勤記録操作は監査ログに記録
                if (attendance.user_role === 'staff') {
                    await dbRun(
                        `INSERT INTO audit_log (admin_id, action_type, target_id, target_type, target_name, old_value, ip_address)
                         VALUES (?, 'attendance_deletion', ?, 'user', ?, ?, ?)`,
                        [
                            req.session.user.id,
                            attendance.user_id,
                            attendance.user_name,
                            JSON.stringify({
                                date: attendance.date,
                                clock_in: attendance.clock_in,
                                clock_out: attendance.clock_out,
                                break_start: attendance.break_start,
                                break_end: attendance.break_end,
                                status: attendance.status,
                                user_name: attendance.user_name
                            }),
                            req.ip
                        ]
                    );
                }

                // 関連する休憩記録を削除（利用者の場合）
                if (attendance.user_role === 'user') {
                    await dbRun(
                        'DELETE FROM break_records WHERE user_id = ? AND date = ?',
                        [attendance.user_id, attendance.date]
                    );
                }

                // 関連する日報を削除
                await dbRun(
                    'DELETE FROM daily_reports WHERE user_id = ? AND date = ?',
                    [attendance.user_id, attendance.date]
                );

                // 関連するスタッフコメントを削除
                await dbRun(
                    'DELETE FROM staff_comments WHERE user_id = ? AND date = ?',
                    [attendance.user_id, attendance.date]
                );

                // 関連する署名記録を削除
                await dbRun(
                    'DELETE FROM signatures WHERE user_id = ? AND date = ?',
                    [attendance.user_id, attendance.date]
                );

                // 出勤記録を削除
                await dbRun('DELETE FROM attendance WHERE id = ?', [recordId]);

                // トランザクションコミット
                await dbRun('COMMIT');

                res.json({
                    success: true,
                    message: `${attendance.user_name}さんの${attendance.date}の出勤記録を削除しました`
                });

            } catch (error) {
                // ロールバック
                await dbRun('ROLLBACK');
                throw error;
            }

        } catch (error) {
            console.error('出勤記録削除エラー:', error);
            res.status(500).json({
                success: false,
                error: '出勤記録の削除に失敗しました'
            });
        }
    });

    // 出勤人数統計データ取得
    router.get('/attendance-stats', requireAuth, requireRole(['admin']), async (req, res) => {
        try {
            const { year, month } = req.query;
            if (!year || !month) {
                return res.status(400).json({ success: false, error: 'パラメータが不足しています' });
            }

            const monthPadded = String(month).padStart(2, '0');
            const startDate = `${year}-${monthPadded}-01`;
            const lastDay = new Date(year, month, 0).getDate();
            const endDate = `${year}-${monthPadded}-${String(lastDay).padStart(2, '0')}`;

            const excludeCondition = `
                AND u.name NOT LIKE '%test%'
                AND u.name NOT LIKE '%Test%'
                AND u.name NOT LIKE '%TEST%'
                AND u.name NOT LIKE '%メンテ%'
                AND u.username NOT IN ('user1', 'user2')
            `;

            const activeUsers = await dbAll(
                `SELECT id, service_type FROM users u WHERE u.role = 'user' AND u.is_active = 1 ${excludeCondition}`,
                []
            );
            const userCount = activeUsers.length;
            const commuteUserCount = activeUsers.filter(u => u.service_type === 'commute').length;
            const homeUserCount = activeUsers.filter(u => u.service_type === 'home').length;

            const dailyCounts = await dbAll(`
                SELECT a.date,
                  COUNT(DISTINCT a.user_id) as count,
                  COUNT(DISTINCT CASE WHEN u.service_type = 'commute' THEN a.user_id END) as commute_count,
                  COUNT(DISTINCT CASE WHEN u.service_type = 'home' THEN a.user_id END) as home_count
                FROM attendance a
                JOIN users u ON a.user_id = u.id
                WHERE u.role = 'user' AND u.is_active = 1
                  ${excludeCondition}
                  AND a.date >= ? AND a.date <= ?
                  AND a.clock_in IS NOT NULL
                GROUP BY a.date
                ORDER BY a.date
            `, [startDate, endDate]);

            res.json({
                success: true,
                userCount,
                commuteUserCount,
                homeUserCount,
                dailyCounts,
                year: parseInt(year),
                month: parseInt(month),
                daysInMonth: lastDay
            });
        } catch (error) {
            console.error('出勤人数統計エラー:', error);
            res.status(500).json({ success: false, error: '出勤人数統計の取得に失敗しました' });
        }
    });

    return router;
};

// audit.jsからの参照用にヘルパー関数をエクスポート
module.exports.generateRandomReportData = generateRandomReportData;
