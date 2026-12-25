// 署名用SPA メインモジュール

const API = {
  LOGIN: '/api/sign/login',
  LOGOUT: '/api/sign/logout',
  CHECK_AUTH: '/api/sign/check-auth',
  TODAY: '/api/sign/today',
  DATA: (date) => `/api/sign/data/${date}`,
  MONTHLY_STATUS: '/api/sign/monthly-status',
  SAVE: '/api/sign/save',
  DELETE: '/api/sign/delete',
  TODAY_REPORTERS: '/api/sign/today-reporters',
  MASTER_RANDOM: '/api/sign/master-random',
  MASTER_COUNT: '/api/sign/master-count',
  EVENTS: '/api/sign/events'
};

class SignApp {
  constructor() {
    this.app = document.getElementById('sign-app');
    this.currentDate = null;
    this.currentData = null;
    this.signaturePad = null;
    this.init();
  }

  async init() {
    try {
      const res = await fetch(API.CHECK_AUTH);
      const data = await res.json();
      if (data.authenticated) {
        this.user = data.user;
        await this.showConfirmScreen();
      } else {
        this.showLoginScreen();
      }
    } catch {
      this.showLoginScreen();
    }
  }

  // ログイン画面
  async showLoginScreen() {
    // 当日の日報提出者リストを取得
    let reporters = [];
    try {
      const res = await fetch(API.TODAY_REPORTERS);
      const data = await res.json();
      if (data.success) reporters = data.reporters;
    } catch { /* 無視 */ }

    const options = reporters.length > 0
      ? `<option value="" disabled selected>選択してください</option>` + reporters.map(r => { const m = r.username.length > 3 ? '*'.repeat(r.username.length - 3) + r.username.slice(-3) : r.username; return `<option value="${r.username}">${r.name}(${m})</option>`; }).join('')
      : `<option value="" disabled selected>本日の日報提出者はいません</option>`;

    this.app.innerHTML = `
      <div class="login-container">
        <div class="card login-card">
          <div class="card-header bg-primary text-white text-center">
            <h3><i class="fas fa-file-signature"></i> サービス提供記録署名 本人確認</h3>
          </div>
          <div class="card-body">
            <div class="text-center mb-4">
              <div id="signDate" class="display-4 text-primary">
                ----年--月--日（-）
              </div>
            </div>
            <hr class="my-4">
            <form id="signLoginForm" autocomplete="off">
              <div class="mb-3">
                <label for="signUsername" class="form-label">IDを選択</label>
                <select class="form-select" id="signUsername" required autocomplete="off">
                  ${options}
                </select>
              </div>
              <div class="mb-3">
                <label for="signPassword" class="form-label">パスワード</label>
                <input type="password" class="form-control" id="signPassword" autocomplete="new-password" required>
              </div>
              <button type="submit" class="btn btn-primary w-100" ${reporters.length === 0 ? 'disabled' : ''}>
                <i class="fas fa-sign-in-alt"></i> ログイン
              </button>
            </form>
            <div id="signLoginError" class="text-danger text-center mt-3" style="display:none;"></div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('signLoginForm').addEventListener('submit', (e) => this.handleLogin(e));
    this.startLoginClock();
    this.startSSE();
  }

  async handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('signUsername').value;
    const password = document.getElementById('signPassword').value;
    const errorEl = document.getElementById('signLoginError');

    try {
      const res = await fetch(API.LOGIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();

      if (data.success) {
        this.user = data.user;
        await this.showConfirmScreen();
      } else {
        errorEl.textContent = data.error;
        errorEl.style.display = 'block';
      }
    } catch {
      errorEl.textContent = 'ログインに失敗しました';
      errorEl.style.display = 'block';
    }
  }

  startLoginClock() {
    const now = new Date();
    const dateEl = document.getElementById('signDate');
    if (dateEl) {
      const days = ['日', '月', '火', '水', '木', '金', '土'];
      dateEl.textContent = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日（${days[now.getDay()]}）`;
    }
    this.loginDate = now.getDate();
    this.dateCheckTimer = setInterval(() => {
      const current = new Date().getDate();
      if (current !== this.loginDate) {
        this.stopLoginClock();
        this.showLoginScreen();
      }
    }, 3600000);
  }

  stopLoginClock() {
    if (this.dateCheckTimer) {
      clearInterval(this.dateCheckTimer);
      this.dateCheckTimer = null;
    }
    this.stopSSE();
  }

  startSSE() {
    this.stopSSE();
    this.eventSource = new EventSource(API.EVENTS);
    this.eventSource.onmessage = (e) => {
      if (e.data === 'update') this.refreshReporterList();
    };
  }

  stopSSE() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  async refreshReporterList() {
    const select = document.getElementById('signUsername');
    if (!select) return;
    const currentVal = select.value;
    try {
      const res = await fetch(API.TODAY_REPORTERS);
      const data = await res.json();
      if (!data.success) return;
      const reporters = data.reporters;
      const submitBtn = select.closest('form')?.querySelector('button[type="submit"]');
      if (reporters.length === 0) {
        select.innerHTML = '<option value="" disabled selected>本日の日報提出者はいません</option>';
        if (submitBtn) submitBtn.disabled = true;
      } else {
        select.innerHTML = '<option value="" disabled>選択してください</option>' +
          reporters.map(r => { const m = r.username.length > 3 ? '*'.repeat(r.username.length - 3) + r.username.slice(-3) : r.username; return `<option value="${r.username}"${r.username === currentVal ? ' selected' : ''}>${r.name}(${m})</option>`; }).join('');
        if (submitBtn) submitBtn.disabled = false;
      }
    } catch { /* 無視 */ }
  }

  // 確認画面
  async showConfirmScreen(date = null) {
    this.stopLoginClock();
    this.app.innerHTML = `
      <div class="sign-confirm-container">
        <div class="text-center py-5">
          <div class="spinner-border text-primary"></div>
          <p class="mt-2">データを取得中...</p>
        </div>
      </div>
    `;

    try {
      const url = date ? API.DATA(date) : API.TODAY;
      const res = await fetch(url);
      const data = await res.json();

      if (!data.success) {
        this.showNotification(data.error || 'データ取得に失敗しました', 'danger');
        return;
      }

      this.currentDate = data.date;
      this.currentData = data;

      // 月次状況も取得
      const statusRes = await fetch(API.MONTHLY_STATUS);
      const statusData = await statusRes.json();

      this.renderConfirmScreen(data, statusData);
    } catch (error) {
      console.error('確認データ取得エラー:', error);
      this.showNotification('データの取得に失敗しました', 'danger');
    }
  }

  renderConfirmScreen(data, statusData) {
    const dateObj = new Date(data.date + 'T00:00:00');
    const dateStr = `${dateObj.getFullYear()}年${dateObj.getMonth() + 1}月${dateObj.getDate()}日（${['日','月','火','水','木','金','土'][dateObj.getDay()]}）`;

    const hasAttendance = data.attendance && data.attendance.clockIn;
    const workHoursStr = data.attendance ? `${Math.floor(data.attendance.workHours)}時間${Math.round((data.attendance.workHours % 1) * 60)}分` : '';

    this.app.innerHTML = `
      <button class="btn btn-outline-secondary btn-sm sign-logout-btn" id="signLogoutBtn">
        <i class="fas fa-sign-out-alt"></i> ログアウト
      </button>

      <div class="sign-confirm-container">
        <div class="sign-header">
          <h4><i class="fas fa-clipboard-check"></i> サービス提供記録署名 本人確認</h4>
          <div class="sign-date">${dateStr}</div>
          <div class="sign-user-name">${data.userName}</div>
        </div>

        ${data.isSigned ? `
          <div class="sign-already-signed">
            <i class="fas fa-check-circle"></i>
            <div class="mt-1 fw-bold">この日は署名済みです</div>
          </div>
          ${data.signatureData ? `
            <div class="sign-record-card text-center">
              <h6><i class="fas fa-pen-nib"></i> 本人署名</h6>
              <img src="${data.signatureData}" alt="署名" style="max-width:100%;max-height:200px;border:1px solid #dee2e6;border-radius:8px;">
              ${data.signedAt ? `<div class="text-muted mt-2" style="font-size:0.8rem;"><i class="fas fa-clock"></i> 署名日時: ${new Date(data.signedAt).toLocaleString('ja-JP')}</div>` : ''}
            </div>
          ` : ''}
          <div class="text-center mt-3 mb-3 d-flex justify-content-center gap-2">
            <button class="btn btn-secondary" id="signedLogoutBtn">
              <i class="fas fa-sign-out-alt"></i> ログアウト
            </button>
            <button class="btn btn-outline-primary" id="resignBtn">
              <i class="fas fa-pen-nib"></i> 署名を書き直す
            </button>
          </div>
        ` : ''}

        ${!hasAttendance ? `
          <div class="sign-record-card">
            <div class="text-center text-muted py-3">
              <i class="fas fa-info-circle"></i> この日の出勤記録がありません
            </div>
          </div>
        ` : `
          <div class="sign-record-card">
            <h6><i class="fas fa-clock"></i> 出退勤情報</h6>
            <div class="sign-record-row">
              <span class="sign-record-label">出勤時刻</span>
              <span class="sign-record-value">${data.attendance.clockIn || '-'}</span>
            </div>
            <div class="sign-record-row">
              <span class="sign-record-label">退勤時刻</span>
              <span class="sign-record-value">${data.attendance.clockOut || '-'}</span>
            </div>
            <div class="sign-record-row">
              <span class="sign-record-label">休憩時間</span>
              <span class="sign-record-value">${data.attendance.breakMinutes}分</span>
            </div>
            <div class="sign-record-row">
              <span class="sign-record-label">作業時間</span>
              <span class="sign-record-value">${workHoursStr}</span>
            </div>
          </div>

          <div class="sign-record-card">
            <h6><i class="fas fa-tasks"></i> 作業内容</h6>
            <div class="sign-content-text">${data.workContent || '<span class="sign-no-data">記録なし</span>'}</div>
          </div>

          <div class="sign-record-card">
            <h6><i class="fas fa-hands-helping"></i> 支援内容</h6>
            <div class="sign-content-text">${data.supportContent || '<span class="sign-no-data">記録なし</span>'}</div>
          </div>

          ${!data.isSigned ? `
            <div class="sign-buttons">
              <button class="btn btn-primary" id="signConfirmBtn" ${!data.attendance.clockOut ? 'disabled' : ''}>
                <i class="fas fa-check"></i> 内容を確認しました
              </button>
              <button class="btn btn-error-report" id="signErrorBtn">
                <i class="fas fa-exclamation-triangle"></i> 内容に誤りがあります
              </button>
            </div>
          ` : ''}
        `}

        <!-- 当月カレンダー -->
        <div class="sign-calendar-section">
          <button class="sign-calendar-toggle" id="calendarToggle">
            <span><i class="fas fa-calendar-alt"></i> 当月の署名状況</span>
            <i class="fas fa-chevron-up" id="calendarChevron"></i>
          </button>
          <div class="sign-calendar-body" id="calendarBody">
            ${this.renderCalendar(data.date, statusData)}
          </div>
        </div>
      </div>

      <div id="signNotification" class="sign-notification" style="display:none;"></div>
    `;

    // イベント
    document.getElementById('signLogoutBtn').addEventListener('click', () => this.handleLogout());

    const confirmBtn = document.getElementById('signConfirmBtn');
    if (confirmBtn) confirmBtn.addEventListener('click', () => this.showSignatureScreen());

    const errorBtn = document.getElementById('signErrorBtn');
    if (errorBtn) errorBtn.addEventListener('click', () => this.handleErrorReport());

    const signedLogoutBtn = document.getElementById('signedLogoutBtn');
    if (signedLogoutBtn) signedLogoutBtn.addEventListener('click', () => this.handleLogout());

    const resignBtn = document.getElementById('resignBtn');
    if (resignBtn) resignBtn.addEventListener('click', () => this.showResignScreen());

    document.getElementById('calendarToggle').addEventListener('click', () => {
      const body = document.getElementById('calendarBody');
      const chevron = document.getElementById('calendarChevron');
      const isOpen = body.style.display !== 'none';
      body.style.display = isOpen ? 'none' : 'block';
      chevron.className = isOpen ? 'fas fa-chevron-down' : 'fas fa-chevron-up';
    });

    // カレンダー日付クリック
    document.querySelectorAll('.sign-cal-day[data-date]').forEach(el => {
      if (!el.classList.contains('no-attendance')) {
        el.addEventListener('click', () => {
          this.showConfirmScreen(el.dataset.date);
        });
      }
    });
  }

  renderCalendar(currentDateStr, statusData) {
    const current = new Date(currentDateStr + 'T00:00:00');
    const year = current.getFullYear();
    const month = current.getMonth();
    const today = currentDateStr;

    const signedSet = new Set(statusData.success ? statusData.signedDates : []);
    const attendanceSet = new Set(statusData.success ? statusData.attendanceDates : []);

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();

    let html = '<table class="sign-cal-table"><thead><tr>';
    ['日','月','火','水','木','金','土'].forEach(d => { html += `<th>${d}</th>`; });
    html += '</tr></thead><tbody><tr>';

    for (let i = 0; i < firstDay; i++) html += '<td></td>';

    for (let d = 1; d <= lastDate; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(year, month, d).getDay();
      const isSigned = signedSet.has(dateStr);
      const hasAttendance = attendanceSet.has(dateStr);
      const isToday = dateStr === today;
      const isSelected = dateStr === currentDateStr;

      let cls = 'sign-cal-day';
      if (isToday) cls += ' today';
      if (isSelected) cls += ' selected';
      if (dow === 0) cls += ' sunday';
      if (dow === 6) cls += ' saturday';

      if (hasAttendance) {
        cls += isSigned ? ' signed' : ' unsigned';
        html += `<td><span class="${cls}" data-date="${dateStr}">${d}</span></td>`;
      } else {
        cls += ' no-attendance';
        html += `<td><span class="${cls}">${d}</span></td>`;
      }

      if (dow === 6 && d < lastDate) html += '</tr><tr>';
    }

    html += '</tr></tbody></table>';
    html += '<div class="mt-2" style="font-size:0.75rem;color:#6c757d;">';
    html += '<span class="sign-cal-day signed" style="width:16px;height:16px;font-size:0.6rem;display:inline-flex;">&#x2713;</span> 署名済　';
    html += '<span class="sign-cal-day unsigned" style="width:16px;height:16px;font-size:0.6rem;display:inline-flex;">!</span> 未署名';
    html += '</div>';

    return html;
  }

  handleErrorReport() {
    if (confirm('スタッフにお知らせください。\n\nログアウトしますか？')) {
      this.handleLogout();
    }
  }

  // 署名画面
  showSignatureScreen() {
    this.app.innerHTML = `
      <div class="sign-pad-container">
        <div class="sign-pad-card">
          <div class="sign-pad-title">
            <i class="fas fa-pen-fancy"></i> 本人署名欄
          </div>
          <div class="sign-canvas-wrapper" id="canvasWrapper">
            <canvas id="signatureCanvas"></canvas>
            <div class="sign-canvas-hint" id="canvasHint">ここに署名してください</div>
          </div>
          <div class="sign-pad-actions">
            <button class="btn btn-clear-sign" id="clearSignBtn">
              <i class="fas fa-eraser"></i> やり直す
            </button>
            <button class="btn btn-outline-secondary" id="backToConfirmBtn">
              <i class="fas fa-arrow-left"></i> 記録確認に戻る
            </button>
            <button class="btn btn-primary" id="completeSignBtn">
              <i class="fas fa-check-circle"></i> 署名をしてログアウト
            </button>
          </div>
        </div>
      </div>
      <div id="signNotification" class="sign-notification" style="display:none;"></div>
    `;

    this.initSignaturePad();

    document.getElementById('clearSignBtn').addEventListener('click', () => this.clearSignature());
    document.getElementById('backToConfirmBtn').addEventListener('click', () => this.showConfirmScreen(this.currentDate));
    document.getElementById('completeSignBtn').addEventListener('click', () => this.completeSignature());
  }

  initSignaturePad() {
    const canvas = document.getElementById('signatureCanvas');
    const wrapper = document.getElementById('canvasWrapper');
    const hint = document.getElementById('canvasHint');

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = Math.max(250, rect.width * 0.4);
    };
    resize();
    window.addEventListener('resize', resize);

    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let isDrawing = false;
    let hasDrawn = false;

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const touch = e.touches ? e.touches[0] : e;
      return {
        x: (touch.clientX - rect.left) * (canvas.width / rect.width),
        y: (touch.clientY - rect.top) * (canvas.height / rect.height)
      };
    };

    const start = (e) => {
      e.preventDefault();
      isDrawing = true;
      if (!hasDrawn) {
        hasDrawn = true;
        hint.style.display = 'none';
      }
      const pos = getPos(e);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    };

    const draw = (e) => {
      if (!isDrawing) return;
      e.preventDefault();
      const pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    };

    const end = () => { isDrawing = false; };

    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', end);
    canvas.addEventListener('mouseleave', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    canvas.addEventListener('touchend', end);

    // ダブルクリックでマスター署名を自動入力
    canvas.addEventListener('dblclick', async (e) => {
      e.preventDefault();
      try {
        const res = await fetch(API.MASTER_RANDOM);
        const data = await res.json();
        if (!data.success) return;
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          hasDrawn = true;
          hint.style.display = 'none';
        };
        img.src = data.imageData;
      } catch { /* 無視 */ }
    });

    this.signaturePad = { canvas, ctx, hasDrawn: () => hasDrawn, reset: () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasDrawn = false;
      hint.style.display = 'block';
    }};
  }

  async showResignScreen() {
    if (!confirm('現在の署名を削除して書き直しますか？')) return;
    try {
      await fetch(API.DELETE, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: this.currentDate })
      });
      this.showSignatureScreen();
    } catch {
      this.showNotification('署名の削除に失敗しました', 'danger');
    }
  }

  clearSignature() {
    if (this.signaturePad) this.signaturePad.reset();
  }

  async completeSignature() {
    if (!this.signaturePad || !this.signaturePad.hasDrawn()) {
      this.showNotification('署名を入力してください', 'warning');
      return;
    }

    if (!confirm('署名を保存してログアウトしますか？')) return;

    const signatureData = this.signaturePad.canvas.toDataURL('image/png');

    try {
      const res = await fetch(API.SAVE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: this.currentDate, signatureData })
      });
      const result = await res.json();

      if (result.success) {
        this.handleLogout();
      } else {
        this.showNotification(result.error || '署名の保存に失敗しました', 'danger');
      }
    } catch {
      this.showNotification('署名の保存に失敗しました', 'danger');
    }
  }

  async handleLogout() {
    try {
      await fetch(API.LOGOUT, { method: 'POST' });
    } catch { /* 無視 */ }
    this.showLoginScreen();
  }

  showNotification(message, type = 'info') {
    let container = document.getElementById('signNotification');
    if (!container) {
      container = document.createElement('div');
      container.id = 'signNotification';
      container.className = 'sign-notification';
      document.body.appendChild(container);
    }
    container.innerHTML = `<div class="alert alert-${type} alert-dismissible fade show">${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>`;
    container.style.display = 'block';
    setTimeout(() => { container.style.display = 'none'; }, 4000);
  }
}

// 起動
new SignApp();
