// lib/accounting.js — Monthly Accounting & Month-End Closing (Bosta, Meta Ads, Jumia, Amazon, Pharmacy)
const { createClient } = require('@supabase/supabase-js');
const { getMetaAccountInsightsRange } = require('./marketingBrain');
const { listJumiaOrders } = require('./jumiaClient');
const { listAmazonOrders } = require('./amazonClient');
const { tgApi } = require('./telegramApi');

const SB_URL = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
const SB_ANON = process.env.SUPABASE_ANON_KEY
  || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrcnlleXFyaXRoaWthYndpZG92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3MzY1ODcsImV4cCI6MjA5NzMxMjU4N30.kNfHPxV4fq67cOF8uFsTrLOxPYcLcmmDO3ScIHzI9Uo';
const SB_SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE || '';

function getSb(bearerToken = '') {
  if (SB_SERVICE) return createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
  if (bearerToken) return createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: `Bearer ${bearerToken}` } } });
  return createClient(SB_URL, SB_ANON);
}

/** Cairo UTC+2 month boundaries for 'YYYY-MM' (defaults to current Cairo month). */
function getMonthBounds(yearMonth = '') {
  let y, m;
  if (yearMonth && /^\d{4}-\d{2}$/.test(yearMonth)) {
    const [yy, mm] = yearMonth.split('-').map(Number);
    y = yy;
    m = mm - 1;
  } else {
    const cairo = new Date(Date.now() + 2 * 60 * 60 * 1000);
    y = cairo.getUTCFullYear();
    m = cairo.getUTCMonth();
  }
  const startUtc = Date.UTC(y, m, 1, 0, 0, 0) - 2 * 60 * 60 * 1000;
  const endUtc = Date.UTC(y, m + 1, 1, 0, 0, 0) - 2 * 60 * 60 * 1000;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
  return {
    month: ym,
    sinceDate: `${ym}-01`,
    untilDate: `${ym}-${String(lastDay).padStart(2, '0')}`,
    fromIso: new Date(startUtc).toISOString(),
    toIso: new Date(endUtc).toISOString(),
  };
}

async function readAccountingStore(sb) {
  try {
    const { data } = await sb.from('site_settings').select('value').eq('key', 'accounting_months').maybeSingle();
    if (data?.value) {
      return typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
    }
  } catch { /* ignore */ }
  return {};
}

async function writeAccountingStore(sb, store) {
  const { error } = await sb.from('site_settings').upsert({
    key: 'accounting_months',
    value: JSON.stringify(store),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message || 'Failed to save accounting_months');
}

function defaultManualExpenses() {
  return {
    metaAdsManual: null, // null = use auto Meta spend; number = override/manual
    tiktokAds: 0,
    googleAds: 0,
    bostaShippingCost: 0,
    cogs: 0,
    packaging: 0,
    salaries: 0,
    otherExpenses: 0,
    jumiaCommissionPct: 0,
    amazonCommissionPct: 0,
    notes: '',
  };
}

async function fetchBostaAndStoreMonth(sb, bounds) {
  const { data: orders, error } = await sb
    .from('orders')
    .select('id, order_number, total, status, bosta_delivery_id, created_at')
    .gte('created_at', bounds.fromIso)
    .lt('created_at', bounds.toIso)
    .limit(5000);
  if (error) throw new Error(error.message);

  let sentToBostaCount = 0;
  let deliveredCount = 0;
  let deliveredAmount = 0;
  let returnedCount = 0;
  let returnedAmount = 0;
  let inTransitCount = 0;
  let inTransitAmount = 0;
  let cancelledCount = 0;
  let pendingCount = 0;
  let pendingAmount = 0;

  for (const o of (orders || [])) {
    const st = String(o.status || '').toLowerCase();
    const amt = Number(o.total || 0);
    if (o.bosta_delivery_id || ['shipped', 'delivered', 'returned'].includes(st)) {
      sentToBostaCount++;
    }
    if (st === 'delivered') {
      deliveredCount++;
      deliveredAmount += amt;
    } else if (st === 'returned') {
      returnedCount++;
      returnedAmount += amt;
    } else if (st === 'shipped') {
      inTransitCount++;
      inTransitAmount += amt;
    } else if (st === 'cancelled') {
      cancelledCount++;
    } else {
      pendingCount++;
      pendingAmount += amt;
    }
  }

  // Bosta bank payouts recorded during this month
  let payoutsTotal = 0;
  let payoutsCount = 0;
  try {
    const { data: finRow } = await sb.from('site_settings').select('value').eq('key', 'bosta_finance_records').maybeSingle();
    const fin = finRow?.value ? (typeof finRow.value === 'string' ? JSON.parse(finRow.value) : finRow.value) : {};
    for (const p of (fin.payouts || [])) {
      if (p.createdAt && p.createdAt >= bounds.fromIso && p.createdAt < bounds.toIso) {
        payoutsTotal += Number(p.amount || 0);
        payoutsCount++;
      }
    }
  } catch { /* ignore */ }

  return {
    totalOrders: (orders || []).length,
    sentToBostaCount,
    deliveredCount,
    deliveredAmount: Math.round(deliveredAmount),
    returnedCount,
    returnedAmount: Math.round(returnedAmount),
    inTransitCount,
    inTransitAmount: Math.round(inTransitAmount),
    cancelledCount,
    pendingCount,
    pendingAmount: Math.round(pendingAmount),
    payoutsCount,
    payoutsTotal: Math.round(payoutsTotal),
  };
}

async function fetchJumiaMonth(bounds) {
  try {
    const res = await listJumiaOrders({ createdAfter: bounds.fromIso, createdBefore: bounds.toIso, size: 100 });
    const orders = (res.orders || []).filter((o) => {
      const dt = o.created_at || o.createdAt || o.raw?.createdAt;
      if (!dt) return true;
      const t = new Date(dt).toISOString();
      return t >= bounds.fromIso && t < bounds.toIso;
    });
    let deliveredCount = 0;
    let deliveredAmount = 0;
    let returnedOrCancelledCount = 0;
    let pendingCount = 0;
    for (const o of orders) {
      const st = String(o.status || '').toLowerCase();
      const amt = Number(o.total ?? o.raw?.totalAmountLocal?.value ?? o.raw?.grandTotal ?? 0);
      if (/(delivered|completed|shipped)/i.test(st)) {
        deliveredCount++;
        deliveredAmount += amt;
      } else if (/(return|cancel|fail)/i.test(st)) {
        returnedOrCancelledCount++;
      } else {
        pendingCount++;
      }
    }
    return {
      connected: true,
      totalOrders: orders.length,
      deliveredCount,
      deliveredAmount: Math.round(deliveredAmount),
      returnedOrCancelledCount,
      pendingCount,
    };
  } catch (e) {
    return { connected: false, error: e.message, totalOrders: 0, deliveredCount: 0, deliveredAmount: 0, returnedOrCancelledCount: 0, pendingCount: 0 };
  }
}

async function fetchAmazonMonth(bounds) {
  try {
    const res = await listAmazonOrders({ createdAfter: bounds.fromIso, maxResults: 100 });
    const orders = (res.orders || []).filter((o) => {
      if (!o.created_at) return true;
      const t = new Date(o.created_at).toISOString();
      return t >= bounds.fromIso && t < bounds.toIso;
    });
    let shippedCount = 0;
    let shippedAmount = 0;
    let cancelledCount = 0;
    let pendingCount = 0;
    for (const o of orders) {
      const st = String(o.status || '').toLowerCase();
      const amt = Number(o.total || 0);
      if (st === 'shipped') {
        shippedCount++;
        shippedAmount += amt;
      } else if (st === 'canceled' || st === 'cancelled') {
        cancelledCount++;
      } else {
        pendingCount++;
      }
    }
    return {
      connected: true,
      totalOrders: orders.length,
      shippedCount,
      shippedAmount: Math.round(shippedAmount),
      cancelledCount,
      pendingCount,
    };
  } catch (e) {
    return { connected: false, error: e.message, totalOrders: 0, shippedCount: 0, shippedAmount: 0, cancelledCount: 0, pendingCount: 0 };
  }
}

async function fetchPharmacyMonth(sb, bounds) {
  try {
    const { data } = await sb
      .from('crm_pharmacy_invoices')
      .select('total, amount_paid, status')
      .gte('invoice_date', bounds.sinceDate)
      .lte('invoice_date', bounds.untilDate)
      .neq('status', 'cancelled');
    const rows = data || [];
    return {
      invoicesCount: rows.length,
      total: Math.round(rows.reduce((s, r) => s + Number(r.total || 0), 0)),
      paid: Math.round(rows.reduce((s, r) => s + Number(r.amount_paid || 0), 0)),
    };
  } catch {
    return { invoicesCount: 0, total: 0, paid: 0 };
  }
}

function computeTotals(autoData, manual) {
  const metaSpend = manual.metaAdsManual != null && manual.metaAdsManual !== ''
    ? Number(manual.metaAdsManual || 0)
    : Number(autoData.metaAds?.spend || 0);
  const totalAds = metaSpend + Number(manual.tiktokAds || 0) + Number(manual.googleAds || 0);

  const jumiaNet = Math.round(autoData.jumia.deliveredAmount * (1 - (Number(manual.jumiaCommissionPct || 0) / 100)));
  const amazonNet = Math.round(autoData.amazon.shippedAmount * (1 - (Number(manual.amazonCommissionPct || 0) / 100)));

  const grossDeliveredRevenue =
    Number(autoData.bosta.deliveredAmount || 0)
    + Number(autoData.jumia.deliveredAmount || 0)
    + Number(autoData.amazon.shippedAmount || 0)
    + Number(autoData.pharmacy.total || 0);

  const netSalesAfterMarketplaces =
    Number(autoData.bosta.deliveredAmount || 0)
    + jumiaNet
    + amazonNet
    + Number(autoData.pharmacy.total || 0);

  const totalOperatingExpenses =
    totalAds
    + Number(manual.bostaShippingCost || 0)
    + Number(manual.cogs || 0)
    + Number(manual.packaging || 0)
    + Number(manual.salaries || 0)
    + Number(manual.otherExpenses || 0);

  const netProfit = Math.round(netSalesAfterMarketplaces - totalOperatingExpenses);
  const roas = totalAds > 0 ? Number((grossDeliveredRevenue / totalAds).toFixed(2)) : 0;

  return {
    metaSpend: Math.round(metaSpend),
    totalAds: Math.round(totalAds),
    jumiaNet,
    amazonNet,
    grossDeliveredRevenue: Math.round(grossDeliveredRevenue),
    netSalesAfterMarketplaces: Math.round(netSalesAfterMarketplaces),
    totalOperatingExpenses: Math.round(totalOperatingExpenses),
    netProfit,
    roas,
  };
}

async function getMonthlyAccountingSummary(yearMonth = '', bearerToken = '') {
  const bounds = getMonthBounds(yearMonth);
  const sb = getSb(bearerToken);
  const store = await readAccountingStore(sb);
  const saved = store[bounds.month] || {};
  const manual = { ...defaultManualExpenses(), ...(saved.expenses || {}) };

  const [bostaRes, metaRes, jumiaRes, amazonRes, pharmRes] = await Promise.allSettled([
    fetchBostaAndStoreMonth(sb, bounds),
    getMetaAccountInsightsRange(bounds.sinceDate, bounds.untilDate, bearerToken),
    fetchJumiaMonth(bounds),
    fetchAmazonMonth(bounds),
    fetchPharmacyMonth(sb, bounds),
  ]);

  const autoData = {
    bosta: bostaRes.status === 'fulfilled' ? bostaRes.value : { totalOrders: 0, sentToBostaCount: 0, deliveredCount: 0, deliveredAmount: 0, returnedCount: 0, returnedAmount: 0, inTransitCount: 0, inTransitAmount: 0, cancelledCount: 0, pendingCount: 0, pendingAmount: 0, payoutsCount: 0, payoutsTotal: 0 },
    metaAds: metaRes.status === 'fulfilled' ? metaRes.value : { connected: false, spend: 0 },
    jumia: jumiaRes.status === 'fulfilled' ? jumiaRes.value : { connected: false, totalOrders: 0, deliveredCount: 0, deliveredAmount: 0, returnedOrCancelledCount: 0, pendingCount: 0 },
    amazon: amazonRes.status === 'fulfilled' ? amazonRes.value : { connected: false, totalOrders: 0, shippedCount: 0, shippedAmount: 0, cancelledCount: 0, pendingCount: 0 },
    pharmacy: pharmRes.status === 'fulfilled' ? pharmRes.value : { invoicesCount: 0, total: 0, paid: 0 },
  };

  const totals = computeTotals(autoData, manual);

  return {
    ok: true,
    month: bounds.month,
    period: { sinceDate: bounds.sinceDate, untilDate: bounds.untilDate },
    closed: !!saved.closed,
    closedAt: saved.closedAt || null,
    closedSnapshot: saved.closedSnapshot || null,
    autoData,
    expenses: manual,
    totals,
  };
}

async function saveMonthlyAccountingExpenses(yearMonth, expensesPatch = {}, bearerToken = '') {
  const bounds = getMonthBounds(yearMonth);
  const sb = getSb(bearerToken);
  const store = await readAccountingStore(sb);
  const existing = store[bounds.month] || {};
  if (existing.closed) {
    throw new Error('هذا الشهر مُقفل حالياً. اضغط «إعادة فتح الشهر» أولاً لتعديل المصاريف.');
  }
  const mergedExpenses = { ...defaultManualExpenses(), ...(existing.expenses || {}), ...expensesPatch };
  store[bounds.month] = {
    ...existing,
    expenses: mergedExpenses,
    updatedAt: new Date().toISOString(),
  };
  await writeAccountingStore(sb, store);
  return getMonthlyAccountingSummary(bounds.month, bearerToken);
}

async function closeMonthlyAccounting(yearMonth, expensesPatch = {}, bearerToken = '') {
  const bounds = getMonthBounds(yearMonth);
  const sb = getSb(bearerToken);
  const store = await readAccountingStore(sb);
  const existing = store[bounds.month] || {};
  const mergedExpenses = { ...defaultManualExpenses(), ...(existing.expenses || {}), ...expensesPatch };
  store[bounds.month] = { ...existing, expenses: mergedExpenses };
  await writeAccountingStore(sb, store);

  const summary = await getMonthlyAccountingSummary(bounds.month, bearerToken);
  const closedAt = new Date().toISOString();
  store[bounds.month] = {
    expenses: mergedExpenses,
    closed: true,
    closedAt,
    closedSnapshot: {
      autoData: summary.autoData,
      expenses: mergedExpenses,
      totals: summary.totals,
    },
  };
  await writeAccountingStore(sb, store);

  // Send Telegram month-end closing summary
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (botToken && chatId) {
    const b = summary.autoData.bosta;
    const j = summary.autoData.jumia;
    const a = summary.autoData.amazon;
    const t = summary.totals;
    const msg =
      `📊 <b>تقفيل حسابات شهر ${bounds.month} ✅</b>\n\n` +
      `🚚 <b>بوسطة (المتجر):</b> مُسلّم ${b.deliveredCount} (${b.deliveredAmount} ج) | مرتجع ${b.returnedCount} (${b.returnedAmount} ج) | معلق ${b.inTransitCount}\n` +
      `🟠 <b>جوميا:</b> مُسلّم ${j.deliveredCount} (${j.deliveredAmount} ج)\n` +
      `🟡 <b>أمازون:</b> مشحون ${a.shippedCount} (${a.shippedAmount} ج)\n` +
      `────────────────────\n` +
      `💵 <b>صافي المبيعات:</b> ${t.netSalesAfterMarketplaces.toLocaleString('ar-EG')} ج\n` +
      `📢 <b>مصاريف الإعلانات:</b> ${t.totalAds.toLocaleString('ar-EG')} ج (ROAS: ${t.roas}x)\n` +
      `🧾 <b>إجمالي المصاريف والتكاليف:</b> ${t.totalOperatingExpenses.toLocaleString('ar-EG')} ج\n` +
      `💰 <b>صافي الربح:</b> ${t.netProfit.toLocaleString('ar-EG')} ج`;
    await tgApi(botToken, 'sendMessage', { chat_id: chatId, text: msg, parse_mode: 'HTML' }).catch(() => {});
  }

  return getMonthlyAccountingSummary(bounds.month, bearerToken);
}

async function reopenMonthlyAccounting(yearMonth, bearerToken = '') {
  const bounds = getMonthBounds(yearMonth);
  const sb = getSb(bearerToken);
  const store = await readAccountingStore(sb);
  if (store[bounds.month]) {
    store[bounds.month].closed = false;
    await writeAccountingStore(sb, store);
  }
  return getMonthlyAccountingSummary(bounds.month, bearerToken);
}

module.exports = {
  getMonthlyAccountingSummary,
  saveMonthlyAccountingExpenses,
  closeMonthlyAccounting,
  reopenMonthlyAccounting,
};
