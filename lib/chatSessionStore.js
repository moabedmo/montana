// Persist chat cart, conversation history, and wizard state in Supabase.
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrcnlleXFyaXRoaWthYndpZG92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3MzY1ODcsImV4cCI6MjA5NzMxMjU4N30.kNfHPxV4fq67cOF8uFsTrLOxPYcLcmmDO3ScIHzI9Uo';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const MAX_HISTORY = 24;
const inMemoryFallbackSessions = new Map();

/** Soft-stale window: idle carts older than this get wiped on soft reopen. */
const SESSION_STALE_MS = 12 * 60 * 60 * 1000;
/**
 * Sentinel written when we need to clear sticky selected_bundle.
 * Works even before migration 112 (old RPC only overwrites on non-empty values).
 * After 112, empty string also clears to SQL NULL.
 */
const SELECTED_BUNDLE_CLEARED = '__cleared__';

function normalizeSelectedBundle(raw) {
  if (!raw || raw === SELECTED_BUNDLE_CLEARED) return null;
  return raw;
}

/**
 * `v2: true` reads through the service-only get_chat_bot_session_v2 (version +
 * lease data) and FAILS CLOSED: an RPC error throws instead of returning an
 * empty session, so a database problem can never make a v2 customer look like
 * a brand-new one and overwrite their cart/wizard.
 */
async function loadSession(sid, customSb = null, { v2 = false } = {}) {
  const client = customSb || sb;
  const { data, error } = await client.rpc(
    v2 ? 'get_chat_bot_session_v2' : 'get_chat_bot_session',
    { p_session_id: sid }
  );
  if (v2 && error) {
    throw new Error(`get_chat_bot_session_v2 failed: ${error.message || error.code}`);
  }
  if (error || !data?.found) {
    const mem = inMemoryFallbackSessions.get(sid);
    if (mem) return { ...mem };
    return {
      cart: [],
      history: [],
      customerPhone: null,
      customerName: null,
      checkoutWizard: null,
      orderWizard: null,
      selectedBundle: null,
      updatedAt: null,
      stateVersion: 1,
      leaseOwner: null,
      leaseExpiresAt: null,
      stale: false,
    };
  }
  const updatedAt = data.updated_at ? new Date(data.updated_at).getTime() : null;
  const stale = !!(updatedAt && (Date.now() - updatedAt > SESSION_STALE_MS));
  return {
    cart: Array.isArray(data.cart) ? data.cart : [],
    history: Array.isArray(data.history) ? data.history : [],
    customerPhone: data.customer_phone || null,
    customerName: data.customer_name || null,
    checkoutWizard: data.checkout_wizard || null,
    orderWizard: data.order_wizard || null,
    selectedBundle: normalizeSelectedBundle(data.selected_bundle),
    updatedAt,
    stateVersion: Number(data.state_version || 1),
    leaseOwner: data.lease_owner || null,
    leaseExpiresAt: data.lease_expires_at || null,
    stale,
  };
}

function resolveBundleArg(selectedBundle) {
  if (selectedBundle === undefined) return null;
  if (selectedBundle == null || selectedBundle === '') return SELECTED_BUNDLE_CLEARED;
  return selectedBundle;
}

async function saveSession(sid, state, customSb = null) {
  if (!sid) return;
  const history = (state.history || []).slice(-MAX_HISTORY);
  inMemoryFallbackSessions.set(sid, {
    cart: state.cart ?? [],
    history,
    customerPhone: state.customerPhone ?? null,
    customerName: state.customerName ?? null,
    checkoutWizard: state.checkoutWizard ?? null,
    orderWizard: state.orderWizard ?? null,
    selectedBundle: state.selectedBundle ?? null,
    updatedAt: Date.now(),
    stateVersion: (state.stateVersion || 1) + 1,
  });

  const client = customSb || sb;
  const bundleArg = resolveBundleArg(state.selectedBundle);

  try {
    await client.rpc('save_chat_bot_session', {
      p_session_id: sid,
      p_cart: state.cart ?? null,
      p_history: history,
      p_customer_phone: state.customerPhone ?? null,
      p_customer_name: state.customerName ?? null,
      p_checkout_wizard: state.checkoutWizard === undefined ? null : state.checkoutWizard,
      p_order_wizard: state.orderWizard === undefined ? null : state.orderWizard,
      p_chat_channel: state.chatChannel ?? null,
      p_selected_bundle: bundleArg,
    });
  } catch (err) {
    // Fails soft to in-memory fallback
  }
}

/**
 * Versioned session save with ownership verification and stale-write conflict resolution.
 * Uses `save_chat_bot_session_v2` RPC (Migration 118). If a concurrent update advanced
 * `state_version` or acquired the lease after expiration, merges the DB state with local
 * turn state using `mergeFn` (`atomicMergeSessionState`) and retries safely.
 */
async function saveSessionVersioned(
  sid,
  state,
  {
    sbClient = null,
    expectedVersion = null,
    leaseOwner = null,
    baseLoadedAt = null,
    mergeFn = null,
  } = {}
) {
  if (!sid) return { saved: false };
  const client = sbClient || sb;
  const history = (state.history || []).slice(-MAX_HISTORY);
  const bundleArg = resolveBundleArg(state.selectedBundle);

  const { data, error } = await client.rpc('save_chat_bot_session_v2', {
    p_session_id: sid,
    p_cart: state.cart ?? null,
    p_history: history,
    p_customer_phone: state.customerPhone ?? null,
    p_customer_name: state.customerName ?? null,
    p_checkout_wizard: state.checkoutWizard === undefined ? null : state.checkoutWizard,
    p_order_wizard: state.orderWizard === undefined ? null : state.orderWizard,
    p_chat_channel: state.chatChannel ?? null,
    p_selected_bundle: bundleArg,
    p_expected_version: expectedVersion,
    p_lease_owner: leaseOwner,
  });

  if (error) {
    // No fallback to the unversioned save_chat_bot_session: that would silently
    // drop stale-write protection and lease ownership checks. Surface the error.
    throw new Error(`save_chat_bot_session_v2 failed: ${error.message || error.code}`);
  }

  if (data?.conflict && typeof mergeFn === 'function') {
    const dbCurrent = data.current_state || {};
    const merged = mergeFn(
      {
        cart: dbCurrent.cart,
        history: dbCurrent.history,
        customerPhone: dbCurrent.customer_phone,
        customerName: dbCurrent.customer_name,
        checkoutWizard: dbCurrent.checkout_wizard,
        orderWizard: dbCurrent.order_wizard,
        selectedBundle: normalizeSelectedBundle(dbCurrent.selected_bundle),
        updatedAt: dbCurrent.updated_at,
        stateVersion: data.current_version,
      },
      {
        ...state,
        expectedVersion,
      },
      baseLoadedAt
    );

    // If conflict was STALE_VERSION (no active foreign lease), retry with merged state and new expected version
    if (data.reason === 'STALE_VERSION') {
      const retryHistory = (merged.history || []).slice(-MAX_HISTORY);
      const retryRes = await client.rpc('save_chat_bot_session_v2', {
        p_session_id: sid,
        p_cart: merged.cart ?? null,
        p_history: retryHistory,
        p_customer_phone: merged.customerPhone ?? null,
        p_customer_name: merged.customerName ?? null,
        p_checkout_wizard: merged.checkoutWizard === undefined ? null : merged.checkoutWizard,
        p_order_wizard: merged.orderWizard === undefined ? null : merged.orderWizard,
        p_chat_channel: state.chatChannel ?? null,
        p_selected_bundle: resolveBundleArg(merged.selectedBundle !== undefined ? merged.selectedBundle : state.selectedBundle),
        p_expected_version: data.current_version,
        p_lease_owner: leaseOwner,
      });
      if (retryRes.error) {
        throw new Error(`save_chat_bot_session_v2 retry failed: ${retryRes.error.message || retryRes.error.code}`);
      }
      return {
        saved: !!retryRes.data?.saved,
        conflictResolved: true,
        reason: data.reason,
        stateVersion: retryRes.data?.state_version || merged.stateVersion,
        mergedState: merged,
      };
    }

    // If conflict was LEASE_OWNED_BY_OTHER (our lease expired and a newer instance owns the lock),
    // do NOT overwrite the active owner's row with stale data; return conflict + merged state.
    return {
      saved: false,
      blockedStaleWrite: true,
      reason: data.reason,
      stateVersion: data.current_version,
      mergedState: merged,
    };
  }

  return {
    saved: !!data?.saved,
    conflict: !!data?.conflict,
    stateVersion: data?.state_version ?? expectedVersion,
  };
}

function appendHistory(history, userText, modelText) {
  const next = [...(history || [])];
  if (Array.isArray(userText)) {
    for (const item of userText) {
      if (item) {
        const role = (item.role === 'model' || item.role === 'bot' || item.role === 'assistant') ? 'model' : 'user';
        const txt = typeof item.text === 'string' ? item.text : (typeof item.content === 'string' ? item.content : '');
        if (txt && !txt.includes('[object Object]')) {
          next.push({ role, text: String(txt).slice(0, 4000) });
        }
      }
    }
  } else {
    if (userText && typeof userText === 'string' && !userText.includes('[object Object]')) {
      next.push({ role: 'user', text: userText.slice(0, 2000) });
    }
    if (modelText && typeof modelText === 'string' && !modelText.includes('[object Object]')) {
      next.push({ role: 'model', text: modelText.slice(0, 4000) });
    }
  }
  return next.slice(-MAX_HISTORY);
}

function historyToGemini(history) {
  const raw = Array.isArray(history) ? history : [];
  const clean = [];
  for (const h of raw) {
    if (!h) continue;
    let t = '';
    if (typeof h.text === 'string') t = h.text;
    else if (typeof h.content === 'string') t = h.content;
    else if (Array.isArray(h.parts) && h.parts[0]?.text) t = h.parts[0].text;
    else continue;

    t = t.trim();
    if (!t || t.includes('[object Object]')) continue;

    const role = (h.role === 'model' || h.role === 'bot' || h.role === 'assistant') ? 'model' : 'user';

    // Ensure strict user/model turn alternation required by Gemini SDK
    if (clean.length > 0 && clean[clean.length - 1].role === role) {
      clean[clean.length - 1].parts[0].text += '\n' + t;
    } else {
      clean.push({
        role,
        parts: [{ text: t }],
      });
    }
  }

  // Gemini history MUST start with a 'user' turn
  while (clean.length > 0 && clean[0].role !== 'user') {
    clean.shift();
  }

  return clean;
}

// Arabic-Indic (٠-٩) and Extended Arabic-Indic/Persian (۰-۹) digits are
// common on Arabic keyboards but don't match JS's \d — convert them to
// Western digits first so phone/number input isn't silently rejected.
function toWesternDigits(str) {
  return String(str || '').replace(/[٠-٩۰-۹]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    return ch;
  });
}

function normalizePhone(text) {
  let digits = toWesternDigits(text).replace(/[^\d]/g, '');
  if (!digits) return null;
  // WhatsApp / international: 2010xxxxxxxx or 002010xxxxxxxx → 010xxxxxxxx
  if (digits.startsWith('0020')) digits = digits.slice(2);
  if (/^20(1\d{9})$/.test(digits)) digits = '0' + digits.slice(2);
  else if (/^1\d{9}$/.test(digits) && digits.length === 10) digits = '0' + digits;
  if (/^01[0125]\d{8}$/.test(digits)) return digits;
  return null;
}

/** Pull the first valid Egyptian mobile out of free-form chat text (ignoring URLs & CS phone). */
function extractPhoneFromText(text) {
  const withoutUrls = String(text || '').replace(/https?:\/\/\S+/gi, ' ');
  const western = toWesternDigits(withoutUrls);
  // Match formatted Egyptian mobile with spaces, dashes, or dots: e.g. "010 1234 5678", "010-1234-5678"
  const formattedCandidates = western.match(/(?:^|[^\d])((?:\+?20|0020)?[\s.-]?0?1[0125](?:[\s.-]?\d){8})(?!\d)/g) || [];
  for (const c of formattedCandidates) {
    const n = normalizePhone(c);
    if (n && n !== '01210021115') return n;
  }
  const candidates = western.match(/(?:^|[^\d])((?:\+?20|0020)?0?1[0125]\d{8})(?!\d)/g) || [];
  for (const c of candidates) {
    const n = normalizePhone(c);
    if (n && n !== '01210021115') return n;
  }
  return null;
}

module.exports = {
  loadSession,
  saveSession,
  saveSessionVersioned,
  appendHistory,
  historyToGemini,
  normalizePhone,
  extractPhoneFromText,
  toWesternDigits,
  MAX_HISTORY,
  SESSION_STALE_MS,
};
