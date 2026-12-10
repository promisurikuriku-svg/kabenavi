(function() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180"><defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0F172A"/><stop offset="100%" stop-color="#1E293B"/></linearGradient></defs><rect width="180" height="180" rx="40" fill="url(#bg)"/><path d="M90 32 L136 51 V89 C136 121 116 144 90 153 C64 144 44 121 44 89 V51 Z" fill="#10B981" fill-opacity="0.15" stroke="#10B981" stroke-width="5" stroke-linejoin="round"/><text x="90" y="107" font-family="Inter,sans-serif" font-size="60" font-weight="800" fill="#FFFFFF" text-anchor="middle">¥</text></svg>`;
  const c = document.createElement('canvas'); c.width = 180; c.height = 180;
  const img = new Image();
  img.onload = function() {
    c.getContext('2d').drawImage(img, 0, 0, 180, 180);
    const u = c.toDataURL('image/png');
    document.getElementById('appleTouchIcon').href = u;
    document.getElementById('favicon').href = u;
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
})();

const STORAGE_KEY = 'kabenavi_v5_data';

function createDefaultYearData() {
  return {
    regionGrade: 'grade1',
    ageGroup: '19_22', studentType: 'daytime', work20h: false, parentInsurance: 'shakai', useScholarship: false,
    siLimit: 1500000, siIncludeTransport: true, siMonthlyCheck: false, siMonthlyLimit: 125000,
    taxLimit: 1590000, parentTaxRate: 0.30, parentMonthlyAllowance: 0, gaugeMode: 'si',
    initialWage: 0, initialTransport: 0,
    monthOverrides: {}, // 例: { "10": { wage: 112450, transport: 6400 } }
    shifts: []
  };
}

let appData = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {
  selectedYear: '2026',
  jobs: [
    { id: 1, name: 'メインバイト', wage: 1150, transport: 400, payTiming: 'next' },
    { id: 2, name: '単発・イベント', wage: 1300, transport: 0, payTiming: 'same' }
  ],
  patterns: [
    { id: 101, name: '早番（5h）', jobId: 1, hours: 5, isNight: false },
    { id: 102, name: 'フル勤務（8h）', jobId: 1, hours: 8, isNight: false }
  ],
  years: { '2026': createDefaultYearData(), '2027': createDefaultYearData() }
};
if (!Array.isArray(appData.patterns)) appData.patterns = [];
appData.jobs.forEach(j => { if (!j.payTiming) j.payTiming = 'next'; });

const now = new Date();
const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
let historyViewMode = 'calendar', calYear = Number(appData.selectedYear) || now.getFullYear(), calMonth = now.getMonth() + 1, selectedCalDate = todayStr, pendingIcsShifts = [];

document.getElementById('shiftDate').value = todayStr;
document.getElementById('yearSelect').value = appData.selectedYear;

function openLegalModal(type) {
  const t = document.getElementById('legalModalTitle'), b = document.getElementById('legalModalBody');
  if (type === 'terms') {
    t.textContent = '利用規約・免責事項';
    b.innerHTML = `<h4>1. シミュレーション結果に関する免責</h4><p>当アプリ「壁ナビ」が算出する社会保険料・所得税・住民税および扶養判定結果は、令和8年（2026年）時点の一般的な制度に基づく概算です。実際の扶養認定基準は親御様が加入する健康保険組合や勤務先の規定、お住まいの自治体の条例によって異なります。最終判断は必ず加入先の健康保険組合・勤務先・自治体・税務署等へご確認ください。</p><h4>2. 広告・アフィリエイトプログラムについて</h4><p>当アプリは運営維持のため、第三者配信の広告サービスおよびアフィリエイトプログラム（PR表記のあるリンク）を利用しています。</p>`;
  } else {
    t.textContent = 'プライバシーポリシー';
    b.innerHTML = `<h4>1. 取得する情報と利用目的</h4><p>クラウド同期（Googleログイン）を利用された場合に限り、Firebase Authenticationを通じて識別子（UID）・表示名・メールアドレス・プロフィール画像を取得し、端末間データ同期のみに使用します。</p><h4>2. データの保存場所</h4><p>未ログイン時はお使いのブラウザ内（LocalStorage）のみに保存され、ログイン時はGoogle Cloud（Firestore）上の専用領域に暗号化通信で保存されます。</p>`;
  }
  document.getElementById('legalModal').classList.add('open');
}
function closeLegalModal() { document.getElementById('legalModal').classList.remove('open'); }

function handlePartnerClick(e, label) {
  if ((e.currentTarget.getAttribute('href') || '').startsWith('#affiliate-')) {
    e.preventDefault();
    alert(`【運営者向け設定】\nここは「${label}」のアフィリエイト枠です。ASPで取得したURLに index.html の href を差し替えると収益化リンクになります。`);
  }
}

// SNSシェア用カード画像生成（Canvas → PNG保存・Web Share API）
function generateShareCardImage() {
  const y = appData.selectedYear, yd = getYearData(), st = evaluateStatus(yd);
  const aj = getSelectedJobFromPreset();
  const isSi = yd.gaugeMode === 'si';
  const cv = isSi ? st.totalSiIncome : st.totalTaxIncome;
  const lv = isSi ? yd.siLimit : yd.taxLimit;
  const remMoney = Math.max(0, lv - cv);
  const remHours = (remMoney / aj.wage).toFixed(1);
  const ratio = Math.min(1, cv / lv);

  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1080;
  const ctx = canvas.getContext('2d');

  // 背景グラデーション
  const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
  grad.addColorStop(0, '#0F172A'); grad.addColorStop(1, '#1E293B');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1080);

  // ブランドヘッダー
  ctx.fillStyle = '#10B981';
  ctx.beginPath(); ctx.roundRect(80, 80, 64, 64, 16); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 36px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('¥', 112, 125);

  ctx.textAlign = 'left'; ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 42px sans-serif';
  ctx.fillText(`壁ナビ ${y}年 扶養ステータス`, 168, 127);

  // メイン数字（残り時間・枠）
  ctx.fillStyle = '#94A3B8'; ctx.font = 'bold 32px sans-serif';
  ctx.fillText(isSi ? '社会保険の壁（交通費込）まで残り' : '税金の壁（支払日基準）まで残り', 80, 250);

  ctx.fillStyle = remMoney === 0 ? '#FCA5A5' : '#34D399';
  ctx.font = 'bold 116px sans-serif';
  ctx.fillText(remMoney === 0 ? '上限オーバー' : `約 ${remHours} 時間`, 80, 390);

  ctx.fillStyle = '#E2E8F0'; ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`残り枠：¥${remMoney.toLocaleString()}（現在 ¥${cv.toLocaleString()}）`, 80, 470);

  // プログレスバー
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(80, 530, 920, 32, 16); ctx.fill();
  ctx.fillStyle = remMoney === 0 ? '#F87171' : ratio >= 0.85 ? '#FBBF24' : '#34D399';
  ctx.beginPath(); ctx.roundRect(80, 530, Math.max(32, 920 * ratio), 32, 16); ctx.fill();

  // W扶養判定ボックス
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath(); ctx.roundRect(80, 630, 440, 220, 28); ctx.fill();
  ctx.beginPath(); ctx.roundRect(560, 630, 440, 220, 28); ctx.fill();

  ctx.fillStyle = '#94A3B8'; ctx.font = 'bold 28px sans-serif';
  ctx.fillText('社会保険の扶養', 115, 690);
  ctx.fillText('税金の扶養（親）', 595, 690);

  ctx.fillStyle = st.isSiLost ? '#FCA5A5' : '#34D399'; ctx.font = 'bold 44px sans-serif';
  ctx.fillText(st.isParentKokuho ? '対象外(国保)' : st.isSiLost ? '扶養超過' : '扶養内セーフ', 115, 765);

  ctx.fillStyle = st.isTaxOver ? '#FBBF24' : '#34D399';
  ctx.fillText(st.isTaxOver ? '159万/136万超' : '控除満額内', 595, 765);

  ctx.fillStyle = '#CBD5E1'; ctx.font = '26px sans-serif';
  ctx.fillText(`累計 ¥${st.totalSiIncome.toLocaleString()}`, 115, 815);
  ctx.fillText(`累計 ¥${st.totalTaxIncome.toLocaleString()}`, 595, 815);

  // フッター
  ctx.fillStyle = '#64748B'; ctx.font = 'bold 28px sans-serif';
  ctx.fillText('kabenavi.app ｜ W扶養＆働き損シミュレーター', 80, 980);

  canvas.toBlob(async (blob) => {
    if (!blob) return;
    const file = new File([blob], `kabenavi_${y}_status.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: '壁ナビ 扶養ステータス', text: `【${y}年 バイト扶養チェック】残りあと約${remHours}時間！ #壁ナビ` });
        return;
      } catch (e) {}
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kabenavi_${y}_status.png`;
    a.click();
    alert('SNSシェア用のステータス画像を保存しました！InstagramストーリーズやTikTok・Xにそのまま投稿できます。');
  });
}

function copyParentShareText() {
  const y = appData.selectedYear, st = evaluateStatus(getYearData());
  const siS = st.isParentKokuho ? '対象外（国保）' : st.isSiLost ? '扶養超過' : `扶養内（残り枠 ¥${st.siRemaining.toLocaleString()}）`;
  const txS = st.isTaxOver ? '159万/136万ライン超過' : `控除満額内（残り枠 ¥${st.taxRemaining.toLocaleString()}）`;
  const msg = `【${y}年 バイト収入・扶養状況の共有】\n・給与累計（税金・支払日基準）：¥${st.totalTaxIncome.toLocaleString()}\n・交通費込累計（社保基準）：¥${st.totalSiIncome.toLocaleString()}\n・社会保険の扶養：${siS}\n・税金の扶養（親）：${txS}\n※壁ナビ（kabenavi.app）で試算`;
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).then(() => alert('親御さんへの共有メッセージをコピーしました！'));
  else prompt('以下のテキストをコピーして送信してください：', msg);
}

function saveData(skipCloud = false) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
  updateUI();
  if (!skipCloud && window.syncToFirestore) window.syncToFirestore(appData);
}

function getYearData(targetYear = appData.selectedYear) {
  if (!appData.years[targetYear]) appData.years[targetYear] = createDefaultYearData();
  const yd = appData.years[targetYear], def = createDefaultYearData();
  Object.keys(def).forEach(k => { if (yd[k] === undefined) yd[k] = def[k]; });
  if (!yd.monthOverrides) yd.monthOverrides = {};
  return yd;
}

function changeYear() {
  appData.selectedYear = document.getElementById('yearSelect').value;
  calYear = Number(appData.selectedYear);
  selectedCalDate = `${calYear}-${String(calMonth).padStart(2, '0')}-01`;
  saveData();
}

function switchTab(tabName, btnEl) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-' + tabName).classList.add('active');
  if (btnEl) btnEl.classList.add('active');
  updateUI();
}
function jumpToProfile() { switchTab('jobs', document.getElementById('nav-jobs')); document.getElementById('profileCard').scrollIntoView({ behavior: 'smooth' }); }
function jumpToPatterns() { switchTab('jobs', document.getElementById('nav-jobs')); document.getElementById('patternCard').scrollIntoView({ behavior: 'smooth' }); }
function setGaugeMode(mode) { getYearData().gaugeMode = mode; saveData(); }
function setImportTab(mode) {
  document.getElementById('impTabTextBtn').classList.toggle('active', mode === 'text');
  document.getElementById('impTabIcsBtn').classList.toggle('active', mode === 'ics');
  document.getElementById('importTextSection').style.display = mode === 'text' ? 'block' : 'none';
  document.getElementById('importIcsSection').style.display = mode === 'ics' ? 'block' : 'none';
  clearIcsPreview();
}

function updateProfile() {
  const yd = getYearData();
  yd.regionGrade = document.getElementById('profRegionSelect').value;
  yd.ageGroup = document.getElementById('profAgeSelect').value;
  yd.studentType = document.getElementById('profStudentSelect').value;
  yd.work20h = document.getElementById('profWork20hSelect').value === 'true';
  yd.parentInsurance = document.getElementById('profParentInsSelect').value;
  yd.parentTaxRate = Number(document.getElementById('parentTaxRateSelect').value) || 0.30;
  yd.parentMonthlyAllowance = Math.max(0, Number(document.getElementById('parentAllowanceInput').value) || 0);
  yd.useScholarship = document.getElementById('profScholarshipCheck').checked;
  if (yd.ageGroup === '19_22') { yd.siLimit = 1500000; yd.siMonthlyLimit = 125000; yd.taxLimit = 1590000; }
  else { yd.siLimit = 1300000; yd.siMonthlyLimit = 108333; yd.taxLimit = 1360000; }
  if (yd.parentInsurance === 'kokuho' && yd.gaugeMode === 'si') yd.gaugeMode = 'tax';
  saveData();
}

// 給与明細の実績上書き
function loadMonthOverrideInputs() {
  const yd = getYearData(), m = document.getElementById('overrideMonthSelect').value;
  const ov = yd.monthOverrides[m];
  document.getElementById('overrideWageInput').value = ov ? ov.wage : '';
  document.getElementById('overrideTransportInput').value = ov ? ov.transport : '';
}
function saveMonthOverride() {
  const yd = getYearData(), m = document.getElementById('overrideMonthSelect').value;
  const w = Number(document.getElementById('overrideWageInput').value);
  const t = Math.max(0, Number(document.getElementById('overrideTransportInput').value) || 0);
  if (isNaN(w) || w < 0 || document.getElementById('overrideWageInput').value === '') return alert('明細の課税給与額（円）を入力してください');
  yd.monthOverrides[m] = { wage: w, transport: t };
  saveData();
  alert(`${m}月分の給与を明細の実績額（¥${w.toLocaleString()}）で確定補正しました`);
}
function clearMonthOverride(targetM) {
  const yd = getYearData(), m = targetM || document.getElementById('overrideMonthSelect').value;
  delete yd.monthOverrides[m];
  loadMonthOverrideInputs();
  saveData();
}

function getSelectedJobFromPreset() {
  const val = document.getElementById('jobSelect').value;
  if (val.startsWith('pat:')) {
    const pat = appData.patterns.find(p => p.id === Number(val.slice(4)));
    if (pat) return appData.jobs.find(j => j.id === pat.jobId) || appData.jobs[0];
  } else if (val.startsWith('job:')) {
    return appData.jobs.find(j => j.id === Number(val.slice(4))) || appData.jobs[0];
  }
  return appData.jobs[0];
}
function onSelectShiftPreset() {
  const val = document.getElementById('jobSelect').value;
  if (val.startsWith('pat:')) {
    const pat = appData.patterns.find(p => p.id === Number(val.slice(4)));
    if (pat) { document.getElementById('shiftHours').value = pat.hours; document.getElementById('isNight').checked = Boolean(pat.isNight); }
  }
  updateUI();
}
function addPattern() {
  const name = document.getElementById('newPatName').value.trim(), jobId = Number(document.getElementById('newPatJob').value), hours = Number(document.getElementById('newPatHours').value), isNight = document.getElementById('newPatNight').checked;
  if (!name || hours <= 0) return alert('パターン名と勤務時間を正しく入力してください');
  appData.patterns.push({ id: Date.now(), name, jobId, hours, isNight });
  document.getElementById('newPatName').value = ''; document.getElementById('newPatHours').value = ''; document.getElementById('newPatNight').checked = false;
  saveData(); alert(`パターン「${name}」を登録しました！`);
}
function deletePattern(id) { appData.patterns = appData.patterns.filter(p => p.id !== id); saveData(); }

function calcNightHoursBetween(s, e) {
  let m = 0;
  for (let t = s.getTime(); t < e.getTime(); t += 900000) { const h = new Date(t).getHours(); if (h >= 22 || h < 5) m += 15; }
  return m / 60;
}

function parsePastedShifts() {
  const raw = document.getElementById('shiftPasteInput').value.trim();
  if (!raw) return alert('シフトのテキストを貼り付けてください');
  const norm = raw.replace(/[０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0)).replace(/[：]/g, ':').replace(/[〜～\-−–—]/g, '-').replace(/[／]/g, '/');
  const lines = norm.split(/\r\n|\n|\r/), job = appData.jobs.find(j => j.id === Number(document.getElementById('icsJobSelect').value)) || appData.jobs[0];
  const brk = Number(document.getElementById('icsBreakRule').value) || 0, skipDup = document.getElementById('icsSkipDuplicates').checked, defY = Number(appData.selectedYear);
  const extracted = [];
  for (const line of lines) {
    const tr = line.trim(); if (!tr) continue;
    const dm = tr.match(/(?:(\d{4})[\/\-年])?\s*(\d{1,2})[\/\-月]\s*(\d{1,2})日?/); if (!dm) continue;
    const yyyy = dm[1] ? Number(dm[1]) : defY, mm = Number(dm[2]), dd = Number(dm[3]);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) continue;
    const dateStr = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`, yearStr = String(yyyy), after = tr.slice(dm.index + dm[0].length);
    const rm = after.match(/(\d{1,2})(?::(\d{2})|時(\d{1,2})?分?)\s*-\s*(\d{1,2})(?::(\d{2})|時(\d{1,2})?分?)/);
    const du = after.match(/(\d+(?:\.\d+)?)\s*(?:h|時間)/i);
    let totalH = 0, nightH = 0, lbl = '';
    if (rm) {
      const sh = Number(rm[1]), sm = Number(rm[2] || rm[3] || 0), eh = Number(rm[4]), em = Number(rm[5] || rm[6] || 0);
      const sObj = new Date(yyyy, mm - 1, dd, sh, sm, 0); let eObj = new Date(yyyy, mm - 1, dd, eh, em, 0);
      if (eObj <= sObj) eObj = new Date(eObj.getTime() + 86400000);
      let rawH = (eObj - sObj) / 3600000; nightH = calcNightHoursBetween(sObj, eObj);
      if (brk > 0 && rawH >= 6) { rawH = Math.max(0.5, rawH - brk / 60); nightH = Math.min(nightH, rawH); }
      totalH = Math.round(rawH * 100) / 100; lbl = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}〜${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
    } else if (du) { totalH = Number(du[1]); lbl = `${totalH}時間指定`; } else continue;
    if (totalH <= 0) continue;
    if (skipDup && appData.years[yearStr] && appData.years[yearStr].shifts.some(s => s.date === dateStr && s.jobName === job.name)) continue;
    const amt = Math.round((Math.max(0, totalH - nightH) * job.wage) + (nightH * job.wage * 1.25));
    extracted.push({ date: dateStr, yearStr, title: lbl, jobId: job.id, jobName: job.name, payTiming: job.payTiming || 'next', hours: totalH, isNight: nightH > 0, amount: amt, transportAmount: job.transport || 0 });
  }
  extracted.sort((a, b) => a.date.localeCompare(b.date));
  pendingIcsShifts = extracted; renderIcsPreview();
}

function parseIcsDateTime(v) {
  if (!v) return null;
  const m = v.trim().match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/); if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  return z === 'Z' ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) + 32400000) : new Date(+y, +mo - 1, +d, +h, +mi, +s);
}

function handleIcsFile(e) {
  const f = e.target.files[0]; if (!f) return;
  const reader = new FileReader();
  reader.onload = function(ev) {
    const lines = (ev.target.result || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r\n|\n|\r/);
    const kw = document.getElementById('icsKeywords').value.trim().split(/[,、\s]+/).map(k => k.trim().toLowerCase()).filter(Boolean);
    const job = appData.jobs.find(j => j.id === Number(document.getElementById('icsJobSelect').value)) || appData.jobs[0];
    const brk = Number(document.getElementById('icsBreakRule').value) || 0, yf = document.getElementById('icsYearFilter').value, skipDup = document.getElementById('icsSkipDuplicates').checked;
    const evs = []; let inE = false, cur = {};
    for (const l of lines) {
      if (l === 'BEGIN:VEVENT') { inE = true; cur = {}; }
      else if (l === 'END:VEVENT') { inE = false; if (cur.dtstart && cur.dtend) evs.push(cur); }
      else if (inE && l.includes(':')) {
        const i = l.indexOf(':'), k = l.slice(0, i).split(';')[0], v = l.slice(i + 1);
        if (k === 'SUMMARY') cur.summary = v.replace(/\\,/g, ',').replace(/\\n/g, ' ');
        if (k === 'DTSTART') cur.dtstart = v; if (k === 'DTEND') cur.dtend = v;
      }
    }
    const extracted = [];
    for (const item of evs) {
      const title = (item.summary || '(タイトルなし)').trim();
      if (kw.length > 0 && !kw.some(k => title.toLowerCase().includes(k))) continue;
      const sObj = parseIcsDateTime(item.dtstart), eObj = parseIcsDateTime(item.dtend);
      if (!sObj || !eObj || eObj <= sObj) continue;
      const yyyy = sObj.getFullYear(), mm = String(sObj.getMonth() + 1).padStart(2, '0'), dd = String(sObj.getDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`, yearStr = String(yyyy);
      if (yf !== 'all' && yearStr !== yf) continue;
      if (skipDup && appData.years[yearStr] && appData.years[yearStr].shifts.some(s => s.date === dateStr && s.jobName === job.name)) continue;
      let rawH = (eObj - sObj) / 3600000, nightH = calcNightHoursBetween(sObj, eObj);
      if (brk > 0 && rawH >= 6) { rawH = Math.max(0.5, rawH - brk / 60); nightH = Math.min(nightH, rawH); }
      const totalH = Math.round(rawH * 100) / 100, amt = Math.round((Math.max(0, totalH - nightH) * job.wage) + (nightH * job.wage * 1.25));
      extracted.push({ date: dateStr, yearStr, title, jobId: job.id, jobName: job.name, payTiming: job.payTiming || 'next', hours: totalH, isNight: nightH > 0, amount: amt, transportAmount: job.transport || 0 });
    }
    extracted.sort((a, b) => a.date.localeCompare(b.date));
    pendingIcsShifts = extracted; renderIcsPreview(); e.target.value = '';
  };
  reader.readAsText(f, 'UTF-8');
}

function renderIcsPreview() {
  const box = document.getElementById('icsPreviewBox'), sum = document.getElementById('icsPreviewSummary'), list = document.getElementById('icsPreviewList');
  box.style.display = 'block';
  if (pendingIcsShifts.length === 0) {
    sum.textContent = '該当する新しいシフト予定は見つかりませんでした';
    list.innerHTML = '<div style="font-size:11px; color:var(--sub); padding:8px 0;">※形式や重複スキップ設定を見直してください。</div>';
    return;
  }
  const w = pendingIcsShifts.reduce((s, x) => s + x.amount, 0), h = pendingIcsShifts.reduce((s, x) => s + x.hours, 0);
  sum.textContent = `抽出結果：${pendingIcsShifts.length}件（計 ${h.toFixed(1)}h ／ ¥${w.toLocaleString()}）`;
  list.innerHTML = pendingIcsShifts.map(i => `<div class="ics-preview-item"><div><strong>${i.date}</strong> [${i.title}] ${i.isNight ? '(深夜)' : ''}<br><span style="color:var(--sub);">${i.jobName} ・ ${i.hours}時間</span></div><strong style="color:var(--primary);" class="num">¥${i.amount.toLocaleString()}</strong></div>`).join('');
}
function clearIcsPreview() { pendingIcsShifts = []; document.getElementById('icsPreviewBox').style.display = 'none'; }
function commitIcsShifts() {
  if (pendingIcsShifts.length === 0) return;
  let baseId = Date.now();
  pendingIcsShifts.forEach((it, idx) => {
    const isFuture = it.date > todayStr;
    getYearData(it.yearStr).shifts.push({
      id: baseId + idx, date: it.date, jobId: it.jobId, jobName: it.jobName, payTiming: it.payTiming,
      hours: it.hours, isNight: it.isNight, amount: it.amount, transportAmount: it.transportAmount,
      status: isFuture ? 'planned' : 'confirmed'
    });
  });
  Object.keys(appData.years).forEach(y => appData.years[y].shifts.sort((a, b) => b.date.localeCompare(a.date)));
  const cnt = pendingIcsShifts.length, fd = pendingIcsShifts[0].date;
  calYear = +fd.slice(0, 4); calMonth = +fd.slice(5, 7); selectedCalDate = fd;
  document.getElementById('shiftPasteInput').value = ''; clearIcsPreview(); saveData(); alert(`${cnt}件のシフトを一括登録しました！`);
}

function exportICS() {
  const y = appData.selectedYear, yd = getYearData();
  if (yd.shifts.length === 0) return alert('書き出すシフトがありません');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kabenavi//Shift Calendar//JP', 'CALSCALE:GREGORIAN'];
  [...yd.shifts].sort((a, b) => a.date.localeCompare(b.date)).forEach(s => {
    const dc = s.date.replace(/-/g, ''), sh = s.isNight ? 17 : 10, tm = Math.round(s.hours * 60), em = sh * 60 + tm;
    let edc = dc;
    if (em >= 1440) { const [yy, mm, dd] = s.date.split('-').map(Number); const nd = new Date(yy, mm - 1, dd + 1); edc = `${nd.getFullYear()}${String(nd.getMonth() + 1).padStart(2, '0')}${String(nd.getDate()).padStart(2, '0')}`; }
    lines.push('BEGIN:VEVENT', `UID:kabenavi-${s.id}@kabenavi.app`, `DTSTAMP:${dc}T000000Z`, `DTSTART;TZID=Asia/Tokyo:${dc}T${String(sh).padStart(2, '0')}0000`, `DTEND;TZID=Asia/Tokyo:${edc}T${String(Math.floor(em / 60) % 24).padStart(2, '0')}${String(em % 60).padStart(2, '0')}00`, `SUMMARY:バイト（${s.jobName}）`, `DESCRIPTION:勤務時間: ${s.hours}h / 見込給与: ¥${s.amount.toLocaleString()}`, 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8;' })); a.download = `kabenavi_${y}_shifts.ics`; a.click();
}

function setHistoryView(m) {
  historyViewMode = m;
  document.getElementById('viewCalBtn').classList.toggle('active', m === 'calendar');
  document.getElementById('viewListBtn').classList.toggle('active', m === 'list');
  document.getElementById('calendarViewSection').style.display = m === 'calendar' ? 'block' : 'none';
  document.getElementById('listViewSection').style.display = m === 'list' ? 'block' : 'none';
  updateUI();
}
function changeCalMonth(d) {
  calMonth += d; if (calMonth > 12) { calMonth = 1; calYear++; } else if (calMonth < 1) { calMonth = 12; calYear--; }
  const ys = String(calYear); if (appData.years[ys] || ys === '2026' || ys === '2027') { appData.selectedYear = ys; document.getElementById('yearSelect').value = ys; }
  selectedCalDate = `${calYear}-${String(calMonth).padStart(2, '0')}-01`; updateUI();
}
function selectCalDate(ds) { selectedCalDate = ds; renderCalendar(); }
function quickAddForSelectedDate() { document.getElementById('shiftDate').value = selectedCalDate; switchTab('home', document.getElementById('nav-home')); document.getElementById('shiftHours').focus(); }

function renderCalendar() {
  const yd = getYearData(String(calYear)), mp = `${calYear}-${String(calMonth).padStart(2, '0')}`;
  document.getElementById('calMonthTitle').textContent = `${calYear}年 ${calMonth}月`;
  const ms = yd.shifts.filter(s => s.date.startsWith(mp)), dm = {};
  let mH = 0, mW = 0, mT = 0;
  ms.forEach(s => {
    if (!dm[s.date]) dm[s.date] = { wage: 0, hours: 0, shifts: [] };
    dm[s.date].wage += s.amount; dm[s.date].hours += s.hours; dm[s.date].shifts.push(s);
    mH += s.hours; mW += s.amount; mT += (s.transportAmount || 0);
  });
  document.getElementById('calMonthSummary').innerHTML = `<span>今月の勤務：${mH.toFixed(1)}h</span><span>給与 ¥${mW.toLocaleString()}（交通費 ¥${mT.toLocaleString()}）</span>`;
  const fw = new Date(calYear, calMonth - 1, 1).getDay(), dim = new Date(calYear, calMonth, 0).getDate();
  let html = '<div class="cal-cell empty"></div>'.repeat(fw);
  for (let d = 1; d <= dim; d++) {
    const ds = `${mp}-${String(d).padStart(2, '0')}`, dw = (fw + d - 1) % 7, dd = dm[ds];
    const cls = ['cal-cell', dw === 0 ? 'sun' : '', dw === 6 ? 'sat' : '', ds === todayStr ? 'today' : '', dd ? 'has-shift' : '', ds === selectedCalDate ? 'selected' : ''].filter(Boolean).join(' ');
    const b = dd ? `<div class="cal-amount">¥${dd.wage.toLocaleString()}</div><div class="cal-hours">${dd.hours}h</div>` : `<div style="height:22px;"></div>`;
    html += `<div class="${cls}" onclick="selectCalDate('${ds}')"><div class="cal-day-num">${d}</div>${b}</div>`;
  }
  document.getElementById('calendarGrid').innerHTML = html;
  const sp = selectedCalDate.split('-');
  document.getElementById('selectedDateLabel').textContent = `${+sp[0]}年${+sp[1]}月${+sp[2]}日のシフト`;
  const sd = dm[selectedCalDate];
  document.getElementById('selectedDateShifts').innerHTML = !sd ? '<div style="text-align:center; color:var(--sub); font-size:12px; padding:12px 0;">この日のシフト記録はありません</div>'
    : sd.shifts.map(s => renderShiftRowHtml(s, false)).join('');
}

function toggleShiftStatus(id) {
  const yd = getYearData();
  const s = yd.shifts.find(x => x.id === id);
  if (s) {
    s.status = s.status === 'planned' ? 'confirmed' : 'planned';
    saveData();
  }
}

function renderShiftRowHtml(s, showDate = true) {
  const isPlanned = s.status === 'planned';
  const statusBadge = isPlanned ? `<span class="badge-plan">予定</span>` : `<span class="badge-conf">確定</span>`;
  const nightBadge = s.isNight ? `<span style="font-size:10px;background:#E0E7FF;color:#3730A3;padding:2px 6px;border-radius:4px;">深夜</span>` : '';
  return `
    <div class="list-item">
      <div style="flex:1;">
        <div>${showDate ? `<strong>${s.date}</strong> ・ ` : ''}<strong>${s.jobName}</strong> ${statusBadge} ${nightBadge}</div>
        <div style="font-size:11px;color:var(--sub);margin-top:2px;" class="num">${s.hours}h → 給与 <strong>¥${s.amount.toLocaleString()}</strong> ＋ 交通費 ¥${(s.transportAmount || 0).toLocaleString()}</div>
      </div>
      <div style="display:flex; gap:5px;">
        <button class="confirm-btn" onclick="toggleShiftStatus(${s.id})">${isPlanned ? '確定にする' : '予定へ'}</button>
        <button class="del-btn" onclick="deleteShift(${s.id})">削除</button>
      </div>
    </div>
  `;
}

document.querySelectorAll('#siWallButtons .wall-btn').forEach(b => b.addEventListener('click', () => {
  const v = b.dataset.val, cr = document.getElementById('siCustomRow');
  if (v === 'custom') { document.querySelectorAll('#siWallButtons .wall-btn').forEach(x => x.classList.remove('active')); b.classList.add('active'); cr.style.display = 'flex'; }
  else { cr.style.display = 'none'; const yd = getYearData(); yd.siLimit = +v; yd.siMonthlyLimit = Math.floor(+v / 12); saveData(); }
}));
function applySiCustom() { const v = +document.getElementById('siCustomInput').value; if (v > 0) { const yd = getYearData(); yd.siLimit = v; yd.siMonthlyLimit = Math.floor(v / 12); saveData(); } }
document.querySelectorAll('#taxWallButtons .wall-btn').forEach(b => b.addEventListener('click', () => {
  const v = b.dataset.val, cr = document.getElementById('taxCustomRow');
  if (v === 'custom') { document.querySelectorAll('#taxWallButtons .wall-btn').forEach(x => x.classList.remove('active')); b.classList.add('active'); cr.style.display = 'flex'; }
  else { cr.style.display = 'none'; getYearData().taxLimit = +v; saveData(); }
}));
function applyTaxCustom() { const v = +document.getElementById('taxCustomInput').value; if (v > 0) { getYearData().taxLimit = v; saveData(); } }
function updateRules() {
  const yd = getYearData();
  yd.siIncludeTransport = document.getElementById('siIncludeTransportCheck').checked;
  yd.siMonthlyCheck = document.getElementById('siMonthlyCheck').checked;
  const ml = +document.getElementById('siMonthlyLimitInput').value; if (ml > 0) yd.siMonthlyLimit = ml;
  saveData();
}
function saveInitialEarned() {
  const yd = getYearData();
  yd.initialWage = Math.max(0, +document.getElementById('initialWageInput').value || 0);
  yd.initialTransport = Math.max(0, +document.getElementById('initialTransportInput').value || 0);
  saveData(); alert('導入前の累計額を保存しました');
}
function addJob() {
  const n = document.getElementById('newJobName').value.trim(), w = +document.getElementById('newJobWage').value, t = +document.getElementById('newJobTransport').value || 0;
  const pt = document.getElementById('newJobPayTiming').value || 'next';
  if (!n || w <= 0) return alert('バイト先名と時給を入力してください');
  appData.jobs.push({ id: Date.now(), name: n, wage: w, transport: t, payTiming: pt });
  document.getElementById('newJobName').value = ''; document.getElementById('newJobWage').value = ''; document.getElementById('newJobTransport').value = '';
  saveData();
}
function deleteJob(id) {
  if (appData.jobs.length <= 1) return alert('最低1つのバイト先が必要です');
  appData.jobs = appData.jobs.filter(j => j.id !== id); appData.patterns = appData.patterns.filter(p => p.jobId !== id); saveData();
}
function addShift() {
  const date = document.getElementById('shiftDate').value, hours = +document.getElementById('shiftHours').value, isNight = document.getElementById('isNight').checked, withTr = document.getElementById('includeTransport').checked;
  const status = document.getElementById('shiftStatusSelect').value || 'confirmed';
  if (!date || hours <= 0) return alert('日付と勤務時間を入力してください');
  const job = getSelectedJobFromPreset(), amount = Math.round(job.wage * hours * (isNight ? 1.25 : 1)), transportAmount = withTr ? (job.transport || 0) : 0, sy = date.slice(0, 4);
  const yd = getYearData(sy);
  yd.shifts.push({ id: Date.now(), date, jobId: job.id, jobName: job.name, payTiming: job.payTiming || 'next', hours, isNight, amount, transportAmount, status });
  yd.shifts.sort((a, b) => b.date.localeCompare(a.date));
  if (!document.getElementById('jobSelect').value.startsWith('pat:')) { document.getElementById('shiftHours').value = ''; document.getElementById('isNight').checked = false; }
  appData.selectedYear = sy; document.getElementById('yearSelect').value = sy; calYear = +sy; calMonth = +date.slice(5, 7); selectedCalDate = date;
  saveData();
}
function deleteShift(id) { const yd = getYearData(); yd.shifts = yd.shifts.filter(s => s.id !== id); saveData(); }
function resetAllData() {
  if (confirm('すべてのデータを削除して初期化しますか？')) {
    localStorage.removeItem(STORAGE_KEY);
    appData = { selectedYear: '2026', jobs: [{ id: 1, name: 'メインバイト', wage: 1150, transport: 400, payTiming: 'next' }], patterns: [{ id: 101, name: '早番（5h）', jobId: 1, hours: 5, isNight: false }], years: { '2026': createDefaultYearData(), '2027': createDefaultYearData() } };
    saveData(); alert('初期化しました');
  }
}

// 締め日・翌月払い・明細上書き・確定/予定分離を含む完全評価ロジック
function evaluateStatus(yd, targetYearStr = appData.selectedYear) {
  const targetY = Number(targetYearStr);
  const prevYearStr = String(targetY - 1);
  const prevYd = appData.years[prevYearStr];

  const isNextMonthPay = (s) => {
    if (s.payTiming) return s.payTiming === 'next';
    const matchedJob = appData.jobs.find(j => j.id === s.jobId || j.name === s.jobName);
    return matchedJob ? (matchedJob.payTiming === 'next') : true;
  };

  // 月別集計（1月〜12月）
  const rawMonthlyWage = Array(12).fill(0);
  const rawMonthlyTrans = Array(12).fill(0);
  const monthlyHours = Array(12).fill(0);
  let confirmedWage = 0, plannedWage = 0, shiftedOutDecWage = 0, carriedInPrevDecWage = 0;

  yd.shifts.forEach(s => {
    const mIdx = Number(s.date.slice(5, 7)) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      rawMonthlyWage[mIdx] += s.amount;
      rawMonthlyTrans[mIdx] += (s.transportAmount || 0);
      monthlyHours[mIdx] += s.hours;
    }
  });

  // 前年12月勤務・翌月払い分の繰り越し（今年の1月支給分として税金・社保に加算）
  if (prevYd && Array.isArray(prevYd.shifts)) {
    prevYd.shifts.forEach(s => {
      if (s.date.startsWith(`${prevYearStr}-12`) && isNextMonthPay(s)) {
        carriedInPrevDecWage += s.amount;
        if (s.status === 'planned') plannedWage += s.amount;
        else confirmedWage += s.amount;
      }
    });
  }

  // 当年1月〜12月の計算（12月勤務・翌月払い分は翌年扱いに除外）
  yd.shifts.forEach(s => {
    const isDec = s.date.startsWith(`${targetYearStr}-12`);
    if (isDec && isNextMonthPay(s)) {
      shiftedOutDecWage += s.amount;
    } else {
      if (s.status === 'planned') plannedWage += s.amount;
      else confirmedWage += s.amount;
    }
  });

  // 明細上書き補正（monthOverrides）の適用
  const monthlyTax = Array(12).fill(0);
  const monthlySi = Array(12).fill(0);
  let shiftsWageTotal = 0, shiftsTransTotal = 0;

  for (let i = 0; i < 12; i++) {
    const mKey = String(i + 1);
    const ov = yd.monthOverrides && yd.monthOverrides[mKey];
    let w = ov ? ov.wage : rawMonthlyWage[i];
    let t = ov ? ov.transport : rawMonthlyTrans[i];

    // 12月で明細上書きがない場合、翌月払い分を税金・当年見込みから除外
    if (i === 11 && !ov) {
      w = Math.max(0, w - shiftedOutDecWage);
    }
    monthlyTax[i] = w;
    monthlySi[i] = w + (yd.siIncludeTransport ? t : 0);
    shiftsWageTotal += w;
    shiftsTransTotal += t;
  }

  const totalTaxIncome = yd.initialWage + shiftsWageTotal + carriedInPrevDecWage;
  const totalSiIncome = totalTaxIncome + (yd.siIncludeTransport ? (yd.initialTransport + shiftsTransTotal) : 0);

  const overMonths = [];
  if (yd.siMonthlyCheck) {
    monthlySi.forEach((v, i) => { if (v >= yd.siMonthlyLimit) overMonths.push(`${i + 1}月`); });
  }

  const isParentKokuho = yd.parentInsurance === 'kokuho', isWorkplaceSiForced = (yd.studentType !== 'daytime') && yd.work20h;
  const siRemaining = Math.max(0, yd.siLimit - totalSiIncome), isSiOverAnnual = !isParentKokuho && (totalSiIncome >= yd.siLimit), isSiOverMonthly = !isParentKokuho && (overMonths.length > 0);
  const isSiLost = isWorkplaceSiForced || isSiOverAnnual || isSiOverMonthly;
  const taxRemaining = Math.max(0, yd.taxLimit - totalTaxIncome), isTaxOver = totalTaxIncome > yd.taxLimit;

  let selfSocialInsurance = isWorkplaceSiForced ? Math.round(totalTaxIncome * 0.145) : (isSiOverAnnual || isSiOverMonthly) ? Math.round(Math.max(245000, totalTaxIncome * 0.15)) : 0;

  const baseResidentMap = { grade1: 1190000, grade2: 1100000, grade3: 1030000 };
  const baseResidentThreshold = baseResidentMap[yd.regionGrade] || 1190000;
  const isStudent = yd.studentType !== 'non_student';
  const residentTaxThreshold = (isStudent && totalTaxIncome <= 1630000) ? (baseResidentThreshold + 150000) : baseResidentThreshold;

  const selfResidentTax = totalTaxIncome > residentTaxThreshold ? Math.round((totalTaxIncome - residentTaxThreshold) * 0.10 + 5000) : 0;
  const selfIncomeTax = totalTaxIncome > 1780000 ? Math.round((totalTaxIncome - 1780000) * 0.05105) : 0;
  const selfTotalBurden = selfSocialInsurance + selfResidentTax + selfIncomeTax;

  const isCollegeAge = yd.ageGroup === '19_22';
  let lostDeduction = isCollegeAge ? (totalTaxIncome > 1590000 ? Math.round(630000 * Math.min(1, (totalTaxIncome - 1590000) / (1970000 - 1590000))) : 0) : (totalTaxIncome > 1360000 ? 380000 : 0);
  const parentTaxIncrease = Math.round(lostDeduction * yd.parentTaxRate);
  const isAnyDependentLost = isSiLost || (totalTaxIncome > (isCollegeAge ? 1970000 : 1360000));
  const parentAllowanceLoss = isAnyDependentLost ? (yd.parentMonthlyAllowance * 12) : 0;
  const parentTotalBurden = parentTaxIncrease + parentAllowanceLoss;

  const householdNetGain = totalTaxIncome - (selfTotalBurden + parentTotalBurden);
  const safeWallBase = isParentKokuho ? yd.taxLimit : Math.min(yd.siLimit - 1, yd.taxLimit);
  const maxSafeHouseholdNet = safeWallBase - (safeWallBase > residentTaxThreshold ? Math.round((safeWallBase - residentTaxThreshold) * 0.10 + 5000) : 0);
  const isWorkingLossZone = (isSiLost || isTaxOver) && (householdNetGain < maxSafeHouseholdNet);
  const netLossVsWall = isWorkingLossZone ? (maxSafeHouseholdNet - householdNetGain) : 0;
  const recoveryTargetIncome = isWorkingLossZone ? Math.round((maxSafeHouseholdNet + parentTotalBurden - (residentTaxThreshold * 0.10) - 85000) / 0.75) : 0;

  return { totalTaxIncome, totalSiIncome, confirmedWage: yd.initialWage + confirmedWage, plannedWage, shiftedOutDecWage, carriedInPrevDecWage, siRemaining, isParentKokuho, isWorkplaceSiForced, isSiOverAnnual, isSiOverMonthly, isSiLost, overMonths, taxRemaining, isTaxOver, isCollegeAge, isStudent, residentTaxThreshold, monthlySi, monthlyTax, monthlyHours, selfSocialInsurance, selfResidentTax, selfIncomeTax, selfTotalBurden, parentTaxIncrease, parentAllowanceLoss, parentTotalBurden, householdNetGain, isWorkingLossZone, netLossVsWall, recoveryTargetIncome };
}

function exportCSV() {
  const y = appData.selectedYear, yd = getYearData(), st = evaluateStatus(yd);
  const siJ = st.isWorkplaceSiForced ? '勤務先社保加入' : st.isParentKokuho ? '親が国保(扶養壁なし)' : st.isSiOverAnnual ? '扶養外' : st.isSiOverMonthly ? `月収上限超(${st.overMonths.join('・')})` : '扶養内';
  const txJ = !st.isTaxOver ? '扶養内(控除満額)' : (st.isCollegeAge && st.totalTaxIncome <= 1970000) ? '段階減額ゾーン' : '扶養外';
  const rows = [['【年間収入・W扶養＆損得サマリー】'], ['対象年', '社会保険対象収入(円)', '社会保険判定', '税金対象給与(円)', '税金扶養判定', '本人負担(円)', '親負担(円)', '世帯実質手取り(円)'], [`${y}年`, st.totalSiIncome, siJ, st.totalTaxIncome, txJ, st.selfTotalBurden, st.parentTotalBurden, st.householdNetGain], [], ['【シフト履歴明細】'], ['日付', '区分', 'バイト先', '時間(h)', '深夜', '給与(円)', '交通費(円)']];
  [...yd.shifts].sort((a, b) => a.date.localeCompare(b.date)).forEach(s => rows.push([s.date, s.status === 'planned' ? '予定' : '確定', s.jobName, s.hours, s.isNight ? 'あり' : 'なし', s.amount, s.transportAmount || 0]));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8;' })); a.download = `kabenavi_${y}_report.csv`; a.click();
}

function updateUI() {
  const yd = getYearData(), st = evaluateStatus(yd);
  document.getElementById('yearSelect').value = appData.selectedYear;
  document.getElementById('exportYearLabel').textContent = appData.selectedYear;
  document.getElementById('exportIcsYearLabel').textContent = appData.selectedYear;

  document.getElementById('confirmedSplitBadge').textContent = `確定 ¥${st.confirmedWage.toLocaleString()} / 予定 ¥${st.plannedWage.toLocaleString()}`;

  const regL = yd.regionGrade === 'grade1' ? '1級地(23区/政令市)' : yd.regionGrade === 'grade2' ? '2級地(一般市)' : '3級地(町村)';
  const ageL = yd.ageGroup === '19_22' ? '19〜22歳' : yd.ageGroup === '16_18' ? '16〜18歳' : '23歳以上';
  const stuL = yd.studentType === 'daytime' ? '昼間学生' : yd.studentType === 'night_corresp' ? '夜間・通信・休学' : '非学生';
  document.getElementById('activeProfileStrip').innerHTML = `<span class="prof-tag">${regL}</span><span class="prof-tag">${ageL}</span><span class="prof-tag">${stuL}</span><span class="prof-tag">${yd.work20h ? '週20h以上' : '週20h未満'}</span><span class="prof-tag">${yd.parentInsurance === 'shakai' ? '親:健保/共済' : '親:国保'}</span><span class="prof-tag">親税率 ${Math.round(yd.parentTaxRate * 100)}%</span>${yd.parentMonthlyAllowance > 0 ? `<span class="prof-tag">家族手当 ¥${yd.parentMonthlyAllowance.toLocaleString()}/月</span>` : ''}${st.shiftedOutDecWage > 0 ? `<span class="prof-tag" style="background:#EFF6FF;color:#1D4ED8;">12月翌月払 ¥${st.shiftedOutDecWage.toLocaleString()}→翌年枠</span>` : ''}`;

  const siB = document.getElementById('siStatusBox'), siBg = document.getElementById('siStatusBadge'), siD = document.getElementById('siStatusDetail'), trL = yd.siIncludeTransport ? '交通費込' : '交通費除';
  siB.className = 'status-box';
  if (st.isWorkplaceSiForced) { siB.classList.add('ng'); siBg.textContent = '勤務先社保加入'; siD.innerHTML = '昼間学生以外・週20h以上<br>(106万賃金要件撤廃対象)'; }
  else if (st.isParentKokuho) { siB.classList.add('ok'); siBg.textContent = '扶養壁なし(国保)'; siD.innerHTML = '親が国民健康保険のため<br>150万/130万の壁は対象外'; }
  else if (st.isSiOverAnnual) { siB.classList.add('ng'); siBg.textContent = '扶養オーバー'; siD.innerHTML = `+¥${(st.totalSiIncome - yd.siLimit + 1).toLocaleString()} 超過<br>(上限 ¥${yd.siLimit.toLocaleString()})`; }
  else if (st.isSiOverMonthly) { siB.classList.add('warn'); siBg.textContent = '月収上限超え'; siD.innerHTML = `${st.overMonths.join('・')}が月¥${yd.siMonthlyLimit.toLocaleString()}以上`; }
  else if (st.totalSiIncome / yd.siLimit >= 0.85) { siB.classList.add('warn'); siBg.textContent = '残りわずか'; siD.innerHTML = `あと ¥${st.siRemaining.toLocaleString()}<br>(${trL}で判定)`; }
  else { siB.classList.add('ok'); siBg.textContent = '扶養内'; siD.innerHTML = `あと ¥${st.siRemaining.toLocaleString()}<br>(${trL}で判定)`; }

  const txB = document.getElementById('taxStatusBox'), txBg = document.getElementById('taxStatusBadge'), txD = document.getElementById('taxStatusDetail');
  txB.className = 'status-box';
  if (!st.isTaxOver) {
    if (st.totalTaxIncome / yd.taxLimit >= 0.85) { txB.classList.add('warn'); txBg.textContent = '満額ライン目前'; } else { txB.classList.add('ok'); txBg.textContent = '控除満額内'; }
    txD.innerHTML = `あと ¥${st.taxRemaining.toLocaleString()}<br>(支払日基準・交通費除)`;
  } else if (st.isCollegeAge && st.totalTaxIncome <= 1970000) { txB.classList.add('warn'); txBg.textContent = '控除段階減額'; txD.innerHTML = '159万超〜197万ゾーン<br>(親の税金が少しずつ増加)'; }
  else { txB.classList.add('ng'); txBg.textContent = '税金の扶養外'; txD.innerHTML = `${st.isCollegeAge ? '197万円' : '136万円'}を超過<br>(親の扶養控除なし)`; }

  document.getElementById('selfIncomeTaxStatus').textContent = st.totalTaxIncome <= 1780000 ? '本人の所得税(178万)：非課税' : '本人の所得税(178万)：課税対象';
  document.getElementById('selfResidentTaxStatus').textContent = st.totalTaxIncome <= st.residentTaxThreshold ? `住民税(${Math.round(st.residentTaxThreshold / 10000)}万目安)：非課税` : `住民税(${Math.round(st.residentTaxThreshold / 10000)}万目安)：課税超`;

  const sel = document.getElementById('jobSelect'), pv = sel.value;
  let ph = appData.patterns.length > 0 ? `<optgroup label="登録シフトパターン（自動入力）">${appData.patterns.map(p => { const j = appData.jobs.find(x => x.id === p.jobId) || appData.jobs[0]; return `<option value="pat:${p.id}">${p.name}（${j.name}/${p.hours}h${p.isNight ? '/深夜' : ''}）</option>`; }).join('')}</optgroup>` : '';
  ph += `<optgroup label="バイト先（時間を手入力）">${appData.jobs.map(j => `<option value="job:${j.id}">${j.name}（¥${j.wage}）</option>`).join('')}</optgroup>`;
  sel.innerHTML = ph; sel.value = [...sel.options].some(o => o.value === pv) ? pv : `job:${appData.jobs[0].id}`;
  const pjh = appData.jobs.map(j => `<option value="${j.id}">${j.name} (¥${j.wage})</option>`).join('');
  document.getElementById('icsJobSelect').innerHTML = pjh; document.getElementById('newPatJob').innerHTML = pjh;
  const aj = getSelectedJobFromPreset(); document.getElementById('jobTransportPreview').textContent = `¥${(aj.transport || 0).toLocaleString()}`;

  const lb = document.getElementById('lossSummaryBox'), rec = document.getElementById('recoveryBox'), adv = document.getElementById('adviceBox');
  document.getElementById('selfBurdenText').textContent = st.selfTotalBurden > 0 ? `-¥${st.selfTotalBurden.toLocaleString()}` : '¥0 / 年';
  document.getElementById('parentBurdenText').textContent = st.parentTotalBurden > 0 ? `-¥${st.parentTotalBurden.toLocaleString()}` : '¥0 / 年';
  lb.className = 'loss-summary';
  if (st.isWorkingLossZone) {
    lb.classList.add('danger'); document.getElementById('netImpactLabel').textContent = '壁ギリギリ時と比べた世帯の純損失'; document.getElementById('netImpactValue').style.color = '#DC2626'; document.getElementById('netImpactValue').textContent = `-¥${st.netLossVsWall.toLocaleString()} の働き損`;
    const ne = Math.max(0, st.recoveryTargetIncome - st.totalTaxIncome);
    rec.style.display = 'block'; rec.innerHTML = `<strong>損を取り返すライン：年収 ¥${st.recoveryTargetIncome.toLocaleString()}</strong><br>（あと約 ¥${ne.toLocaleString()} ／ 約 ${(ne / aj.wage).toFixed(1)}時間 働くと手取りが逆転します）`;
  } else {
    lb.classList.add('safe'); document.getElementById('netImpactLabel').textContent = '世帯トータルの実質手取り（税・社保引後）'; document.getElementById('netImpactValue').style.color = 'var(--primary)'; document.getElementById('netImpactValue').textContent = `¥${st.householdNetGain.toLocaleString()}`; rec.style.display = 'none';
  }
  adv.className = 'advice-box';
  if (st.isWorkplaceSiForced) { adv.classList.add('alert'); document.getElementById('adviceTitle').textContent = '昼間学生以外×週20時間以上の社会保険加入'; document.getElementById('adviceBody').innerHTML = '昼間部の学生以外は年収に関わらず週20時間以上の勤務で勤務先の社会保険に加入となります。'; }
  else if (st.isWorkingLossZone) { adv.classList.add('alert'); document.getElementById('adviceTitle').textContent = '働き損ゾーン脱出の目安'; document.getElementById('adviceBody').innerHTML = `予定シフトが含まれている場合は「予定」分を削って壁以下に抑えるか、すでに確定している場合は損益分岐点（<strong>年収¥${st.recoveryTargetIncome.toLocaleString()}</strong>）まで稼ぎ切る方が世帯全体で得をします。`; }
  else if (st.isSiLost || st.isTaxOver) { document.getElementById('adviceTitle').textContent = '扶養外でも手取りプラス達成'; document.getElementById('adviceBody').innerHTML = '働き損ゾーンを突破して世帯の手取りはプラスになっています。'; }
  else { document.getElementById('adviceTitle').textContent = '現在のペース判定：順調'; document.getElementById('adviceBody').innerHTML = '現在は社会保険・税金ともに扶養内で安全なペースです。'; }

  const sa = document.getElementById('scholarshipAlertBox');
  if (yd.useScholarship && st.totalTaxIncome > 1360000) { sa.style.display = 'block'; sa.innerHTML = '<strong>【奨学金・授業料減免の注意】</strong> 年収136万円を超えているため、多子世帯の授業料減免や給付型奨学金の扶養人数判定に影響する可能性があります。'; } else sa.style.display = 'none';

  document.getElementById('modeSiBtn').classList.toggle('active', yd.gaugeMode === 'si');
  document.getElementById('modeTaxBtn').classList.toggle('active', yd.gaugeMode === 'tax');
  const isSi = yd.gaugeMode === 'si', bar = document.getElementById('progressBar'), hEl = document.getElementById('remainingHours'), mEl = document.getElementById('remainingMoney');
  document.getElementById('baseJobBadge').textContent = `基準：${aj.name}（時給 ¥${aj.wage.toLocaleString()}）`;
  if (isSi && st.isParentKokuho) {
    bar.style.width = '0%'; hEl.style.color = '#fff'; hEl.textContent = '社保の壁なし'; mEl.textContent = '親が国民健康保険のため制限なし';
    document.getElementById('totalEarnedText').textContent = `社保対象収入：¥${st.totalSiIncome.toLocaleString()}`; document.getElementById('targetText').textContent = '上限：なし';
  } else {
    const cv = isSi ? st.totalSiIncome : st.totalTaxIncome, lv = isSi ? yd.siLimit : yd.taxLimit, rm = Math.max(0, lv - cv), rt = Math.min(100, (cv / lv) * 100);
    document.getElementById('totalEarnedText').textContent = `${isSi ? '社保対象' : '税金対象'}：¥${cv.toLocaleString()}`; document.getElementById('targetText').textContent = `上限：¥${lv.toLocaleString()}`; bar.style.width = rt + '%';
    if ((isSi && cv >= lv) || (!isSi && cv > lv)) { bar.style.background = '#F87171'; hEl.style.color = '#FCA5A5'; hEl.textContent = '上限オーバー'; mEl.textContent = `上限を ¥${(cv - lv).toLocaleString()} 超えています`; }
    else { bar.style.background = rt >= 85 ? '#FBBF24' : '#34D399'; hEl.style.color = '#fff'; hEl.textContent = `約 ${(rm / aj.wage).toFixed(1)} 時間`; mEl.textContent = `残り枠：¥${rm.toLocaleString()}`; }
  }

  const cd = isSi ? st.monthlySi : st.monthlyTax, mm = Math.max(...cd, yd.siMonthlyCheck ? yd.siMonthlyLimit : 10000);
  document.getElementById('monthChart').innerHTML = cd.map((v, i) => `<div class="chart-col"><div class="chart-bar ${isSi && !st.isParentKokuho && yd.siMonthlyCheck && v >= yd.siMonthlyLimit ? 'over-month' : ''}" style="height:${Math.max(4, Math.round((v / mm) * 100))}%;"></div><div class="chart-label">${i + 1}月</div></div>`).join('');
  renderCalendar();

  // 明細上書き一覧
  const ovKeys = Object.keys(yd.monthOverrides || {}).sort((a, b) => Number(a) - Number(b));
  document.getElementById('overrideActiveList').innerHTML = ovKeys.length === 0 ? '' : ovKeys.map(mk => {
    const o = yd.monthOverrides[mk];
    return `<div class="list-item" style="padding:6px 0;"><div><strong>${mk}月確定明細</strong>：給与 ¥${o.wage.toLocaleString()} / 交通費 ¥${o.transport.toLocaleString()}</div><button class="del-btn" onclick="clearMonthOverride('${mk}')">解除</button></div>`;
  }).join('');

  document.getElementById('initialWageInput').value = yd.initialWage || ''; document.getElementById('initialTransportInput').value = yd.initialTransport || '';
  document.getElementById('shiftList').innerHTML = yd.shifts.length === 0 ? '<div style="text-align:center;color:var(--sub);font-size:13px;padding:16px 0;">まだシフト記録がありません</div>' : yd.shifts.map(s => renderShiftRowHtml(s, true)).join('');

  document.getElementById('profRegionSelect').value = yd.regionGrade;
  document.getElementById('profAgeSelect').value = yd.ageGroup; document.getElementById('profStudentSelect').value = yd.studentType; document.getElementById('profWork20hSelect').value = String(yd.work20h); document.getElementById('profParentInsSelect').value = yd.parentInsurance; document.getElementById('parentTaxRateSelect').value = String(yd.parentTaxRate); document.getElementById('parentAllowanceInput').value = yd.parentMonthlyAllowance || ''; document.getElementById('profScholarshipCheck').checked = Boolean(yd.useScholarship);

  const sp = ['1500000', '1300000'].includes(String(yd.siLimit));
  document.querySelectorAll('#siWallButtons .wall-btn').forEach(b => b.classList.toggle('active', sp ? b.dataset.val === String(yd.siLimit) : b.dataset.val === 'custom'));
  document.getElementById('siCustomRow').style.display = sp ? 'none' : 'flex'; if (!sp) document.getElementById('siCustomInput').value = yd.siLimit;
  document.getElementById('siIncludeTransportCheck').checked = yd.siIncludeTransport; document.getElementById('siMonthlyCheck').checked = yd.siMonthlyCheck; document.getElementById('siMonthlyLimitRow').style.display = yd.siMonthlyCheck ? 'flex' : 'none'; document.getElementById('siMonthlyLimitInput').value = yd.siMonthlyLimit;

  const tp = ['1590000', '1360000'].includes(String(yd.taxLimit));
  document.querySelectorAll('#taxWallButtons .wall-btn').forEach(b => b.classList.toggle('active', tp ? b.dataset.val === String(yd.taxLimit) : b.dataset.val === 'custom'));
  document.getElementById('taxCustomRow').style.display = tp ? 'none' : 'flex'; if (!tp) document.getElementById('taxCustomInput').value = yd.taxLimit;

  document.getElementById('patternList').innerHTML = appData.patterns.length === 0 ? '<div style="font-size:12px;color:var(--sub);">まだパターンが登録されていません</div>' : appData.patterns.map(p => { const j = appData.jobs.find(x => x.id === p.jobId) || appData.jobs[0]; return `<div class="list-item"><div><div><strong>${p.name}</strong></div><div style="font-size:12px;color:var(--sub);">${j.name} ／ ${p.hours}時間</div></div><button class="del-btn" onclick="deletePattern(${p.id})">削除</button></div>`; }).join('');
  document.getElementById('jobList').innerHTML = appData.jobs.map(j => `<div class="list-item"><div><div><strong>${j.name}</strong> <span style="font-size:10px;background:#F1F5F9;padding:2px 6px;border-radius:4px;">${j.payTiming === 'same' ? '当月払い' : '翌月払い'}</span></div><div style="font-size:12px;color:var(--sub);" class="num">時給 ¥${j.wage.toLocaleString()} ／ 交通費 ¥${(j.transport || 0).toLocaleString()}/日</div></div><button class="del-btn" onclick="deleteJob(${j.id})">削除</button></div>`).join('');
}

loadMonthOverrideInputs();
updateUI();
