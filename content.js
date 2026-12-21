/* سرعت‌یار دیجی‌جو 1.1.0 — پیش‌بارگذاری امن لینک‌ها و تنبل‌بارگذاری رسانه‌ها.
   از document_start اجرا می‌شود تا قبل از بارگذاری عکس‌ها اثر کند و
   تغییر تنظیمات روی صفحه‌های باز هم بدون تازه‌کردن اعمال می‌شود. */
(() => {
  const s = { prefetch: true, lazy: true };
  const DANGER = /(logout|log-out|signout|sign-out|delete|remove|destroy|checkout|wp-admin|\/admin\/|action=(delete|logout))/i;
  const FILE = /\.(zip|rar|7z|pdf|exe|dmg|apk|mp3|mp4|mkv|avi|mov|iso|docx?|xlsx?|pptx?)(\?|#|$)/i;

  /* ---------- تنبل‌بارگذاری ---------- */
  const io = ('IntersectionObserver' in window) ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting && e.target.tagName === 'VIDEO' && !e.target.paused && e.target.muted) e.target.pause();
  }), { threshold: 0.05 }) : null;

  function lazyfy(root) {
    if (!s.lazy || !root || root.nodeType !== 1) return;
    const els = [root, ...root.querySelectorAll('img,video,iframe')];
    for (const el of els) {
      if (el.tagName === 'IMG' && !el.hasAttribute('loading')) {
        const r = el.getBoundingClientRect();
        if (r.top > innerHeight * 1.2) { el.loading = 'lazy'; el.decoding = 'async'; }
      } else if (el.tagName === 'VIDEO') {
        if (!el.autoplay && el.preload !== 'none' && el.readyState === 0) el.preload = 'none';
        if (io && !el.dataset.speedObserved) { el.dataset.speedObserved = '1'; io.observe(el); }
      } else if (el.tagName === 'IFRAME' && !el.hasAttribute('loading')) {
        el.loading = 'lazy';
      }
    }
  }
  let queue = [], queueTimer = null;
  function queueLazy(node) {
    queue.push(node);
    if (queueTimer) return;
    queueTimer = setTimeout(() => {
      queueTimer = null;
      const batch = queue; queue = [];
      batch.forEach(lazyfy);
    }, 250);
  }
  function startLazy() {
    if (document.body) lazyfy(document.body);
  }

  /* ---------- پیش‌بارگذاری امن ---------- */
  const done = new Set();
  function prefetch(href) {
    if (!s.prefetch || !href || done.size >= 30) return;
    let u;
    try { u = new URL(href, location.href); } catch (e) { return; }
    if (done.has(u.href)) return;
    if (DANGER.test(u.pathname + u.search) || FILE.test(u.pathname)) return;
    if (u.origin !== location.origin) {
      /* لینک بیرونی: فقط اتصال را گرم کن، خود صفحه را دانلود نکن */
      done.add(u.href);
      const l = document.createElement('link');
      l.rel = 'preconnect'; l.href = u.origin;
      (document.head || document.documentElement).appendChild(l);
      return;
    }
    if (u.pathname === location.pathname && u.search === location.search) return;
    done.add(u.href);
    const l = document.createElement('link');
    l.rel = 'prefetch'; l.href = u.href;
    (document.head || document.documentElement).appendChild(l);
  }
  let hoverTimer = null;
  document.addEventListener('mouseover', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.hasAttribute('download')) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => prefetch(a.href), 90);
  }, { passive: true });
  document.addEventListener('mouseout', () => clearTimeout(hoverTimer), { passive: true });

  /* ---------- تنظیمات زنده ---------- */
  chrome.storage.local.get(['prefetch', 'lazy']).then(v => {
    Object.assign(s, v);
    if (document.body) lazyfy(document.body);
  }).catch(() => {});
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local') return;
    if (c.prefetch) s.prefetch = !!c.prefetch.newValue;
    if (c.lazy) { s.lazy = !!c.lazy.newValue; if (s.lazy && document.body) lazyfy(document.body); }
  });

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', startLazy, { once: true });
  else startLazy();
  /* مشاهدهٔ تغییرات از همان ابتدا، حتی قبل از ساخته‌شدن body */
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType === 1) queueLazy(n);
  }))).observe(document.documentElement, { childList: true, subtree: true });
})();
