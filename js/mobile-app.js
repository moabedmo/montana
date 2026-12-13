(function () {
  if (/^\/(en\/)?(admin|owner|invoice|crm)/i.test(window.location.pathname)) return;

  // 1. Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  const IS_EN = window.location.pathname.startsWith('/en');
  const PATH = window.location.pathname.toLowerCase();
  const HAS_DEDICATED_BAR = /\/(product|checkout|bundle)/i.test(PATH) || !!document.querySelector('.pd-bottom-bar, .ck-bottom-bar');

  // 2. Native mobile app polish CSS (<= 768px only)
  const style = document.createElement('style');
  style.textContent = `
    @media (max-width: 768px) {
      html, body {
        -webkit-tap-highlight-color: transparent;
        touch-action: manipulation;
        overscroll-behavior-y: contain;
        overflow-x: clip !important;
        max-width: 100% !important;
        width: 100% !important;
      }
      header, .header, .main-nav, footer, .footer, .pd-bottom-bar, .ck-app-shell, .checkout-page {
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
      .main-nav { display: none !important; }
      .header-inner { padding-inline: 12px !important; gap: 8px !important; flex-wrap: nowrap !important; }
      .footer-grid { grid-template-columns: 1fr !important; gap: 20px !important; }
      a:active, button:active {
        transform: scale(0.97);
        transition: transform 0.1s ease;
      }
      ${!HAS_DEDICATED_BAR ? `
      .lux-mobile-sticky { display: none !important; }
      body { padding-bottom: calc(74px + env(safe-area-inset-bottom)) !important; }
      .mchat-fab { bottom: calc(82px + env(safe-area-inset-bottom)) !important; left: 14px !important; }
      ` : ''}
    }

    .mapp-tabbar {
      display: none;
    }
    @media (max-width: 768px) {
      .mapp-tabbar {
        position: fixed;
        bottom: 0; left: 0; right: 0;
        z-index: 9990;
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        align-items: center;
        background: rgba(255, 255, 255, 0.96);
        backdrop-filter: blur(22px);
        -webkit-backdrop-filter: blur(22px);
        border-top: 1px solid rgba(146, 117, 164, 0.18);
        box-shadow: 0 -6px 24px rgba(45, 27, 61, 0.08);
        padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
        font-family: 'Tajawal', sans-serif;
      }
      .mapp-tab {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        text-decoration: none;
        color: #6B5C7A;
        font-size: 10.5px;
        font-weight: 700;
        padding: 4px 2px;
        position: relative;
        transition: color 0.18s ease;
      }
      .mapp-tab i {
        font-size: 18px;
        line-height: 1;
      }
      .mapp-tab.is-active {
        color: #6B4D88;
        font-weight: 800;
      }
      .mapp-tab.is-active::before {
        content: '';
        position: absolute;
        top: -6px;
        width: 24px;
        height: 3px;
        border-radius: 0 0 4px 4px;
        background: linear-gradient(90deg, #9275A4, #D8B559);
      }
      .mapp-tab--offers i {
        color: #B8922E;
      }
      .mapp-tab-badge {
        position: absolute;
        top: 0;
        inset-inline-start: 52%;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;
        border-radius: 10px;
        background: #9275A4;
        color: #fff;
        font-size: 10px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1.5px solid #fff;
      }
    }

    .mapp-install-banner {
      display: none;
    }
    @media (max-width: 768px) {
      .mapp-install-banner.is-visible {
        position: fixed;
        bottom: calc(76px + env(safe-area-inset-bottom));
        left: 12px;
        right: 12px;
        z-index: 9985;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: linear-gradient(135deg, #2D1B3D, #4A3163);
        color: #fff;
        padding: 10px 12px;
        border-radius: 14px;
        box-shadow: 0 10px 28px rgba(45, 27, 61, 0.35);
        border: 1px solid rgba(216, 181, 89, 0.35);
        font-family: 'Tajawal', sans-serif;
      }
      .mapp-install-info {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .mapp-install-info img {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        flex-shrink: 0;
      }
      .mapp-install-info div {
        font-size: 12px;
        line-height: 1.3;
      }
      .mapp-install-info strong {
        display: block;
        font-size: 12.5px;
        color: #F2D785;
      }
      .mapp-install-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .mapp-install-btn {
        background: linear-gradient(135deg, #D8B559, #C9A84C);
        color: #2D1B3D;
        border: none;
        border-radius: 20px;
        padding: 6px 12px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        font-family: inherit;
      }
      .mapp-install-close {
        background: transparent;
        color: rgba(255,255,255,0.7);
        border: none;
        font-size: 16px;
        padding: 4px 6px;
        cursor: pointer;
      }
    }
  `;
  document.head.appendChild(style);

  // 3. Inject 5-tab Native App Bottom Bar (only on non-checkout/non-product pages)
  function initTabBar() {
    if (HAS_DEDICATED_BAR || document.getElementById('mappTabbar')) return;
    const prefix = IS_EN ? '/en' : '';
    const isHome = PATH === '/' || PATH === '/index.html' || PATH === '/en/' || PATH === '/en/index.html';
    const isShop = PATH.includes('category');
    const isTrack = PATH.includes('tracking') || PATH.includes('account');
    const isCart = PATH.includes('checkout');

    const nav = document.createElement('nav');
    nav.id = 'mappTabbar';
    nav.className = 'mapp-tabbar';
    nav.setAttribute('aria-label', IS_EN ? 'App Navigation' : 'التنقل السريع');
    nav.innerHTML = `
      <a href="${prefix || '/'}" class="mapp-tab ${isHome ? 'is-active' : ''}">
        <i class="fas fa-house"></i>
        <span>${IS_EN ? 'Home' : 'الرئيسية'}</span>
      </a>
      <a href="${prefix}/category.html" class="mapp-tab ${isShop ? 'is-active' : ''}">
        <i class="fas fa-grid-2 fas fa-th-large"></i>
        <span>${IS_EN ? 'Shop' : 'المتجر'}</span>
      </a>
      <a href="${prefix || '/'}#routines" class="mapp-tab mapp-tab--offers">
        <i class="fas fa-gift"></i>
        <span>${IS_EN ? 'Offers' : 'العروض'}</span>
      </a>
      <a href="${prefix}/checkout.html" class="mapp-tab ${isCart ? 'is-active' : ''}">
        <i class="fas fa-shopping-bag"></i>
        <span class="mapp-tab-badge" id="mappCartBadge" style="display:none">0</span>
        <span>${IS_EN ? 'Bag' : 'السلة'}</span>
      </a>
      <a href="${prefix}/tracking.html" class="mapp-tab ${isTrack ? 'is-active' : ''}">
        <i class="fas fa-box-open"></i>
        <span>${IS_EN ? 'Orders' : 'طلباتي'}</span>
      </a>
    `;
    document.body.appendChild(nav);

    function syncBadge() {
      const badge = document.getElementById('mappCartBadge');
      if (!badge) return;
      let count = 0;
      try {
        if (window.Cart && typeof window.Cart.getCount === 'function') {
          count = window.Cart.getCount();
        } else {
          const items = JSON.parse(localStorage.getItem('montana_cart') || '[]');
          count = items.reduce((s, i) => s + (Number(i.qty) || 1), 0);
        }
      } catch (_) {}
      badge.textContent = count;
      badge.style.display = count > 0 ? 'flex' : 'none';
    }
    syncBadge();
    window.addEventListener('cart:updated', syncBadge);
    window.addEventListener('storage', syncBadge);
    setInterval(syncBadge, 1500);
  }

  // 4. Native PWA Install Prompt (only when browser offers install and not already standalone)
  let deferredPrompt = null;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (isStandalone || HAS_DEDICATED_BAR) return;
    try { if (localStorage.getItem('mapp_install_dismissed')) return; } catch (_) {}

    if (document.getElementById('mappInstallBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'mappInstallBanner';
    banner.className = 'mapp-install-banner is-visible';
    banner.innerHTML = `
      <div class="mapp-install-info">
        <img src="/images/favicon-192.png" alt="Montaña">
        <div>
          <strong>${IS_EN ? 'Install Montaña App' : 'تثبيت تطبيق مونتانيا'}</strong>
          <span>${IS_EN ? 'Faster shopping & order tracking' : 'تصفح أسرع ومتابعة طلباتك بضغطة'}</span>
        </div>
      </div>
      <div class="mapp-install-actions">
        <button type="button" class="mapp-install-btn" id="mappInstallBtn">${IS_EN ? 'Install' : 'تثبيت'}</button>
        <button type="button" class="mapp-install-close" id="mappInstallClose" aria-label="Close">×</button>
      </div>
    `;
    document.body.appendChild(banner);

    document.getElementById('mappInstallBtn')?.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice.catch(() => {});
      deferredPrompt = null;
      banner.remove();
    });
    document.getElementById('mappInstallClose')?.addEventListener('click', () => {
      try { localStorage.setItem('mapp_install_dismissed', '1'); } catch (_) {}
      banner.remove();
    });
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTabBar);
  } else {
    initTabBar();
  }
})();
