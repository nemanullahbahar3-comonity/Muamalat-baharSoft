// ورځینی معاملات - v2.0 (with Print to PDF)

const STORAGE_KEY = 'muamalat_data_v2';

function getData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { morning: {}, transactions: [] };
    return JSON.parse(raw);
  } catch (e) {
    return { morning: {}, transactions: [] };
  }
}

function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) { console.error('Save failed', e); }
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

const SHAMSI_MONTHS = ['حمل','ثور','جوزا','سرطان','اسد','سنبله','میزان','عقرب','قوس','جدی','دلو','حوت'];
const SHAMSI_DAYS = ['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'];

function gregorianToShamsi(gy, gm, gd) {
  const g_d_m = [0,31,59,90,120,151,181,212,243,273,304,334];
  const gy2 = (gm > 2) ? (gy + 1) : gy;
  let days = 355666 + (365*gy) + Math.floor((gy2+3)/4) - Math.floor((gy2+99)/100)
           + Math.floor((gy2+399)/400) + gd + g_d_m[gm-1];
  let jy = -1595 + Math.floor(33*(days/12053));
  days = days % 12053;
  jy += 4*Math.floor(days/1461);
  days = days % 1461;
  if (days > 365) { jy += Math.floor((days-1)/365); days = (days-1) % 365; }
  const jm = (days < 186) ? (1+Math.floor(days/31)) : (7+Math.floor((days-186)/30));
  const jd = 1 + ((days < 186) ? (days%31) : ((days-186)%30));
  return [jy, jm, jd];
}

function toShamsiStr(date) {
  try {
    const [y,m,d] = date.split('-').map(Number);
    const [jy,jm,jd] = gregorianToShamsi(y,m,d);
    return `${jy}/${String(jm).padStart(2,'0')}/${String(jd).padStart(2,'0')}`;
  } catch (e) { return date; }
}

function shamsiFull() {
  const d = new Date();
  const [jy,jm,jd] = gregorianToShamsi(d.getFullYear(), d.getMonth()+1, d.getDate());
  const dow = d.getDay();
  return `${SHAMSI_DAYS[dow]}، ${jd} ${SHAMSI_MONTHS[jm-1]} ${jy}`;
}

function gregFull() {
  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const d = new Date();
  return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function formatNum(n) {
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function timeNow() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

let toastTimeout;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => t.classList.remove('show'), 2500);
}

let currentTab = 'today';
let deferredInstallPrompt = null;

function updateDateDisplay() {
  document.getElementById('shamsiDate').textContent = shamsiFull();
  document.getElementById('gregDate').textContent = gregFull();
}

function getMorningMoney(date) {
  const data = getData();
  return data.morning[date] || 0;
}

function getTodayTransactions() {
  const data = getData();
  return data.transactions.filter(t => t.date === todayStr());
}

function getAllTransactions() {
  const data = getData();
  return data.transactions.slice().sort((a,b) =>
    (b.date.localeCompare(a.date)) || (a.time.localeCompare(b.time))
  );
}

function calcTotals(list, morning) {
  let income = 0, expense = 0;
  for (const t of list) {
    if (t.type === 'income') income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, final: morning + income - expense };
}

function updateSummary() {
  const morning = getMorningMoney(todayStr());
  const totals = calcTotals(getTodayTransactions(), morning);
  document.getElementById('totalIncome').textContent = '+' + formatNum(totals.income);
  document.getElementById('totalExpense').textContent = '-' + formatNum(totals.expense);
  document.getElementById('finalBalance').textContent = formatNum(totals.final) + ' افغانۍ';
  if (morning > 0) {
    const el = document.getElementById('morningSaved');
    el.textContent = '✓ ثبت شوې: ' + formatNum(morning) + ' افغانۍ';
    el.classList.remove('hidden');
  }
}

function renderTransaction(t) {
  const div = document.createElement('div');
  div.className = 'transaction-item';
  const isIncome = t.type === 'income';
  div.innerHTML = `
    <button class="t-delete" data-id="${t.id}" aria-label="ړنګول">✕</button>
    <div class="t-amount ${isIncome ? 'income' : 'expense'}">${isIncome ? '+' : '-'}${formatNum(t.amount)}</div>
    <div class="t-desc">
      <div class="t-title">${escapeHtml(t.description || 'بې نام')}</div>
      <div class="t-meta">${toShamsiStr(t.date)} | ${t.time}</div>
    </div>
  `;
  div.querySelector('.t-delete').addEventListener('click', () => deleteTransaction(t.id));
  return div;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

function renderToday() {
  const list = getTodayTransactions();
  const container = document.getElementById('todayList');
  const empty = document.getElementById('todayEmpty');
  container.innerHTML = '';
  if (list.length === 0) {
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    list.forEach(t => container.appendChild(renderTransaction(t)));
  }
}

function renderAll() {
  const list = getAllTransactions();
  const container = document.getElementById('allList');
  const empty = document.getElementById('allEmpty');
  container.innerHTML = '';
  if (list.length === 0) {
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    list.forEach(t => container.appendChild(renderTransaction(t)));
  }
}

function deleteTransaction(id) {
  if (!confirm('ایا تاسو ډاډه یاست چې دا معامله ړنګه کړئ؟')) return;
  const data = getData();
  data.transactions = data.transactions.filter(t => t.id !== id);
  saveData(data);
  refresh();
  toast('ړنګه شوه');
}

function refresh() {
  updateSummary();
  if (currentTab === 'today') renderToday();
  else renderAll();
}

function saveMorning() {
  const input = document.getElementById('morningInput');
  const val = parseFloat(input.value);
  if (isNaN(val) || val < 0) {
    toast('مهرباني وکړئ د سهار پیسې ولیکئ');
    return;
  }
  const data = getData();
  data.morning[todayStr()] = val;
  saveData(data);
  input.value = '';
  toast('د سهار پیسې ثبت شوې');
  refresh();
}

function addTransaction() {
  const amountInput = document.getElementById('amountInput');
  const descInput = document.getElementById('descInput');
  const typeInput = document.querySelector('input[name="type"]:checked');

  const amount = parseFloat(amountInput.value);
  if (isNaN(amount) || amount <= 0) {
    toast('مهرباني وکړئ مقدار ولیکئ');
    return;
  }
  const desc = descInput.value.trim() || 'بې نام';
  const type = typeInput ? typeInput.value : 'income';

  const data = getData();
  const id = Date.now() + '-' + Math.random().toString(36).substr(2,5);
  data.transactions.push({
    id, type, amount,
    description: desc,
    time: timeNow(),
    date: todayStr()
  });
  saveData(data);
  amountInput.value = '';
  descInput.value = '';
  toast('معامله ثبت شوه');
  refresh();
}

function setupTabs() {
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      currentTab = tab;
      document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b === btn));
      document.getElementById('todayTab').classList.toggle('hidden', tab !== 'today');
      document.getElementById('allTab').classList.toggle('hidden', tab !== 'all');
      if (tab === 'today') renderToday();
      else renderAll();
    });
  });
}

// ===== REPORT GENERATION (HTML-based, no jsPDF) =====
function buildReportHTML(title, morning, transactions) {
  const today = todayStr();
  const totals = calcTotals(transactions, morning);

  let rows = '';
  if (transactions.length === 0) {
    rows = '<tr><td colspan="5" style="text-align:center;padding:20px;color:#757575;">هیڅ معامله ثبت شوې نه ده</td></tr>';
  } else {
    for (const t of transactions) {
      const isIncome = t.type === 'income';
      const color = isIncome ? '#43A047' : '#E53935';
      const sign = isIncome ? '+' : '-';
      rows += `<tr>
        <td style="padding:8px;border:1px solid #ddd;">${toShamsiStr(t.date)}</td>
        <td style="padding:8px;border:1px solid #ddd;">${t.time}</td>
        <td style="padding:8px;border:1px solid #ddd;">${isIncome ? 'عاید' : 'لګښت'}</td>
        <td style="padding:8px;border:1px solid #ddd;">${escapeHtml(t.description || '')}</td>
        <td style="padding:8px;border:1px solid #ddd;color:${color};font-weight:bold;">${sign}${formatNum(t.amount)}</td>
      </tr>`;
    }
  }

  return `
    <div class="report-doc">
      <div class="report-header">
        <h1 style="color:#1E88E5;text-align:center;margin:0 0 8px 0;font-size:22px;">ورځینی معاملات</h1>
        <h2 style="text-align:center;margin:0 0 16px 0;font-size:18px;color:#1565C0;">${title}</h2>
      </div>

      <div class="report-info">
        <div><strong>میلادي نېټه:</strong> ${today}</div>
        <div><strong>هجري شمسی:</strong> ${toShamsiStr(today)}</div>
        <div><strong>وخت:</strong> ${timeNow()}</div>
      </div>

      <div class="report-summary">
        <div class="rs-row"><span>د سهار پیسې:</span><span>${formatNum(morning)} افغانۍ</span></div>
        <div class="rs-row rs-income"><span>ټول عاید:</span><span>+${formatNum(totals.income)} افغانۍ</span></div>
        <div class="rs-row rs-expense"><span>ټول لګښت:</span><span>-${formatNum(totals.expense)} افغانۍ</span></div>
        <div class="rs-row rs-final"><span>لوی بیلانس:</span><span>${formatNum(totals.final)} افغانۍ</span></div>
      </div>

      <h3 style="color:#1565C0;margin:16px 0 8px 0;">معاملې (${transactions.length}):</h3>
      <table class="report-table">
        <thead>
          <tr>
            <th>شمسی</th>
            <th>وخت</th>
            <th>ډول</th>
            <th>توضیح</th>
            <th>مقدار</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="report-footer">
        <div><strong>د جوړونکي معلومات:</strong></div>
        <div>نعمان الله بهار</div>
        <div>ایمیل: nemanullahbahar3@gmail.com</div>
        <div>واټساپ: 0778425738</div>
      </div>
    </div>
  `;
}

function generateTextReport(title, morning, transactions) {
  // Plain text version for sharing
  const today = todayStr();
  const totals = calcTotals(transactions, morning);
  let txt = `╔════════════════════════════════╗\n`;
  txt += `║   ورځینی معاملات - ${title}   ║\n`;
  txt += `╚════════════════════════════════╝\n\n`;
  txt += `میلادي نېټه: ${today}\n`;
  txt += `هجري شمسی: ${toShamsiStr(today)}\n`;
  txt += `وخت: ${timeNow()}\n\n`;
  txt += `د سهار پیسې: ${formatNum(morning)} افغانۍ\n`;
  txt += `ټول عاید: +${formatNum(totals.income)} افغانۍ\n`;
  txt += `ټول لګښت: -${formatNum(totals.expense)} افغانۍ\n`;
  txt += `لوی بیلانس: ${formatNum(totals.final)} افغانۍ\n\n`;
  txt += `معاملې (${transactions.length}):\n`;
  txt += `─────────────────────────────────\n`;
  if (transactions.length === 0) {
    txt += `هیڅ معامله نشته\n`;
  } else {
    for (const t of transactions) {
      const sign = t.type === 'income' ? '+' : '-';
      txt += `${toShamsiStr(t.date)} ${t.time} - ${t.type === 'income' ? 'عاید' : 'لګښت'}\n`;
      txt += `  ${t.description || ''}: ${sign}${formatNum(t.amount)}\n`;
    }
  }
  txt += `\n─────────────────────────────────\n`;
  txt += `د جوړونکي معلومات:\n`;
  txt += `نعمان الله بهار\n`;
  txt += `ایمیل: nemanullahbahar3@gmail.com\n`;
  txt += `واټساپ: 0778425738\n`;
  return txt;
}

function showReport(title, htmlContent) {
  document.getElementById('reportTitle').textContent = title;
  document.getElementById('reportBody').innerHTML = htmlContent;
  document.getElementById('reportModal').classList.remove('hidden');
}

function generateDailyReport() {
  const morning = getMorningMoney(todayStr());
  const transactions = getTodayTransactions();
  if (transactions.length === 0) {
    if (!confirm('نن هیڅ معامله نشته. ایا غواړئ یوازې د سهار پیسې سره راپور جوړ کړئ؟')) return;
  }
  const html = buildReportHTML('ورځنی راپور', morning, transactions);
  showReport('ورځنی راپور', html);
  currentReportData = { title: 'ورځنی راپور', morning, transactions };
}

function generateOverallReport() {
  const data = getData();
  const transactions = data.transactions;
  const totalMorning = Object.values(data.morning).reduce((a,b) => a+b, 0);
  if (transactions.length === 0 && totalMorning === 0) {
    toast('هیڅ معلومات نشته');
    return;
  }
  const html = buildReportHTML('ټول راپور', totalMorning, transactions);
  showReport('ټول راپور', html);
  currentReportData = { title: 'ټول راپور', morning: totalMorning, transactions };
}

let currentReportData = null;

// ===== Print / Save as PDF =====
function printReport() {
  // Open new window with just the report, then trigger print
  const printWindow = window.open('', '_blank', 'width=800,height=900');
  if (!printWindow) {
    toast('پاپ اپ بلاک شوی. اجازه ورکړئ.');
    return;
  }
  const html = document.getElementById('reportBody').innerHTML;

  printWindow.document.write(`<!DOCTYPE html>
<html lang="ps" dir="rtl">
<head>
<meta charset="UTF-8">
<title>${document.getElementById('reportTitle').textContent}</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: 'Segoe UI', Tahoma, 'DejaVu Sans', sans-serif;
  padding: 20px;
  direction: rtl;
  text-align: right;
  background: white;
  color: #212121;
  line-height: 1.5;
}
.report-doc { max-width: 800px; margin: 0 auto; }
.report-header h1 { color: #1E88E5; text-align: center; font-size: 24px; margin-bottom: 6px; }
.report-header h2 { text-align: center; font-size: 18px; color: #1565C0; margin-bottom: 16px; }
.report-info {
  background: #F5F5F5;
  padding: 12px;
  border-radius: 8px;
  margin-bottom: 16px;
  font-size: 14px;
}
.report-info div { margin: 4px 0; }
.report-summary {
  border: 2px solid #1E88E5;
  border-radius: 10px;
  padding: 12px;
  margin: 16px 0;
  background: #E3F2FD;
}
.rs-row {
  display: flex;
  justify-content: space-between;
  padding: 6px 4px;
  font-size: 15px;
  font-weight: 500;
}
.rs-row span:last-child { font-weight: bold; }
.rs-income { color: #2E7D32; }
.rs-expense { color: #C62828; }
.rs-final {
  border-top: 2px solid #1E88E5;
  padding-top: 8px;
  margin-top: 8px;
  font-size: 18px;
  color: #E65100;
  font-weight: bold;
}
.report-table {
  width: 100%;
  border-collapse: collapse;
  margin: 12px 0;
  font-size: 13px;
}
.report-table thead { background: #1E88E5; color: white; }
.report-table th, .report-table td {
  padding: 8px;
  border: 1px solid #ddd;
  text-align: right;
}
.report-table th { font-weight: bold; }
.report-table tbody tr:nth-child(even) { background: #F5F5F5; }
.report-footer {
  margin-top: 24px;
  padding: 12px;
  background: #F5F5F5;
  border-radius: 8px;
  font-size: 12px;
  color: #555;
  text-align: center;
}
.report-footer div { margin: 3px 0; }
@media print {
  body { padding: 0; }
  .no-print { display: none; }
}
</style>
</head>
<body>
${html}
<div class="no-print" style="text-align:center;margin-top:30px;padding:20px;">
  <button onclick="window.print()" style="padding:12px 24px;background:#1E88E5;color:white;border:none;border-radius:8px;font-size:16px;cursor:pointer;">🖨️ پرنټ / PDF خوندي کړئ</button>
  <p style="margin-top:10px;color:#757575;font-size:13px;">پرنټ مینو کې "Save as PDF" غوره کړئ</p>
</div>
</body>
</html>`);
  printWindow.document.close();
  // Wait for content to load, then auto-open print
  setTimeout(() => {
    printWindow.focus();
    printWindow.print();
  }, 500);
}

// ===== Share as text =====
async function shareReport() {
  if (!currentReportData) return;
  const txt = generateTextReport(currentReportData.title, currentReportData.morning, currentReportData.transactions);
  const today = todayStr();

  if (navigator.share) {
    try {
      await navigator.share({
        title: 'ورځینی معاملات - ' + currentReportData.title,
        text: txt
      });
      toast('شریک شو');
    } catch (e) {
      if (e.name !== 'AbortError') {
        copyToClipboard(txt);
      }
    }
  } else {
    copyToClipboard(txt);
  }
}

function copyToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => toast('کاپي شو! پیسټ کړئ'))
      .catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    toast('کاپي شو');
  } catch (e) {
    toast('کاپي ناکام شو');
  }
  document.body.removeChild(ta);
}

function copyReportText() {
  if (!currentReportData) return;
  const txt = generateTextReport(currentReportData.title, currentReportData.morning, currentReportData.transactions);
  copyToClipboard(txt);
}

function openAbout() { document.getElementById('aboutModal').classList.remove('hidden'); }
function closeAbout() { document.getElementById('aboutModal').classList.add('hidden'); }
function closeReport() { document.getElementById('reportModal').classList.add('hidden'); }

function setupInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const banner = document.getElementById('install-banner');
    if (!localStorage.getItem('install_dismissed')) {
      banner.classList.remove('hidden');
    }
  });

  document.getElementById('install-btn').addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      toast('د نصبولو لپاره د براوزر مینو کې "Add to Home Screen" وکاروئ');
      return;
    }
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') toast('نصب شو!');
    deferredInstallPrompt = null;
    document.getElementById('install-banner').classList.add('hidden');
  });

  document.getElementById('dismiss-btn').addEventListener('click', () => {
    document.getElementById('install-banner').classList.add('hidden');
    localStorage.setItem('install_dismissed', '1');
  });

  window.addEventListener('appinstalled', () => {
    document.getElementById('install-banner').classList.add('hidden');
    toast('🎉 ورځینی معاملات نصب شو!');
  });
}

function init() {
  try {
    updateDateDisplay();
    setupTabs();
    setupInstall();
    refresh();

    document.getElementById('saveMorningBtn').addEventListener('click', saveMorning);
    document.getElementById('addBtn').addEventListener('click', addTransaction);
    document.getElementById('morningInput').addEventListener('keypress', e => { if (e.key === 'Enter') saveMorning(); });
    document.getElementById('amountInput').addEventListener('keypress', e => { if (e.key === 'Enter') document.getElementById('descInput').focus(); });
    document.getElementById('descInput').addEventListener('keypress', e => { if (e.key === 'Enter') addTransaction(); });

    document.getElementById('dailyReportBtn').addEventListener('click', generateDailyReport);
    document.getElementById('overallReportBtn').addEventListener('click', generateOverallReport);
    document.getElementById('aboutBtn').addEventListener('click', openAbout);

    document.getElementById('closeAbout').addEventListener('click', closeAbout);
    document.getElementById('closeReport').addEventListener('click', closeReport);
    document.getElementById('printPdf').addEventListener('click', printReport);
    document.getElementById('sharePdf').addEventListener('click', shareReport);
    document.getElementById('copyText').addEventListener('click', copyReportText);

    document.getElementById('aboutModal').addEventListener('click', e => {
      if (e.target.id === 'aboutModal') closeAbout();
    });
    document.getElementById('reportModal').addEventListener('click', e => {
      if (e.target.id === 'reportModal') closeReport();
    });

    setInterval(updateDateDisplay, 60000);
  } catch (e) {
    console.error('Init error', e);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
