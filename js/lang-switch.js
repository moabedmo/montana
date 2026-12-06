/** Always-visible language toggle (AR ↔ EN) */
(function () {
  function isEnglishSite() {
    return (
      document.documentElement.lang === 'en' ||
      /\/en(\/|$)/.test(location.pathname.replace(/\\/g, '/'))
    );
  }

  function switchHref() {
    const path = location.pathname.replace(/\\/g, '/');
    const search = location.search || '';
    const hash = location.hash || '';
    const segments = path.split('/').filter(Boolean);
    const file = segments[segments.length - 1] || 'index.html';
    const pageName = file.endsWith('.html') ? file : 'index.html';

    if (isEnglishSite()) {
      if (pageName === 'index.html' || path.endsWith('/en') || path.endsWith('/en/')) {
        return '/' + search + hash;
      }
      return '/' + pageName + search + hash;
    }

    if (pageName === 'index.html' || path === '/' || path.endsWith('/')) {
      return '/en/' + search + hash;
    }
    return '/en/' + pageName + search + hash;
  }

  function applyLangToggleLinks() {
    const en = isEnglishSite();
    const href = switchHref();
    const aria = en ? 'Switch to Arabic' : 'Switch to English';
    const shortLabel = en ? 'AR' : 'EN';

    const pageHeaderActions = document.querySelector('.page-header-actions');
    if (pageHeaderActions && !pageHeaderActions.querySelector('.lang-switch')) {
      const btn = document.createElement('a');
      btn.className = 'lang-switch';
      btn.setAttribute('data-locale-toggle', '1');
      btn.setAttribute('href', href);
      btn.setAttribute('aria-label', aria);
      btn.style.cssText = 'display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:999px;border:1px solid rgba(146,117,164,0.35);background:#FAF8F5;color:#2E2537;font-size:12px;font-weight:800;text-decoration:none;';
      btn.innerHTML = `<i class="fas fa-globe" style="color:#9275A4"></i> <span>${shortLabel}</span>`;
      pageHeaderActions.appendChild(btn);
    }

    const headerToggles = document.querySelectorAll('.lang-switch, .lang-switch-action');
    headerToggles.forEach((a) => {
      a.setAttribute('data-locale-toggle', '1');
      a.setAttribute('href', href);
      a.setAttribute('aria-label', aria);
      const lbl = a.querySelector('span');
      if (lbl && (lbl.textContent.trim() === 'EN' || lbl.textContent.trim() === 'AR')) {
        lbl.textContent = shortLabel;
      }
    });

    let floater = document.querySelector('.floating-lang-btn');
    if (headerToggles.length > 0) {
      if (floater) floater.remove();
      return;
    }

    if (!floater) {
      floater = document.createElement('a');
      floater.className = 'floating-lang-btn';
      floater.innerHTML = `<i class="fas fa-globe"></i> <span>${shortLabel}</span>`;
      document.body.appendChild(floater);
    }
    floater.setAttribute('data-locale-toggle', '1');
    floater.setAttribute('href', href);
    floater.setAttribute('aria-label', aria);
  }

  function boot() {
    applyLangToggleLinks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  window.addEventListener('load', boot);
})();
