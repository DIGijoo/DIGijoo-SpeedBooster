/* سرعت‌یار دیجی‌جو | DIGijoo Speed Booster — نسخهٔ 1.1.0
   ساخته‌شده توسط دیجی‌جو | DIGijoo — https://bioe.ir/digijoo
   © DIGijoo — همهٔ حقوق محفوظ است.
   نکته: این افزونه سرعت اینترنت را بیشتر نمی‌کند؛ بار اضافی صفحه و رم را کم می‌کند. */
const DEFAULTS = { trackers: true, prefetch: true, lazy: true, suspendMin: 15,
  dataSaver: false, suspended: 0, whitelist: [], blockedTotal: 0, blockedCheckedAt: 0 };
const lastActive = new Map();
let applyQueue = Promise.resolve();

async function settings() {
  const s = await chrome.storage.local.get(DEFAULTS);
  return { ...DEFAULTS, ...s, whitelist: Array.isArray(s.whitelist) ? s.whitelist : [] };
}
const hostOf = url => { try { return new URL(url).hostname; } catch (e) { return ''; } };
const whitelisted = (host, list) => !!host && list.some(h => host === h || host.endsWith('.' + h));

/* قوانین پویا: حالت کم‌مصرف + لیست سفید سایت‌ها (allowAllRequests با اولویت بالاتر) */
function applyRules() {
  applyQueue = applyQueue.then(async () => {
    const s = await settings();
    try {
      await chrome.declarativeNetRequest.updateEnabledRulesets(
        s.trackers ? { enableRulesetIds: ['trackers'] } : { disableRulesetIds: ['trackers'] });
    } catch (e) {}
    try {
      const rules = [];
      if (s.dataSaver) rules.push({
        id: 9001, priority: 2, action: { type: 'block' },
        condition: { urlFilter: '*', resourceTypes: ['image', 'media', 'font'],
          excludedInitiatorDomains: [chrome.runtime.id] }
      });
      s.whitelist.slice(0, 100).forEach((host, i) => rules.push({
        id: 9100 + i, priority: 10, action: { type: 'allowAllRequests' },
        condition: { urlFilter: '||' + host + '^', resourceTypes: ['main_frame', 'sub_frame'] }
      }));
      const existing = await chrome.declarativeNetRequest.getDynamicRules();
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: existing.map(r => r.id), addRules: rules });
    } catch (e) {}
  }).catch(() => {});
  return applyQueue;
}

/* شمارندهٔ تجمعی ردیاب‌های مسدودشده.
   getMatchedRules فقط ۵ دقیقهٔ اخیر را برمی‌گرداند، پس هر دقیقه جمعش می‌زنیم. */
async function countBlocked() {
  try {
    const s = await settings();
    const since = s.blockedCheckedAt || (Date.now() - 5 * 60000);
    const matched = await chrome.declarativeNetRequest.getMatchedRules({ minTimeStamp: since });
    const fresh = matched.rulesMatchedInfo.filter(r => r.timeStamp > since);
    if (fresh.length || !s.blockedCheckedAt) {
      await chrome.storage.local.set({
        blockedTotal: (s.blockedTotal || 0) + fresh.length,
        blockedCheckedAt: Date.now()
      });
    }
  } catch (e) {}
}

async function suspendTab(tab, whitelist, manual) {
  if (!tab || tab.active || tab.pinned || tab.audible || tab.discarded) return false;
  if (tab.status === 'loading') return false; /* تب در حال بارگذاری را نخوابان */
  if (!/^https?:/.test(tab.url || '')) return false;
  if (!manual && whitelisted(hostOf(tab.url), whitelist)) return false;
  try { await chrome.tabs.discard(tab.id); return true; } catch (e) { return false; }
}
async function bumpSuspended(n) {
  if (!n) return;
  const s = await settings();
  await chrome.storage.local.set({ suspended: (s.suspended || 0) + n });
}
async function autoSuspend() {
  const s = await settings();
  countBlocked();
  if (!s.suspendMin) return;
  const now = Date.now();
  const tabs = await chrome.tabs.query({});
  let n = 0;
  for (const t of tabs) {
    if (t.active) { lastActive.set(t.id, now); continue; }
    const since = lastActive.get(t.id) || t.lastAccessed || now;
    if (now - since >= s.suspendMin * 60000 && await suspendTab(t, s.whitelist, false)) n++;
  }
  await bumpSuspended(n);
}

async function ensureAlarm() {
  const a = await chrome.alarms.get('speed-suspend');
  if (!a) chrome.alarms.create('speed-suspend', { periodInMinutes: 1 });
}
chrome.runtime.onInstalled.addListener(async d => {
  if (d.reason === 'install') {
    const s = await chrome.storage.local.get('installedAt');
    if (!s.installedAt) await chrome.storage.local.set({ installedAt: Date.now() });
  }
  await applyRules(); ensureAlarm(); drawIcon();
});
chrome.runtime.onStartup.addListener(() => { applyRules(); ensureAlarm(); drawIcon(); });
ensureAlarm();
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'speed-suspend') autoSuspend(); });
chrome.tabs.onActivated.addListener(({ tabId }) => lastActive.set(tabId, Date.now()));
chrome.tabs.onRemoved.addListener(tabId => lastActive.delete(tabId));
chrome.storage.onChanged.addListener((c, area) => {
  if (area !== 'local') return;
  if (c.trackers || c.dataSaver || c.whitelist) applyRules();
});

chrome.runtime.onMessage.addListener((m, _s, send) => {
  (async () => {
    try {
      if (m.t === 'suspendAll') {
        const s = await settings();
        const tabs = await chrome.tabs.query({});
        let n = 0;
        for (const t of tabs) if (await suspendTab(t, s.whitelist, true)) n++;
        await bumpSuspended(n);
        send({ ok: true, n });
      } else if (m.t === 'wakeAll') {
        const tabs = await chrome.tabs.query({ discarded: true });
        let n = 0;
        for (const t of tabs) { try { await chrome.tabs.reload(t.id); n++; } catch (e) {} }
        send({ ok: true, n });
      } else if (m.t === 'stats') {
        await countBlocked();
        const tabs = await chrome.tabs.query({});
        const s = await settings();
        send({ ok: true, tabs: tabs.length, discarded: tabs.filter(t => t.discarded).length,
               blocked: s.blockedTotal || 0, suspended: s.suspended || 0 });
      } else send({ ok: false });
    } catch (e) { send({ ok: false, error: String(e && e.message || e) }); }
  })();
  return true;
});

async function drawIcon() {
  try {
    const imageData = {};
    for (const s of [16, 32, 48, 128]) {
      const c = new OffscreenCanvas(s, s), x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, '#12525a'); g.addColorStop(1, '#082b31');
      x.beginPath(); x.roundRect(0, 0, s, s, s * 0.24); x.fillStyle = g; x.fill();
      x.fillStyle = '#ffb454';
      x.beginPath();
      x.moveTo(s * 0.56, s * 0.10); x.lineTo(s * 0.28, s * 0.56); x.lineTo(s * 0.46, s * 0.56);
      x.lineTo(s * 0.40, s * 0.90); x.lineTo(s * 0.74, s * 0.42); x.lineTo(s * 0.55, s * 0.42);
      x.closePath(); x.fill();
      imageData[s] = x.getImageData(0, 0, s, s);
    }
    await chrome.action.setIcon({ imageData });
  } catch (e) {}
}
drawIcon();
