/* سرعت‌یار دیجی‌جو | DIGijoo Speed Booster — نسخهٔ 1.0.0
   ساخته‌شده توسط دیجی‌جو | DIGijoo — https://bioe.ir/digijoo
   © DIGijoo — همهٔ حقوق محفوظ است. */
const DEFAULTS = { trackers: true, prefetch: true, lazy: true, suspendMin: 15, dataSaver: false, suspended: 0 };
const lastActive = new Map();

async function settings() {
  const s = await chrome.storage.local.get(DEFAULTS);
  return { ...DEFAULTS, ...s };
}
async function applyRules() {
  const s = await settings();
  try {
    await chrome.declarativeNetRequest.updateEnabledRulesets(
      s.trackers ? { enableRulesetIds: ['trackers'] } : { disableRulesetIds: ['trackers'] });
  } catch (e) {}
  try {
    const rules = s.dataSaver ? [{
      id: 9001, priority: 2, action: { type: 'block' },
      condition: { urlFilter: '*', resourceTypes: ['image', 'media', 'font'] }
    }] : [];
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [9001], addRules: rules });
  } catch (e) {}
}
async function suspendTab(tab) {
  if (!tab || tab.active || tab.pinned || tab.audible || tab.discarded) return false;
  if (!/^https?:/.test(tab.url || '')) return false;
  try {
    await chrome.tabs.discard(tab.id);
    const s = await settings();
    await chrome.storage.local.set({ suspended: (s.suspended || 0) + 1 });
    return true;
  } catch (e) { return false; }
}
async function autoSuspend() {
  const s = await settings();
  if (!s.suspendMin) return;
  const now = Date.now();
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) {
    if (t.active) { lastActive.set(t.id, now); continue; }
    const since = lastActive.get(t.id) || t.lastAccessed || now;
    if (now - since >= s.suspendMin * 60000) await suspendTab(t);
  }
}
chrome.runtime.onInstalled.addListener(async () => {
  await applyRules();
  chrome.alarms.create('speed-suspend', { periodInMinutes: 1 });
  drawIcon();
});
chrome.runtime.onStartup.addListener(() => {
  applyRules();
  chrome.alarms.create('speed-suspend', { periodInMinutes: 1 });
  drawIcon();
});
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'speed-suspend') autoSuspend(); });
chrome.tabs.onActivated.addListener(({ tabId }) => lastActive.set(tabId, Date.now()));
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local') applyRules(); });

chrome.runtime.onMessage.addListener((m, _s, send) => {
  (async () => {
    if (m.t === 'suspendAll') {
      const tabs = await chrome.tabs.query({});
      let n = 0;
      for (const t of tabs) if (await suspendTab(t)) n++;
      send({ ok: true, n });
    } else if (m.t === 'stats') {
      const tabs = await chrome.tabs.query({});
      let blocked = 0;
      try {
        const matched = await chrome.declarativeNetRequest.getMatchedRules();
        blocked = matched.rulesMatchedInfo.length;
      } catch (e) {}
      const s = await settings();
      send({ ok: true, tabs: tabs.length, discarded: tabs.filter(t => t.discarded).length,
             blocked, suspended: s.suspended || 0 });
    } else send({ ok: false });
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
