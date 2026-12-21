/* سرعت‌یار دیجی‌جو 1.1.0 — رابط popup */
const $ = id => document.getElementById(id);
const fa = n => Number(n || 0).toLocaleString('fa-IR');
const DEFAULTS = { trackers: true, prefetch: true, lazy: true, suspendMin: 15, dataSaver: false, whitelist: [] };
let siteHost = '';

async function load() {
  const s = { ...DEFAULTS, ...(await chrome.storage.local.get(DEFAULTS)) };
  $('trackers').checked = s.trackers;
  $('prefetch').checked = s.prefetch;
  $('lazy').checked = s.lazy;
  $('dataSaver').checked = s.dataSaver;
  const mins = ['0', '5', '15', '30', '60'];
  $('suspendMin').value = mins.includes(String(s.suspendMin)) ? String(s.suspendMin) : '15';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    siteHost = tab && /^https?:/.test(tab.url || '') ? new URL(tab.url).hostname : '';
  } catch (e) {}
  $('siteHost').textContent = siteHost || 'این صفحه قابل تنظیم نیست';
  const wl = Array.isArray(s.whitelist) ? s.whitelist : [];
  $('whitelistSite').checked = !!siteHost && wl.some(h => siteHost === h || siteHost.endsWith('.' + h));
  $('whitelistSite').disabled = !siteHost;

  refreshStats();
  donateBanner();
}
async function refreshStats() {
  try {
    const r = await chrome.runtime.sendMessage({ t: 'stats' });
    if (r && r.ok) {
      $('stTabs').textContent = fa(r.tabs);
      $('stDiscarded').textContent = fa(r.discarded);
      $('stBlocked').textContent = fa(r.blocked);
    }
  } catch (e) {}
}
['trackers', 'prefetch', 'lazy', 'dataSaver'].forEach(id => {
  $(id).addEventListener('change', async e => {
    await chrome.storage.local.set({ [id]: e.target.checked });
    $('msg').textContent = '✅ ذخیره شد' +
      (id === 'dataSaver' || id === 'trackers' ? ' — برای اثر کامل صفحه‌ها را تازه کنید' : '');
    setTimeout(refreshStats, 600);
  });
});
$('suspendMin').addEventListener('change', async e => {
  await chrome.storage.local.set({ suspendMin: +e.target.value });
  $('msg').textContent = '✅ ذخیره شد';
});
$('whitelistSite').addEventListener('change', async e => {
  if (!siteHost) return;
  const s = await chrome.storage.local.get({ whitelist: [] });
  let wl = Array.isArray(s.whitelist) ? s.whitelist : [];
  wl = e.target.checked ? [...new Set([...wl, siteHost])] : wl.filter(h => h !== siteHost);
  await chrome.storage.local.set({ whitelist: wl.slice(0, 100) });
  $('msg').textContent = e.target.checked
    ? '✅ ' + siteHost + ' در لیست سفید قرار گرفت — صفحه را تازه کنید'
    : '✅ ' + siteHost + ' از لیست سفید برداشته شد';
});
$('suspendAll').addEventListener('click', async () => {
  try {
    const r = await chrome.runtime.sendMessage({ t: 'suspendAll' });
    $('msg').textContent = r && r.n ? `💤 ${fa(r.n)} تب خوابانده شد و رم آزاد شد` : 'تب بیکاری برای خواباندن نیست';
  } catch (e) { $('msg').textContent = '⚠️ انجام نشد؛ دوباره تلاش کنید'; }
  refreshStats();
});
$('wakeAll').addEventListener('click', async () => {
  try {
    const r = await chrome.runtime.sendMessage({ t: 'wakeAll' });
    $('msg').textContent = r && r.n ? `☀️ ${fa(r.n)} تب بیدار شد` : 'تب خوابیده‌ای نیست';
  } catch (e) { $('msg').textContent = '⚠️ انجام نشد؛ دوباره تلاش کنید'; }
  setTimeout(refreshStats, 800);
});

/* پیام حمایت فقط بعد از ۷ و ۳۰ روز، هر کدام یک بار */
async function donateBanner() {
  const m = await chrome.storage.local.get(['installedAt', 'donate7', 'donate30']);
  if (!m.installedAt) return;
  const age = Date.now() - m.installedAt, DAY = 864e5;
  let text = null, key = null;
  if (age >= 30 * DAY && !m.donate30) { text = 'یک ماهه از سرعت‌یار دیجی‌جو استفاده می‌کنید ❤️'; key = 'donate30'; }
  else if (age >= 7 * DAY && !m.donate7) { text = 'یک هفته‌ست از سرعت‌یار دیجی‌جو استفاده می‌کنید ❤️'; key = 'donate7'; }
  if (!text) return;
  $('donateText').textContent = text;
  $('donateBanner').hidden = false;
  $('donateClose').addEventListener('click', async () => {
    $('donateBanner').hidden = true;
    const upd = { [key]: true };
    if (key === 'donate30') upd.donate7 = true;
    await chrome.storage.local.set(upd);
  });
}
load();
