/* سرعت‌یار دیجی‌جو — پیش‌بارگذاری لینک‌ها و تنبل‌بارگذاری رسانه‌ها */
(async () => {
  let s = { prefetch: true, lazy: true };
  try { s = { ...s, ...(await chrome.storage.local.get(['prefetch', 'lazy'])) }; } catch (e) {}

  if (s.lazy) {
    const lazyfy = root => {
      root.querySelectorAll('img:not([loading])').forEach(img => {
        const r = img.getBoundingClientRect();
        if (r.top > innerHeight) { img.loading = 'lazy'; img.decoding = 'async'; }
      });
      root.querySelectorAll('video').forEach(v => {
        if (!v.autoplay) v.preload = 'none';
      });
      root.querySelectorAll('iframe:not([loading])').forEach(f => { f.loading = 'lazy'; });
    };
    lazyfy(document);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
      if (n.nodeType === 1) lazyfy(n);
    }))).observe(document.documentElement, { childList: true, subtree: true });

    /* ویدیوهای خارج از دید را متوقف کن تا CPU و اینترنت آزاد شود */
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting && e.target.tagName === 'VIDEO' && !e.target.paused && e.target.muted) e.target.pause();
    }), { threshold: 0.05 });
    document.querySelectorAll('video').forEach(v => io.observe(v));
  }

  if (s.prefetch) {
    const done = new Set();
    const prefetch = href => {
      if (!href || done.has(href) || done.size > 30) return;
      try {
        const u = new URL(href, location.href);
        if (u.origin !== location.origin || u.pathname === location.pathname) return;
        done.add(u.href);
        const l = document.createElement('link');
        l.rel = 'prefetch'; l.href = u.href; l.as = 'document';
        document.head.appendChild(l);
      } catch (e) {}
    };
    let timer = null;
    document.addEventListener('mouseover', e => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      clearTimeout(timer);
      timer = setTimeout(() => prefetch(a.href), 90);
    }, { passive: true });
    document.addEventListener('touchstart', e => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (a) prefetch(a.href);
    }, { passive: true });
  }
})();
