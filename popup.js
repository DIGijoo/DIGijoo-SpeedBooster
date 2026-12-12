/* سرعت‌یار دیجی‌جو — رابط popup */
const $ = id => document.getElementById(id);
const fa = n => Number(n || 0).toLocaleString('fa-IR');
const DEFAULTS = { trackers: true, prefetch: true, lazy: true, suspendMin: 15, dataSaver: false };

async function load() {
  const s = { ...DEFAULTS, ...(await chrome.storage.local.get(DEFAULTS)) };
  $('trackers').checked = s.trackers;
  $('prefetch').checked = s.prefetch;
  $('lazy').checked = s.lazy;
  $('dataSaver').checked = s.dataSaver;
  $('suspendMin').value = String(s.suspendMin);
  refreshStats();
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
    $('msg').textContent = '✅ ذخیره شد' + (id === 'dataSaver' ? ' — صفحه‌ها را تازه کنید' : '');
    setTimeout(refreshStats, 600);
  });
});
$('suspendMin').addEventListener('change', async e => {
  await chrome.storage.local.set({ suspendMin: +e.target.value });
  $('msg').textContent = '✅ ذخیره شد';
});
$('suspendAll').addEventListener('click', async () => {
  const r = await chrome.runtime.sendMessage({ t: 'suspendAll' });
  $('msg').textContent = r && r.n ? `💤 ${fa(r.n)} تب خوابانده شد و رم آزاد شد` : 'تب بیکاری برای خواباندن نیست';
  refreshStats();
});
load();
