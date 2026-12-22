// ===== SUPABASE CONFIG =====
const SUPABASE_URL = 'https://ikryeyqrithikabwidov.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrcnlleXFyaXRoaWthYndpZG92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3MzY1ODcsImV4cCI6MjA5NzMxMjU4N30.kNfHPxV4fq67cOF8uFsTrLOxPYcLcmmDO3ScIHzI9Uo';
// RLS requires the admin's real session token (not just the anon key) to
// read/write products/orders/customers/etc. Supabase access tokens expire
// after an hour — pulling a fresh one from the client's own session on
// every call (instead of freezing window.__ADMIN_TOKEN__ once at page load)
// lets supabase-js's built-in auto-refresh keep long admin sessions working
// instead of every write silently 401-ing once the token goes stale.
async function authHeaders() {
    let token = window.__ADMIN_TOKEN__ || SUPABASE_KEY;
    if (window.__adminSb) {
        const { data } = await window.__adminSb.auth.getSession();
        if (data?.session?.access_token) token = data.session.access_token;
    }
    return { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'Prefer': 'return=representation' };
}

async function api(table, method = 'GET', body = null, query = '') {
    const opts = { method, headers: await authHeaders() };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, opts);
    const data = await res.json();
    if (!res.ok) {
        console.error('API error', table, data);
        throw new Error(data.message || data.error || 'API error');
    }
    return data;
}

async function logAdminActivity(payload) {
    try {
        const hdrs = await authHeaders();
        fetch('/api/integrations-status?action=audit-logs', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify(payload)
        }).catch(() => {});
    } catch (e) {
        console.warn('audit log write error:', e);
    }
}

// ===== NAVIGATION =====
document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', e => {
        e.preventDefault();
        const page = link.dataset.page;
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        link.classList.add('active');
        document.getElementById('page-' + page).classList.add('active');
        document.getElementById('pageTitle').textContent = link.textContent.trim();
        document.getElementById('sidebar').classList.remove('open');
        if (page === 'dashboard') loadDashboard();
        if (page === 'products') loadProducts();
        if (page === 'orders') loadOrders();
        if (page === 'marketing') loadMarketing();
        if (page === 'jumia') { loadJumiaOrders(); loadJumiaStock(); }
        if (page === 'amazon') { loadAmazonOrders(); loadAmazonStock(); }
        if (page === 'customers') loadCustomers();
        if (page === 'categories') loadCategories();
        if (page === 'coupons') loadCoupons();
        if (page === 'reviews') loadReviews();
        if (page === 'ingredients') loadIngredients();
        if (page === 'shipping') loadShippingRates();
        if (page === 'comments') loadFacebookComments();
        if (page === 'messages') {
            loadBotConversations();
            loadBotRules();
            loadMessages();
        }
        if (page === 'returns') loadReturns();
        if (page === 'invoices') { loadInvoicesPage(); loadAdminSalesReport(); }
        if (page === 'accounting') loadAccountingPage();
        if (page === 'crm') loadCrmPage();
        if (page === 'settings') loadSettings();
    });
});

// ===== TOAST =====
function toast(msg, type = 'success') {
    const t = document.getElementById('toast');
    t.innerHTML = `<i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i> ${msg}`;
    t.className = `toast ${type} show`;
    setTimeout(() => t.classList.remove('show'), 3000);
}

// ===== MODAL =====
function openModal(title, html) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = html;
    document.getElementById('modal').classList.add('open');
}
function closeModal() { document.getElementById('modal').classList.remove('open'); }

// ===== DASHBOARD =====
async function loadDashboard() {
    const products = await api('products', 'GET', null, '?select=id,name,price,image_url,rating,review_count&is_active=eq.true&order=review_count.desc&limit=5');
    const allProducts = await api('products', 'GET', null, '?select=id&is_active=eq.true');
    const orders = await api('orders', 'GET', null, '?select=total,created_at,order_number,customer_name,status&order=created_at.desc&limit=5');
    const allOrders = await api('orders', 'GET', null, '?select=id,total');
    const customers = await api('customers', 'GET', null, '?select=id');
    const pending = await api('orders', 'GET', null, '?select=id&status=eq.pending');

    document.getElementById('statProducts').textContent = allProducts.length || 0;
    document.getElementById('statOrders').textContent = allOrders.length || 0;
    document.getElementById('statCustomers').textContent = customers.length || 0;

    const revenue = allOrders.reduce((sum, o) => sum + parseFloat(o.total || 0), 0);
    document.getElementById('statRevenue').textContent = revenue.toLocaleString();

    const ordersBadge = document.getElementById('ordersCount');
    if (ordersBadge) ordersBadge.textContent = pending.length || 0;

    const topEl = document.getElementById('topProducts');
    topEl.innerHTML = products.map(p => `
        <div class="top-product">
            <img src="${p.image_url || ''}" alt="">
            <div class="top-product-info"><h4>${p.name}</h4><span>⭐ ${p.rating} (${p.review_count} تقييم)</span></div>
            <span class="top-product-price">${p.price} ج.م</span>
        </div>
    `).join('') || '<p class="empty">لا توجد منتجات</p>';

    const ordEl = document.getElementById('recentOrders');
    ordEl.innerHTML = orders.length ? orders.map(o => `
        <div class="top-product">
            <div class="stat-icon" style="width:36px;height:36px;font-size:14px;background:rgba(155,108,184,0.1);color:var(--purple);border-radius:8px"><i class="fas fa-receipt"></i></div>
            <div class="top-product-info"><h4>${o.order_number}</h4><span>${o.customer_name || 'عميل'} · ${new Date(o.created_at).toLocaleDateString('ar')}</span></div>
            <span class="status ${o.status}">${statusAr(o.status)}</span>
        </div>
    `).join('') : '<p class="empty">لا توجد طلبات بعد</p>';

    loadLowStockAlerts();
    loadAdminBostaFinance();
}

async function loadAdminBostaFinance() {
    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=bosta-finance', { headers: hdrs });
        const d = await res.json();

        if (d.ok && d.wallet) {
            const w = d.wallet;
            const s = d.schedule || {};

            const elAvail = document.getElementById('adminBostaAvailableBalance');
            if (elAvail) elAvail.textContent = (w.currentAvailableBalance || 0).toLocaleString('ar-EG') + ' ج.م';

            const elInTransit = document.getElementById('adminBostaInTransitAmount');
            if (elInTransit) elInTransit.textContent = (w.inTransitAmount || 0).toLocaleString('ar-EG') + ' ج.م';

            const elHint = document.getElementById('adminBostaScheduleHint');
            if (elHint) elHint.textContent = `دورية التحويل: ${s.frequency || 'أسبوعي (كل أربعاء)'} · موعد الصرف: ${s.timing || s.nextDate || 'الأربعاء القادم'}`;
        }
    } catch (err) {
        console.error('loadAdminBostaFinance error:', err);
    }
}

function openAdminBostaPayoutModal() {
    const html = `
        <div style="direction:rtl;text-align:right;">
            <p style="font-size:13px;color:#475569;margin-bottom:14px;line-height:1.5;">
                سجل أي تحويل بنكي وصل من شركة بوسطة لحساب الشركة لتحديث رصيد المحفظة وإرسال إشعار لحظي للمالك على تليجرام.
            </p>
            <form onsubmit="submitAdminBostaPayout(event)" style="display:flex;flex-direction:column;gap:12px;">
                <div>
                    <label style="display:block;font-size:12.5px;font-weight:600;color:#334155;margin-bottom:4px;">المبلغ المحوّل للبنك (ج.م) *</label>
                    <input type="number" id="admBpAmount" required min="1" step="1" placeholder="مثلاً: 5000" style="width:100%;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;box-sizing:border-box;">
                </div>
                <div>
                    <label style="display:block;font-size:12.5px;font-weight:600;color:#334155;margin-bottom:4px;">البنك المستلم *</label>
                    <input type="text" id="admBpBank" required value="البنك الأهلي المصري (NBE)" style="width:100%;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;box-sizing:border-box;">
                </div>
                <div>
                    <label style="display:block;font-size:12.5px;font-weight:600;color:#334155;margin-bottom:4px;">رقم المعاملة / المرجع (اختياري)</label>
                    <input type="text" id="admBpRef" placeholder="مثلاً: TXN-819204" style="width:100%;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;box-sizing:border-box;">
                </div>
                <div>
                    <label style="display:block;font-size:12.5px;font-weight:600;color:#334155;margin-bottom:4px;">ملاحظات التحويل</label>
                    <input type="text" id="admBpNotes" value="تحويل دوري لأرباح شحنات بوسطة" style="width:100%;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;box-sizing:border-box;">
                </div>
                <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:10px;border-radius:6px;font-size:12px;color:#166534;line-height:1.5;">
                    <i class="fab fa-telegram"></i> <strong>تنبيه فوري:</strong> سيصل إشعار فوري على تليجرام البوت (@Montanaeg_bot) بتفاصيل التحويل وتحديث الرصيد المتبقي.
                </div>
                <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
                    <button type="button" class="btn-primary btn-outline" onclick="closeModal()">إلغاء</button>
                    <button type="submit" class="btn-primary" id="admBpSubmitBtn" style="background:#15803d;border-color:#15803d;">
                        <i class="fas fa-check-circle"></i> تأكيد وحفظ وإرسال التنبيه
                    </button>
                </div>
            </form>
        </div>
    `;
    openModal('تسجيل تحويل بنكي مستلم من بوسطة', html);
}

async function submitAdminBostaPayout(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('admBpSubmitBtn');
    const amount = Number(document.getElementById('admBpAmount')?.value) || 0;
    const bankName = document.getElementById('admBpBank')?.value || 'البنك الأهلي المصري';
    const referenceNumber = document.getElementById('admBpRef')?.value || '';
    const notes = document.getElementById('admBpNotes')?.value || '';

    if (amount <= 0) {
        alert('يرجى إدخال مبلغ تحويل صحيح');
        return;
    }

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الحفظ...';
    }

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=bosta-record-payout', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ amount, bankName, referenceNumber, notes })
        });
        const d = await res.json();

        if (d.ok) {
            alert(d.message || 'تم تسجيل التحويل وإرسال تنبيه تليجرام بنجاح');
            closeModal();
            loadAdminBostaFinance();
        } else {
            alert(d.error || 'فشل تسجيل التحويل');
        }
    } catch (err) {
        alert('خطأ: ' + err.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check-circle"></i> تأكيد وحفظ وإرسال التنبيه';
        }
    }
}

const LOW_STOCK_THRESHOLD = 50;

async function loadLowStockAlerts() {
    const box = document.getElementById('lowStockAlert');
    const list = document.getElementById('lowStockList');
    if (!box || !list) return;
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_low_stock_products`, { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ p_threshold: LOW_STOCK_THRESHOLD }) });
        const rows = await res.json();
        if (!res.ok || !Array.isArray(rows) || !rows.length) {
            box.style.display = 'none';
            return;
        }
        box.style.display = 'block';
        list.innerHTML = rows.map(p => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
            <span><strong>${p.name}</strong></span>
            <span style="color:#e74c3c;font-weight:700">${p.stock} وحدة</span>
        </div>`).join('') + `<button class="btn-primary btn-outline" style="margin-top:12px" onclick="document.querySelector('[data-page=products]').click()"><i class="fas fa-box"></i> فتح المنتجات</button>`;
    } catch {
        box.style.display = 'none';
    }
}

function statusAr(s) {
    const map = { pending: 'قيد الانتظار', confirmed: 'مؤكد', preparing: 'جاري التجهيز', shipped: 'تم الشحن', delivered: 'تم التوصيل', cancelled: 'ملغي' };
    return map[s] || s;
}

// ===== PRODUCTS =====
async function loadProducts() {
    const products = await api('products', 'GET', null, '?select=*,categories(name)&order=id');
    const tb = document.getElementById('productsTable');
    tb.innerHTML = products.map(p => `<tr>
        <td><img class="table-img" src="${p.image_url || ''}" alt=""></td>
        <td><strong>${p.name}</strong><br><small style="color:var(--muted)">${p.size || ''}</small></td>
        <td><strong style="color:var(--purple)">${p.price} ج.م</strong>${p.old_price ? `<br><s style="color:var(--muted);font-size:11px">${p.old_price}</s>` : ''}</td>
        <td>${p.stock}</td>
        <td><span class="status ${p.stock > 0 ? 'active' : 'inactive'}" style="cursor:pointer" onclick="toggleProductStock(${p.id}, ${p.stock})" title="اضغطي للتبديل">${p.stock > 0 ? 'متاح' : 'نفذت الكمية'}</span></td>
        <td><div class="action-btns">
            <button class="btn-sm btn-edit" onclick="editProduct(${p.id})"><i class="fas fa-pen"></i></button>
            <button class="btn-sm btn-delete" onclick="deleteProduct(${p.id})"><i class="fas fa-trash"></i></button>
        </div></td>
    </tr>`).join('');
}

function openProductModal(product = null) {
    const p = product || {};
    openModal(p.id ? 'تعديل المنتج' : 'إضافة منتج', `
        <div class="form-group"><label>اسم المنتج</label><input id="pName" value="${p.name || ''}"></div>
        <div class="form-group"><label>الاسم بالإنجليزي</label><input id="pNameEn" value="${p.name_en || ''}" dir="ltr"></div>
        <div class="form-row">
            <div class="form-group"><label>السعر</label><input type="number" id="pPrice" value="${p.price || ''}"></div>
            <div class="form-group"><label>السعر القديم</label><input type="number" id="pOldPrice" value="${p.old_price || ''}"></div>
        </div>
        <div class="form-row">
            <div class="form-group"><label>الحجم</label><input id="pSize" value="${p.size || ''}"></div>
            <div class="form-group"><label>المخزون</label><input type="number" id="pStock" value="${p.stock || 100}"></div>
        </div>
        <div class="form-group"><label>الوصف</label><textarea id="pDesc">${p.description || ''}</textarea></div>
        <div class="form-group"><label>المكونات</label><textarea id="pIngredients">${p.ingredients || ''}</textarea></div>
        <div class="form-group"><label>رابط الصورة</label><input id="pImage" value="${p.image_url || ''}" dir="ltr"></div>
        <div class="form-row">
            <div class="form-group"><label>نوع البشرة</label><input id="pSkin" value="${p.skin_type || ''}"></div>
            <div class="form-group"><label>Badge</label>
                <select id="pBadge"><option value="">بدون</option><option value="new" ${p.badge==='new'?'selected':''}>جديد</option><option value="best-seller" ${p.badge==='best-seller'?'selected':''}>الأكثر مبيعاً</option><option value="sale" ${p.badge==='sale'?'selected':''}>خصم</option></select>
            </div>
        </div>
        <button class="btn-primary" onclick="saveProduct(${p.id || 'null'})"><i class="fas fa-save"></i> حفظ المنتج</button>
    `);
}

async function editProduct(id) {
    const [p] = await api('products', 'GET', null, `?id=eq.${id}`);
    if (p) openProductModal(p);
}

async function saveProduct(id) {
    const data = {
        name: document.getElementById('pName').value,
        name_en: document.getElementById('pNameEn').value,
        slug: document.getElementById('pNameEn').value.toLowerCase().replace(/\s+/g, '-') || 'product-' + Date.now(),
        price: parseFloat(document.getElementById('pPrice').value),
        old_price: parseFloat(document.getElementById('pOldPrice').value) || null,
        size: document.getElementById('pSize').value,
        stock: parseInt(document.getElementById('pStock').value) || 100,
        description: document.getElementById('pDesc').value,
        ingredients: document.getElementById('pIngredients').value,
        image_url: document.getElementById('pImage').value,
        skin_type: document.getElementById('pSkin').value,
        badge: document.getElementById('pBadge').value || null,
        category_id: 1,
    };
    if (id) {
        await api('products', 'PATCH', data, `?id=eq.${id}`);
        toast('تم تعديل المنتج');
    } else {
        await api('products', 'POST', data);
        toast('تم إضافة المنتج');
    }
    closeModal();
    loadProducts();
}

async function toggleProductStock(id, currentStock) {
    if (currentStock > 0) {
        if (!confirm('تأكيد: تحديد المنتج كـ"نفذت الكمية"؟ لن يظهر للعملاء كمتاح للشراء لا في الموقع ولا في البوت.')) return;
        await api('products', 'PATCH', { stock: 0 }, `?id=eq.${id}`);
        toast('تم تحديد المنتج كـ"نفذت الكمية"');
    } else {
        const qty = prompt('أدخلي الكمية المتاحة الجديدة:', '100');
        if (qty === null) return;
        const n = parseInt(qty, 10);
        if (!n || n < 1) { toast('كمية غير صحيحة', 'error'); return; }
        await api('products', 'PATCH', { stock: n }, `?id=eq.${id}`);
        toast('تم تحديث المخزون — المنتج متاح دلوقتي');
    }
    loadProducts();
}

async function deleteProduct(id) {
    if (!confirm('هل أنت متأكد من حذف هذا المنتج؟')) return;
    await api('products', 'DELETE', null, `?id=eq.${id}`);
    toast('تم حذف المنتج', 'error');
    loadProducts();
}

// ===== ORDERS =====
let _manualOrderProducts = [];
let _manualOrderGovRates = [];
let _manualOrderLineSeq = 0;

async function openManualOrderModal() {
    try {
        const [products, rates] = await Promise.all([
            api('products', 'GET', null, '?select=id,name,price,stock,image_url,is_active&is_active=eq.true&order=name'),
            api('shipping_rates', 'GET', null, '?select=governorate,cost,is_active&is_active=eq.true&order=sort_order'),
        ]);
        _manualOrderProducts = products || [];
        _manualOrderGovRates = rates || [];
        _manualOrderLineSeq = 0;

        const govOpts = _manualOrderGovRates.map((r) =>
            `<option value="${escHtml(r.governorate)}" data-cost="${Number(r.cost) || 0}">${escHtml(r.governorate)} — ${Math.round(Number(r.cost) || 0)} ج</option>`
        ).join('');

        openModal('إضافة طلب يدوي', `
            <form id="manualOrderForm" onsubmit="submitManualOrder(event)" style="display:flex;flex-direction:column;gap:12px">
                <div class="form-group"><label>اسم العميل *</label>
                    <input id="moName" required placeholder="الاسم الثلاثي"></div>
                <div class="form-group"><label>الموبايل *</label>
                    <input id="moPhone" required dir="ltr" placeholder="01xxxxxxxxx"></div>
                <div class="form-group"><label>العنوان *</label>
                    <textarea id="moAddress" required rows="2" placeholder="المنطقة · الشارع · علامة مميزة"></textarea></div>
                <div class="form-group"><label>المحافظة *</label>
                    <select id="moGov" required onchange="recalcManualOrderTotals()">
                        <option value="">اختاري المحافظة</option>
                        ${govOpts}
                    </select></div>
                <div style="display:flex;gap:12px;flex-wrap:wrap">
                    <div class="form-group" style="flex:1;min-width:140px"><label>طريقة الدفع</label>
                        <select id="moPay">
                            <option value="cod">كاش عند الاستلام</option>
                            <option value="transfer">تحويل</option>
                        </select></div>
                    <div class="form-group" style="flex:1;min-width:140px;display:flex;align-items:flex-end">
                        <label style="display:flex;align-items:center;gap:8px;font-weight:600;cursor:pointer">
                            <input type="checkbox" id="moFreeShip" onchange="recalcManualOrderTotals()"> شحن مجاني
                        </label>
                    </div>
                </div>
                <div style="display:flex;gap:12px;flex-wrap:wrap">
                    <div class="form-group" style="flex:1;min-width:140px"><label>خصم خاص (ج.م أو %)</label>
                        <input id="moDiscountInput" placeholder="مثال: 50 أو 10%" oninput="onManualOrderDiscountChange()"></div>
                    <div class="form-group" style="flex:1;min-width:140px"><label>أو إجمالي مخصص (المطلوب كاش)</label>
                        <input id="moCustomTotal" type="number" min="0" placeholder="مثال: 700 ج" oninput="onManualOrderCustomTotalChange()"></div>
                </div>

                <div class="form-group"><label>ملاحظات</label>
                    <input id="moNotes" placeholder="اختياري — مصدر الطلب / ملاحظات داخلية"></div>

                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px">
                    <strong>المنتجات *</strong>
                    <button type="button" class="btn-sm btn-edit" onclick="addManualOrderLine()"><i class="fas fa-plus"></i> صنف</button>
                </div>
                <div id="moLines" style="display:flex;flex-direction:column;gap:8px"></div>

                <div style="background:var(--bg,#f7f5fa);border-radius:10px;padding:12px;font-size:13px;line-height:1.9">
                    <div style="display:flex;justify-content:space-between"><span>المنتجات</span><strong id="moSubtotal">0 ج.م</strong></div>
                    <div style="display:flex;justify-content:space-between"><span>الشحن</span><strong id="moShip">0 ج.م</strong></div>
                    <div id="moDiscountRow" style="display:none;justify-content:space-between;color:#dc2626;font-weight:600"><span>الخصم</span><strong id="moDiscountVal">-0 ج.م</strong></div>
                    <div style="display:flex;justify-content:space-between;font-size:16px;margin-top:6px;border-top:1px dashed var(--border);padding-top:6px"><span>المبلغ المطلوب من العميل</span><strong style="color:var(--purple);font-size:18px" id="moTotal">0 ج.م</strong></div>
                </div>

                <button type="submit" class="btn-primary" id="moSubmitBtn"><i class="fas fa-check"></i> تسجيل الطلب</button>
            </form>
        `);
        addManualOrderLine();
    } catch (e) {
        toast('تعذّر فتح النموذج: ' + (e.message || e), 'error');
    }
}

function escHtml(s) {
    return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function productOptionsHtml(selectedId) {
    return _manualOrderProducts.map((p) => {
        const stock = p.stock ?? 0;
        const sel = String(p.id) === String(selectedId) ? 'selected' : '';
        const dis = stock <= 0 ? 'disabled' : '';
        return `<option value="${p.id}" data-price="${p.price}" data-stock="${stock}" ${sel} ${dis}>${escHtml(p.name)} — ${Math.round(p.price)} ج (متاح ${stock})</option>`;
    }).join('');
}

function onManualOrderDiscountChange() {
    const customTotalInput = document.getElementById('moCustomTotal');
    if (customTotalInput) customTotalInput.value = '';
    recalcManualOrderTotals();
}

function onManualOrderCustomTotalChange() {
    const discountInput = document.getElementById('moDiscountInput');
    if (discountInput) discountInput.value = '';
    recalcManualOrderTotals();
}

function onManualOrderProductChange(sel) {
    const row = sel.closest('.mo-line');
    const priceInput = row?.querySelector('.mo-price');
    const opt = sel.selectedOptions?.[0];
    if (priceInput && opt?.dataset?.price) {
        priceInput.value = opt.dataset.price;
    }
    recalcManualOrderTotals();
}

function addManualOrderLine() {
    const wrap = document.getElementById('moLines');
    if (!wrap) return;
    const id = ++_manualOrderLineSeq;
    const row = document.createElement('div');
    row.className = 'mo-line';
    row.dataset.lineId = String(id);
    row.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px;border:1px solid var(--border);border-radius:10px';
    row.innerHTML = `
        <select class="mo-product" style="flex:1;min-width:160px" onchange="onManualOrderProductChange(this)">${productOptionsHtml()}</select>
        <div style="display:flex;align-items:center;gap:4px">
            <span style="font-size:11px;color:var(--text-muted)">سعر:</span>
            <input class="mo-price" type="number" min="0" style="width:75px" title="سعر القطعة" oninput="recalcManualOrderTotals()">
        </div>
        <div style="display:flex;align-items:center;gap:4px">
            <span style="font-size:11px;color:var(--text-muted)">الكمية:</span>
            <input class="mo-qty" type="number" min="1" value="1" style="width:55px" title="الكمية" oninput="recalcManualOrderTotals()">
        </div>
        <button type="button" class="btn-sm btn-delete" onclick="this.closest('.mo-line').remove();recalcManualOrderTotals()" title="حذف"><i class="fas fa-trash"></i></button>
    `;
    wrap.appendChild(row);
    const sel = row.querySelector('.mo-product');
    const priceInput = row.querySelector('.mo-price');
    if (sel && priceInput && sel.selectedOptions?.[0]?.dataset?.price) {
        priceInput.value = sel.selectedOptions[0].dataset.price;
    }
    recalcManualOrderTotals();
}

function collectManualOrderLines() {
    const rows = [...document.querySelectorAll('#moLines .mo-line')];
    const items = [];
    for (const row of rows) {
        const sel = row.querySelector('.mo-product');
        const priceInput = row.querySelector('.mo-price');
        const qtyInput = row.querySelector('.mo-qty');
        const pid = Number(sel?.value);
        const qty = Math.max(1, parseInt(qtyInput?.value, 10) || 1);
        const opt = sel?.selectedOptions?.[0];
        if (!pid || !opt || opt.disabled) continue;
        const catalogPrice = Number(opt.dataset.price) || 0;
        const price = (priceInput && priceInput.value !== '') ? (parseFloat(priceInput.value) || 0) : catalogPrice;
        const stock = Number(opt.dataset.stock) || 0;
        const p = _manualOrderProducts.find((x) => String(x.id) === String(pid));
        items.push({
            id: pid,
            name: p?.name || opt.textContent.split('—')[0].trim(),
            image: p?.image_url || null,
            price,
            qty,
            stock,
        });
    }
    return items;
}

function recalcManualOrderTotals() {
    const items = collectManualOrderLines();
    const subtotal = items.reduce((s, i) => s + (i.price * i.qty), 0);
    const free = document.getElementById('moFreeShip')?.checked;
    const govSel = document.getElementById('moGov');
    const cost = Number(govSel?.selectedOptions?.[0]?.dataset?.cost) || 0;
    const shipping = free ? 0 : cost;

    let discount = 0;
    const customTotalVal = document.getElementById('moCustomTotal')?.value?.trim();
    const discountVal = document.getElementById('moDiscountInput')?.value?.trim();

    if (customTotalVal !== '' && !isNaN(Number(customTotalVal))) {
        const targetTotal = Math.max(0, parseFloat(customTotalVal) || 0);
        discount = Math.max(0, (subtotal + shipping) - targetTotal);
    } else if (discountVal) {
        if (discountVal.endsWith('%')) {
            const pct = Math.max(0, Math.min(100, parseFloat(discountVal) || 0));
            discount = Math.round(subtotal * (pct / 100));
        } else {
            discount = Math.max(0, parseFloat(discountVal) || 0);
        }
    }

    discount = Math.min(discount, subtotal + shipping);
    const total = Math.max(0, (subtotal + shipping) - discount);

    const subEl = document.getElementById('moSubtotal');
    const shipEl = document.getElementById('moShip');
    const discRow = document.getElementById('moDiscountRow');
    const discEl = document.getElementById('moDiscountVal');
    const totEl = document.getElementById('moTotal');

    if (subEl) subEl.textContent = `${Math.round(subtotal)} ج.م`;
    if (shipEl) shipEl.textContent = shipping > 0 ? `${Math.round(shipping)} ج.م` : 'مجاني';
    if (discRow && discEl) {
        if (discount > 0) {
            discRow.style.display = 'flex';
            discEl.textContent = `-${Math.round(discount)} ج.م`;
        } else {
            discRow.style.display = 'none';
        }
    }
    if (totEl) totEl.textContent = `${Math.round(total)} ج.م`;
    return { items, subtotal, shipping, discount, total };
}

async function submitManualOrder(e) {
    e.preventDefault();
    const name = document.getElementById('moName')?.value.trim();
    const phone = document.getElementById('moPhone')?.value.trim();
    const address = document.getElementById('moAddress')?.value.trim();
    const governorate = document.getElementById('moGov')?.value;
    const payment = document.getElementById('moPay')?.value || 'cod';
    const notesRaw = document.getElementById('moNotes')?.value.trim();
    const { items, subtotal, shipping, discount, total } = recalcManualOrderTotals();

    if (!name || !phone || !address || !governorate) {
        toast('املي بيانات العميل والمحافظة', 'error');
        return;
    }
    if (!/^01\d{9}$/.test(phone.replace(/\s/g, ''))) {
        toast('رقم الموبايل لازم يكون 01xxxxxxxxx', 'error');
        return;
    }
    if (!items.length) {
        toast('ضيفي منتج واحد على الأقل', 'error');
        return;
    }
    for (const it of items) {
        if (it.qty > it.stock) {
            toast(`المخزون مش كافي لـ ${it.name}`, 'error');
            return;
        }
    }

    const btn = document.getElementById('moSubmitBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'جارٍ التسجيل...'; }

    const notes = notesRaw
        ? `طلب يدوي من الأدمن — ${notesRaw}`
        : 'طلب يدوي من الأدمن';

    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/create_guest_order`, {
            method: 'POST',
            headers: await authHeaders(),
            body: JSON.stringify({
                p_customer: { name, phone, address, city: governorate },
                p_items: items.map((i) => ({
                    id: i.id,
                    name: i.name,
                    image: i.image,
                    price: i.price,
                    qty: i.qty,
                })),
                p_payment_method: payment,
                p_delivery_method: 'standard',
                p_coupon_code: null,
                p_notes: notes,
                p_subtotal: Math.round(subtotal),
                p_shipping_cost: Math.round(shipping),
                p_discount: Math.round(discount || 0),
                p_total: Math.round(total),
                p_governorate: governorate,
                p_payment_proof_url: null,
                p_deposit_amount: 0,
                p_points_redeemed: 0,
                p_chat_session_id: null,
                p_chat_channel: 'admin',
            }),
        });
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data?.message || data?.error || data?.hint || 'فشل إنشاء الطلب');
        }
        const order = data?.order || data;
        const orderId = order?.id;
        const orderNumber = order?.order_number;

        // Save exact custom pricing, discounts, shipping and notes
        if (orderId) {
            await api('orders', 'PATCH', {
                subtotal: Math.round(subtotal),
                shipping_cost: Math.round(shipping),
                discount: Math.round(discount),
                total: Math.round(total),
                notes,
                updated_at: new Date().toISOString(),
            }, `?id=eq.${orderId}`);

            // If unit prices were customized by the admin, keep order_items in sync
            for (const it of items) {
                await api('order_items', 'PATCH', {
                    price: it.price,
                    total: it.price * it.qty,
                }, `?order_id=eq.${orderId}&product_id=eq.${it.id}`);
            }
        }

        const discSummary = discount > 0 ? ` (خصم: ${Math.round(discount)} ج)` : '';
        logAdminActivity({
            action_type: 'CREATE',
            entity_type: 'order',
            entity_ref: orderNumber,
            summary: `تسجيل طلب يدوي جديد ${orderNumber || ''} للعميل (${name} - ${phone}) بمبلغ ${Math.round(total)} ج.م${discSummary} - ${governorate}`,
            details: { order_number: orderNumber, customer_name: name, customer_phone: phone, governorate, total: Math.round(total), discount: Math.round(discount), items_count: items.length }
        });

        toast(`تم تسجيل الطلب ${orderNumber || ''} ✅`);
        closeModal();
        loadOrders(document.querySelector('#page-orders .filter-btn.active')?.dataset.status || 'all');
        loadDashboard().catch(() => {});
    } catch (err) {
        toast('تعذّر التسجيل: ' + (err.message || err), 'error');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check"></i> تسجيل الطلب';
        }
    }
}

async function loadOrders(status = 'all') {
    const tb = document.getElementById('ordersTable');
    let orders = [];
    let directInvoices = [];

    if (status !== 'direct') {
        let query = '?select=*&order=created_at.desc';
        if (status !== 'all') query += `&status=eq.${status}`;
        orders = (await api('orders', 'GET', null, query)) || [];
    }
    if (status === 'all' || status === 'direct' || status === 'pending' || status === 'delivered') {
        try {
            let invQuery = '?select=*&source_type=eq.manual&order=created_at.desc&limit=100';
            if (status === 'pending') invQuery += '&status=eq.pending';
            if (status === 'delivered') invQuery += '&status=eq.paid';
            directInvoices = (await api('invoices', 'GET', null, invQuery)) || [];
        } catch {
            directInvoices = [];
        }
    }

    const combined = [
        ...orders.map(o => ({ _kind: 'order', _ts: new Date(o.created_at).getTime() || 0, data: o })),
        ...directInvoices.map(inv => ({ _kind: 'invoice', _ts: new Date(inv.created_at || inv.invoice_date).getTime() || 0, data: inv })),
    ].sort((a, b) => b._ts - a._ts);

    tb.innerHTML = combined.length ? combined.map(entry => {
        if (entry._kind === 'invoice') {
            const inv = entry.data;
            const total = Number(inv.total || 0);
            const paid = Number(inv.amount_paid || 0);
            const rem = Number(inv.balance_due ?? (inv.status === 'paid' ? 0 : total));
            const isPaid = inv.status === 'paid' || rem <= 0;
            const payBadge = isPaid
                ? `<span class="status active">مدفوع (${inv.payment_type === 'credit' ? 'آجل مسدد' : 'كاش'})</span>`
                : `<span class="status pending">آجل · متبقي ${rem.toLocaleString('ar-EG')} ج</span>`;
            return `<tr style="background:rgba(124,58,237,0.03)">
                <td>
                    <strong>${escapeHtml(inv.invoice_number || '')}</strong><br>
                    <span style="display:inline-block;margin-top:3px;padding:2px 7px;border-radius:10px;background:#f3e8ff;color:#7c3aed;font-size:11px;font-weight:700;">بيع مباشر</span>
                </td>
                <td>${escapeHtml(inv.customer_name || '-')}<br><small style="color:var(--muted)">${escapeHtml(inv.customer_phone || '')}</small></td>
                <td>
                    <strong style="color:var(--purple)">${total.toLocaleString('ar-EG')} ج.م</strong>
                    ${!isPaid && paid > 0 ? `<br><small style="color:#059669">مدفوع: ${paid.toLocaleString('ar-EG')} ج</small>` : ''}
                </td>
                <td>${payBadge}</td>
                <td>${!isPaid
                    ? `<button type="button" class="btn-sm" style="background:#059669;color:#fff;border-radius:6px;padding:4px 9px;font-size:11.5px;cursor:pointer;border:none" onclick="openInvoicePaymentModal(${inv.id})"><i class="fas fa-coins"></i> سداد / تحصيل</button>`
                    : `<span style="color:#059669;font-size:12px;font-weight:700;">✔ مسدد بالكامل</span>`}</td>
                <td>${new Date(inv.invoice_date || inv.created_at).toLocaleDateString('ar')}</td>
                <td style="white-space:nowrap;">
                    <button class="btn-sm btn-edit" onclick="openDirectSaleModal(${inv.id})" title="تعديل الفاتورة"><i class="fas fa-edit"></i></button>
                    <button class="btn-sm btn-edit" onclick="openSavedInvoice(${inv.id})" title="طباعة / عرض الفاتورة"><i class="fas fa-print"></i></button>
                    ${!isPaid ? `<button class="btn-sm btn-edit" style="background:#059669;color:#fff" onclick="openInvoicePaymentModal(${inv.id})" title="سداد كلي أو جزئي"><i class="fas fa-hand-holding-usd"></i></button>` : ''}
                    <button class="btn-sm btn-delete" onclick="deleteInvoiceAndRefresh(${inv.id}, ${inv.stock_deducted ? 'true' : 'false'})" title="حذف"><i class="fas fa-trash"></i></button>
                </td>
            </tr>`;
        }
        const o = entry.data;
        return `<tr>
        <td><strong>${o.order_number}</strong></td>
        <td>${o.customer_name || '-'}<br><small style="color:var(--muted)">${o.customer_phone || ''}</small></td>
        <td><strong style="color:var(--purple)">${o.total} ج.م</strong></td>
        <td><select class="status-select" onchange="updateOrderStatus(${o.id}, this.value)">
            <option value="pending" ${o.status==='pending'?'selected':''}>قيد الانتظار</option>
            <option value="confirmed" ${o.status==='confirmed'?'selected':''}>مؤكد</option>
            <option value="preparing" ${o.status==='preparing'?'selected':''}>جاري التجهيز</option>
            <option value="shipped" ${o.status==='shipped'?'selected':''}>تم الشحن</option>
            <option value="delivered" ${o.status==='delivered'?'selected':''}>تم التوصيل</option>
            <option value="cancelled" ${o.status==='cancelled'?'selected':''}>ملغي</option>
        <td>${o.bosta_tracking_number ? `
            <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start">
                <span style="color:#059669;font-weight:700;font-size:12px">📦 ${o.bosta_tracking_number}</span>
                <div style="display:flex;gap:4px;flex-wrap:wrap">
                    <button type="button" class="btn-sm" style="background:#2563eb;color:#fff;border-radius:6px;padding:2px 8px;font-size:11px;cursor:pointer;border:none" onclick="printBostaAwb('${o.bosta_delivery_id || o.bosta_tracking_number}', ${o.id})" title="طباعة بوليصة الشحن"><i class="fas fa-print"></i> بوليصة</button>
                    <button type="button" class="btn-sm" style="background:#f59e0b;color:#fff;border-radius:6px;padding:2px 8px;font-size:11px;cursor:pointer;border:none" onclick="updateBostaOrder(${o.id})" title="تحديث الشحنة على بوسطة"><i class="fas fa-sync-alt"></i> تحديث</button>
                </div>
            </div>
        ` : `
            <button type="button" class="btn-sm" style="background:#0d9488;color:#fff;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer;border:none" onclick="sendOrderToBostaAndPrint(${o.id})" title="إرسال الشحنة لبوسطة"><i class="fas fa-truck"></i> إرسال لبوسطة</button>
        `}</td>
        <td>${new Date(o.created_at).toLocaleDateString('ar')}</td>
        <td><button class="btn-sm btn-edit" onclick="viewOrder(${o.id})"><i class="fas fa-eye"></i></button>
            <button class="btn-sm btn-edit" onclick="openOrderInvoice(${o.id})" title="فاتورة"><i class="fas fa-file-invoice"></i></button>
            <button class="btn-sm btn-delete" onclick="deleteOrder(${o.id}, '${o.order_number}')" title="حذف"><i class="fas fa-trash"></i></button></td>
    </tr>`;
    }).join('') : '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--muted)">لا توجد طلبات</td></tr>';
}

function printBostaAwb(deliveryId, orderId) {
    const q = new URLSearchParams();
    if (orderId) q.set('order_id', String(orderId));
    else if (deliveryId) q.set('id', String(deliveryId));
    else {
        toast('لا يوجد رقم بوليصة أو طلب متاح', 'error');
        return;
    }
    q.set('_t', String(Date.now()));
    const url = `/api/bosta-awb?${q.toString()}`;
    window.open(url, '_blank');
}

const _bostaInFlight = new Set();

async function sendOrderToBostaAndPrint(orderId) {
    const lockKey = `send:${orderId}`;
    if (_bostaInFlight.has(lockKey)) return;
    _bostaInFlight.add(lockKey);
    try {
        toast('جارٍ إرسال الشحنة لبوسطة وتجهيز البوليصة…');
        const res = await fetch('/api/bosta-create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_id: orderId }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'فشل الإرسال لبوسطة');
        const targetId = data.delivery_id || data.tracking_number;
        toast(`✅ تم تسجيل الشحنة على بوسطة: ${data.tracking_number || targetId}`);
        closeModal();
        loadOrders(document.querySelector('#page-orders .filter-bar .filter-btn.active')?.dataset.status || 'all');
        if (targetId) {
            printBostaAwb(targetId);
        }
    } catch (e) {
        toast('بوسطة: ' + (e.message || e), 'error');
    } finally {
        _bostaInFlight.delete(lockKey);
    }
}

async function sendOrderToBosta(orderId) {
    return sendOrderToBostaAndPrint(orderId);
}

function sendOrderToBostaAuto(orderId) {
    sendOrderToBostaAndPrint(orderId);
}

async function updateBostaOrder(orderId) {
    const lockKey = `upd:${orderId}`;
    if (_bostaInFlight.has(lockKey)) return;
    _bostaInFlight.add(lockKey);
    try {
        toast('جارٍ تحديث بيانات الشحنة على بوسطة…');
        const res = await fetch('/api/bosta-create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_id: orderId, force_update: true }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'تعذّر تحديث الشحنة على بوسطة');
        toast('✅ تم تحديث بيانات الشحنة في بوسطة بنجاح، يمكنك طباعة البوليصة الآن');
        loadOrders(document.querySelector('#page-orders .filter-bar .filter-btn.active')?.dataset.status || 'all');
    } catch (e) {
        toast('بوسطة: ' + (e.message || e), 'error');
    } finally {
        _bostaInFlight.delete(lockKey);
    }
}

function openBostaPickupModal() {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const formatDate = (d) => d.toISOString().split('T')[0];

    openModal('🚚 طلب مندوب بوسطة للاستلام (Pickup)', `
        <div style="font-family:inherit;text-align:right">
            <p style="margin-bottom:14px;color:var(--muted);font-size:13px;line-height:1.6">
                عنوان الاستلام المسجل: <br>
                <strong style="color:var(--text)">مدينة 6 أكتوبر - الحي الأول - المجاورة 6 - عمارة 1268 - شقة 1</strong>
            </p>
            <div class="form-group" style="margin-bottom:12px">
                <label style="font-weight:700">تاريخ وصول المندوب:</label>
                <select id="pickupDateSelect" class="form-control" style="width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:8px">
                    <option value="${formatDate(today)}">اليوم (${formatDate(today)})</option>
                    <option value="${formatDate(tomorrow)}" selected>غداً (${formatDate(tomorrow)})</option>
                </select>
            </div>
            <div class="form-group" style="margin-bottom:12px">
                <label style="font-weight:700">الفترة الزمنية المفضلة:</label>
                <select id="pickupTimeSlotSelect" class="form-control" style="width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:8px">
                    <option value="10:00 to 13:00">صباحاً (10:00 ص - 1:00 ظ)</option>
                    <option value="13:00 to 16:00">ظهراً (1:00 ظ - 4:00 ع)</option>
                </select>
            </div>
            <div class="form-group" style="margin-bottom:16px">
                <label style="font-weight:700">ملاحظات للمندوب (اختياري):</label>
                <input type="text" id="pickupNotesInput" placeholder="مثال: الاتصال عند الوصول على 01210021115" style="width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:8px">
            </div>
            <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px">
                <button type="button" class="btn-primary" style="background:#6b7280" onclick="closeModal()">إلغاء</button>
                <button type="button" class="btn-primary" style="background:#0d9488" id="confirmPickupBtn" onclick="submitBostaPickup()"><i class="fas fa-check"></i> تأكيد حجز المندوب</button>
            </div>
        </div>
    `);
}

async function submitBostaPickup() {
    const btn = document.getElementById('confirmPickupBtn');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جارٍ الحجز…';
    }
    const scheduledDate = document.getElementById('pickupDateSelect')?.value;
    const scheduledTimeSlot = document.getElementById('pickupTimeSlotSelect')?.value;
    const notes = document.getElementById('pickupNotesInput')?.value;

    try {
        const res = await fetch('/api/bosta-pickup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scheduledDate, scheduledTimeSlot, notes }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'تعذر حجز المندوب');
        closeModal();
        const puid = data.puid || data.pickup?.puid || '';
        toast(`✅ تم حجز المندوب بنجاح ليوم ${scheduledDate} ${puid ? '(رقم الحجز: ' + puid + ')' : ''}`);
    } catch (e) {
        toast('بوسطة: ' + (e.message || e), 'error');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check"></i> تأكيد حجز المندوب';
        }
    }
}

async function deleteOrder(id, orderNumber) {
    if (!confirm(`متأكدة إنك عايزة تحذفي الطلب ${orderNumber}؟ الإجراء ده نهائي ومش هينفع يترجع.`)) return;
    try {
        let orderRow = null;
        try {
            const rows = await api('orders', 'GET', null, `?id=eq.${id}&select=order_number,customer_name,customer_phone,total,status`);
            orderRow = Array.isArray(rows) ? rows[0] : null;
        } catch {}

        let bostaTerminated = false;
        try {
            const cRes = await fetch('/api/send-telegram?action=bosta-cancel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: id, orderNumber })
            });
            const cData = await cRes.json().catch(() => null);
            if (cData?.terminated) bostaTerminated = true;
        } catch { /* best-effort */ }

        await api('orders', 'DELETE', null, `?id=eq.${id}`);

        logAdminActivity({
            action_type: 'DELETE',
            entity_type: 'order',
            entity_ref: orderNumber,
            summary: `تم حذف الطلب ${orderNumber} للعميل (${orderRow?.customer_name || 'بدون اسم'}) بمبلغ ${orderRow?.total || 0} ج.م${bostaTerminated ? ' (مع إلغاء شحنة بوسطة)' : ''}`,
            details: { order: orderRow, id, bostaTerminated }
        });

        toast(`تم حذف الطلب ${orderNumber}${bostaTerminated ? ' — وتم إلغاء الشحنة من بوسطة ✅' : ''}`);
        loadOrders();
    } catch (e) {
        toast('تعذّر حذف الطلب: ' + e.message);
    }
}

async function updateOrderStatus(id, status) {
    await api('orders', 'PATCH', { status, updated_at: new Date().toISOString() }, `?id=eq.${id}`);
    
    try {
        const rows = await api('orders', 'GET', null, `?id=eq.${id}&select=order_number,customer_name,total`);
        const row = Array.isArray(rows) ? rows[0] : null;
        if (row?.order_number) {
            logAdminActivity({
                action_type: 'UPDATE',
                entity_type: 'order',
                entity_ref: row.order_number,
                summary: `تعديل حالة الطلب ${row.order_number} إلى [${statusAr(status)}] للعميل (${row.customer_name || '—'})`,
                details: { new_status: status, total: row.total, customer_name: row.customer_name }
            });
            if (status === 'cancelled' || status === 'returned') {
                fetch('/api/send-telegram', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        admin_alert: 'order_status',
                        status,
                        order_number: row.order_number,
                        customer_name: row.customer_name || null,
                        total: row.total ?? null,
                    }),
                }).catch(() => {});
            }
        }
    } catch { /* best-effort logging and alerts */ }
    let msg = 'تم تحديث حالة الطلب';
    if (status === 'confirmed') {
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/create_invoice_from_order`, {
                method: 'POST', headers: await authHeaders(), body: JSON.stringify({ p_order_id: id })
            });
            const data = await res.json();
            if (data?.invoice_number && data.created) msg += ` — فاتورة ${data.invoice_number}`;
        } catch { /* trigger may have already created it */ }
    }
    if (status === 'cancelled') {
        try {
            const cRes = await fetch('/api/send-telegram?action=bosta-cancel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: id })
            });
            const cData = await cRes.json().catch(() => null);
            if (cData?.terminated) msg += ' — تم إلغاء الشحنة في بوسطة';
        } catch { /* best-effort */ }
    }
    if (status === 'delivered') {
        try {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/award_order_rewards`, {
                method: 'POST',
                headers: await authHeaders(),
                body: JSON.stringify({ p_order_id: id })
            });
            const data = await res.json();
            if (data?.points > 0) msg += ` — ${data.points} نقطة مكافآت`;
        } catch { /* migration 013 may not be applied yet */ }
    }
    toast(msg);
}

function paymentStatusAr(s) {
    const map = { pending: 'بانتظار التأكيد', awaiting_review: 'بانتظار مراجعة الإيصال', confirmed: 'تم التأكيد' };
    return map[s] || s;
}

async function viewOrder(id) {
    const [o] = await api('orders', 'GET', null, `?id=eq.${id}`);
    const items = await api('order_items', 'GET', null, `?order_id=eq.${id}`);
    const proofHtml = o.payment_proof_url
        ? `<div><strong>إيصال التحويل:</strong><br><a href="${o.payment_proof_url}" target="_blank" rel="noopener noreferrer"><img src="${o.payment_proof_url}" style="max-width:100%;max-height:200px;border-radius:10px;margin-top:8px"></a></div>
           ${o.payment_status !== 'confirmed' ? `<button class="btn-primary" style="margin-top:12px" onclick="confirmOrderPayment(${o.id}, '${o.order_number}')"><i class="fas fa-check"></i> تأكيد الطلب${o.deposit_amount > 0 ? ` (${o.deposit_amount} ج.م)` : ''}</button>` : ''}`
        : '<div><strong>إيصال:</strong> لم يُرفع بعد</div>';
    openModal('تفاصيل الطلب #' + o.order_number, `
        <div style="display:flex;flex-direction:column;gap:12px">
            <div><strong>العميل:</strong> ${o.customer_name || '-'}</div>
            <div><strong>الهاتف:</strong> ${o.customer_phone || '-'}</div>
            <div><strong>العنوان:</strong> ${o.address || '-'}${o.city ? '، ' + o.city : ''}${o.governorate ? ' — ' + o.governorate : ''}</div>
            <div><strong>طريقة الدفع:</strong> ${o.payment_method}</div>
            <div><strong>حالة الدفع:</strong> <span class="status ${o.payment_status === 'confirmed' ? 'active' : 'pending'}">${paymentStatusAr(o.payment_status)}</span></div>
            <div><strong>حالة الطلب:</strong> <span class="status ${o.status}">${statusAr(o.status)}</span></div>
            ${o.bosta_tracking_number ? `<div><strong>بوسطة:</strong> ${o.bosta_tracking_number}${o.bosta_status ? ' — ' + o.bosta_status : ''}</div>` : ''}
            ${proofHtml}
            ${(!o.payment_proof_url && o.payment_status !== 'confirmed') ? `<button class="btn-primary" style="margin-top:4px" onclick="confirmOrderPayment(${o.id}, '${o.order_number}')"><i class="fas fa-check"></i> تأكيد الطلب</button>` : ''}
            <hr style="border:none;border-top:1px solid var(--border)">
            <h4>المنتجات:</h4>
            ${items.map(i => `<div style="display:flex;justify-content:space-between"><span>${i.product_name} x${i.quantity}</span><strong>${i.total} ج.م</strong></div>`).join('')}
            <hr style="border:none;border-top:1px solid var(--border)">
            <div style="display:flex;justify-content:space-between;font-size:18px"><strong>الإجمالي</strong><strong style="color:var(--purple)">${o.total} ج.م</strong></div>
            ${!o.bosta_delivery_id ? `
                <button class="btn-primary" style="margin-top:12px;background:var(--teal,#0d9488)" onclick="sendOrderToBostaAndPrint(${o.id})"><i class="fas fa-truck"></i> إرسال لبوسطة وطباعة البوليصة</button>
            ` : `
                <div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap">
                    <p style="margin:0;color:#059669;font-weight:700;font-size:13px">✓ مُرسَل لبوسطة: ${o.bosta_tracking_number || ''}</p>
                    <button type="button" class="btn-primary" style="background:#2563eb;padding:6px 14px;font-size:13px" onclick="printBostaAwb('${o.bosta_delivery_id || o.bosta_tracking_number}', ${o.id})"><i class="fas fa-print"></i> طباعة بوليصة بوسطة</button>
                    <button type="button" class="btn-sm" style="background:#f59e0b;color:#fff;padding:6px 12px;border-radius:6px;font-size:12px;cursor:pointer;border:none;font-weight:700" onclick="updateBostaOrder(${o.id})" title="تحديث بيانات الشحنة على بوسطة"><i class="fas fa-sync-alt"></i> تحديث بوسطة</button>
                </div>
            `}
            <button class="btn-primary" style="margin-top:16px" onclick="closeModal(); openOrderInvoice(${o.id})"><i class="fas fa-file-invoice"></i> إصدار / طباعة فاتورة</button>
        </div>
    `);
}

async function confirmOrderPayment(id, orderNumber) {
    const confirmRes = await fetch('/api/send-telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm_order_number: orderNumber })
    }).then(r => r.json()).catch(() => null);

    if (!confirmRes?.ok) {
        // Confirm endpoint unreachable/misconfigured — still update the
        // order status directly so the admin isn't stuck, just without
        // the customer auto-notify.
        await api('orders', 'PATCH', {
            payment_status: 'confirmed',
            status: 'confirmed',
            updated_at: new Date().toISOString()
        }, `?id=eq.${id}`);
    }
    let msg = 'تم تأكيد الحجز';
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/create_invoice_from_order`, {
            method: 'POST', headers: await authHeaders(), body: JSON.stringify({ p_order_id: id })
        });
        const data = await res.json();
        if (data?.invoice_number) msg += ` — فاتورة ${data.invoice_number}`;
    } catch { /* ok */ }
    toast(msg);
    closeModal();
    loadOrders(document.querySelector('.filter-btn.active')?.dataset.status || 'all');
}

// Order filter buttons only (not banner tabs)
document.querySelectorAll('#page-orders .filter-bar .filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('#page-orders .filter-bar .filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        loadOrders(btn.dataset.status || 'all');
    });
});

// ===== JUMIA ORDERS =====
function fmtJumiaDate(v) {
    if (!v) return '—';
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return String(v);
    return d.toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
}

function jumiaStatusBadge(status) {
    const s = String(status || '').toUpperCase();
    if (s.includes('PENDING') || s.includes('معلق')) return '<span class="status status-pending" style="background:#fef3c7;color:#92400e;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600">معلق (Pending)</span>';
    if (s.includes('READY') || s.includes('PACKED') || s.includes('جاهز')) return '<span class="status status-ready" style="background:#dbeafe;color:#1e40af;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600">جاهز للشحن 📦</span>';
    if (s.includes('SHIPPED') || s.includes('مشحون')) return '<span class="status status-shipped" style="background:#ede9fe;color:#5b21b6;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600">مشحون 🚚</span>';
    if (s.includes('DELIVERED') || s.includes('تم التوصيل')) return '<span class="status status-delivered" style="background:#dcfce7;color:#166534;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600">تم التوصيل ✓</span>';
    if (s.includes('CANCEL') || s.includes('ملغي')) return '<span class="status status-cancelled" style="background:#fee2e2;color:#991b1b;padding:4px 8px;border-radius:6px;font-size:12px;font-weight:600">ملغي ✕</span>';
    return `<span class="status" style="padding:4px 8px;border-radius:6px;font-size:12px">${status || '—'}</span>`;
}

async function loadJumiaOrders() {
    const tb = document.getElementById('jumiaOrdersTable');
    const meta = document.getElementById('adminJumiaMeta');
    if (!tb) return;
    tb.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--muted)">جارٍ سحب الطلبات من جوميا…</td></tr>';
    if (meta) meta.textContent = '';
    const days = Number(document.getElementById('adminJumiaDays')?.value || 30);
    try {
        const headers = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=jumia-orders&days=${days}&size=50&items=1`, { headers });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        const orders = data.orders || [];
        if (meta) meta.textContent = `${orders.length} طلب · آخر ${days} يوم`;
        tb.innerHTML = orders.length
            ? orders.map((o) => {
                const total = o.total != null ? `${Number(o.total).toLocaleString('ar-EG')} ${o.currency || 'EGP'}` : '—';
                const orderNum = o.order_number || o.raw?.number || o.id;
                const isPending = String(o.status || '').toUpperCase().includes('PENDING');

                let itemsHtml = '<span style="font-size:12px;color:var(--muted)">—</span>';
                if (o.items && o.items.length) {
                    const grouped = {};
                    for (const it of o.items) {
                        const name = (it.name || it.productName || it.title || it.sellerSku || 'منتج').trim();
                        const price = it.price != null ? `${it.price} ج` : '';
                        const key = `${name}__${price}`;
                        if (!grouped[key]) grouped[key] = { name, price, qty: 0 };
                        grouped[key].qty += (it.quantity || 1);
                    }
                    itemsHtml = Object.values(grouped).map((g) => {
                        return `<div style="font-size:12px;margin-bottom:4px;line-height:1.4">
                            <strong style="color:var(--primary);font-size:13px">${g.qty}×</strong> ${g.name}
                            ${g.price ? `<span style="font-size:11px;color:var(--muted)">(${g.price}/قطعة)</span>` : ''}
                        </div>`;
                    }).join('');
                } else if (o.items_count) {
                    itemsHtml = `<span style="font-size:12px;color:var(--muted)">${o.items_count} عناصر</span>`;
                }

                return `<tr>
                    <td dir="ltr" style="vertical-align:top">
                        <strong style="font-size:14px;color:var(--primary);display:block">${orderNum}</strong>
                        ${o.raw?.number && o.raw?.number !== o.id ? `<span style="font-size:11px;color:var(--muted);display:block">ID: ${o.id.slice(0, 8)}…</span>` : ''}
                        <a href="https://sellercenter.jumia.com.eg/order/index" target="_blank" rel="noopener" style="font-size:11px;color:#f68b1e;display:inline-flex;align-items:center;gap:4px;margin-top:6px;font-weight:600;text-decoration:none">
                            <i class="fas fa-external-link-alt"></i> في جوميا
                        </a>
                    </td>
                    <td style="vertical-align:top">
                        <div style="font-weight:700;font-size:13px">${o.customer_name || '—'}</div>
                        <div style="font-size:12px;color:var(--muted);margin-top:4px;line-height:1.4">${o.customer_address || o.country || '—'}</div>
                        ${o.customer_phone ? `<div dir="ltr" style="font-size:12px;color:var(--primary);margin-top:4px">${o.customer_phone}</div>` : ''}
                    </td>
                    <td style="vertical-align:top;max-width:240px">${itemsHtml}</td>
                    <td style="vertical-align:top"><strong style="font-size:14px">${total}</strong></td>
                    <td style="vertical-align:top">${jumiaStatusBadge(o.status)}</td>
                    <td style="vertical-align:top;font-size:12px">${fmtJumiaDate(o.created_at)}</td>
                    <td style="vertical-align:top;white-space:nowrap">
                        <div style="display:flex;flex-direction:column;gap:6px">
                            ${isPending ? `
                                <button class="btn-primary" style="padding:6px 10px;font-size:12px;background:#f68b1e;border-color:#f68b1e;color:#fff" onclick="handleJumiaReadyToShip('${o.id}', this)">
                                    <i class="fas fa-box"></i> جاهز للشحن
                                </button>
                            ` : ''}
                            <button class="btn-primary btn-outline" style="padding:6px 10px;font-size:12px" onclick="handleJumiaPrintLabel('${o.id}', this)">
                                <i class="fas fa-print"></i> البوليصة
                            </button>
                        </div>
                    </td>
                </tr>`;
            }).join('')
            : '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--muted)">لا توجد طلبات جوميا في الفترة المحددة</td></tr>';
    } catch (e) {
        console.error(e);
        tb.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:40px;color:#c0392b">تعذّر السحب: ${e.message || e}</td></tr>`;
        toast(e.message || 'فشل سحب طلبات جوميا', 'error');
    }
}

window.handleJumiaReadyToShip = async function(orderId, btn) {
    if (!confirm('هل تريد تأكيد الطلب وتجهيزه للشحن عبر جوميا؟')) return;
    const origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جارٍ الإرسال…';
    try {
        const headers = await authHeaders();
        const res = await fetch('/api/integrations-status?action=jumia-ready-to-ship', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_id: orderId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || 'فشل التحديث لجاهز للشحن');
        toast('تم تأكيد الطلب كـ "جاهز للشحن" في جوميا بنجاح 📦', 'success');
        loadJumiaOrders();
    } catch (e) {
        console.error(e);
        toast(e.message || 'تعذّر إرسال جاهز للشحن لجوميا', 'error');
        btn.disabled = false;
        btn.innerHTML = origHtml;
    }
};

window.handleJumiaPrintLabel = async function(orderId, btn) {
    const origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جارٍ سحب البوليصة…';
    try {
        const headers = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=jumia-shipping-label&order_id=${encodeURIComponent(orderId)}`, {
            headers,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || 'فشل سحب بوليصة جوميا');
        
        const labelB64 = (data.result?.success?.labels || []).map((l) => l.label).find(Boolean);
        const docUrl = data.result?.url || data.result?.documentUrl || data.result?.document?.url || data.result?.pdfUrl;
        if (labelB64) {
            const bytes = Uint8Array.from(atob(labelB64), (ch) => ch.charCodeAt(0));
            window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank');
        } else if (docUrl) {
            window.open(docUrl, '_blank');
        } else if (data.result?.content || data.result?.file) {
            const base64 = data.result.content || data.result.file;
            const win = window.open();
            win.document.write(`<iframe src="data:application/pdf;base64,${base64}" frameborder="0" style="border:0; top:0; left:0; width:100%; height:100%;" allowfullscreen></iframe>`);
        } else {
            toast('تم تجهيز المستند، جاري الفتح في جوميا…', 'info');
            window.open('https://sellercenter.jumia.com.eg/order/index', '_blank');
        }
    } catch (e) {
        console.error(e);
        toast(e.message || 'تعذّر جلب البوليصة', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = origHtml;
    }
};

document.getElementById('adminJumiaRefreshBtn')?.addEventListener('click', () => loadJumiaOrders());
document.getElementById('adminJumiaDays')?.addEventListener('change', () => loadJumiaOrders());

function jumiaMatchLabel(m) {
    const map = {
        manual: 'يدوي',
        alias: 'تلقائي',
        slug: 'slug',
        fuzzy: 'تقريبي',
        name: 'بالاسم',
        'manual-unresolved': 'SKU يدوي ناقص',
    };
    return map[m] || (m || '—');
}

async function loadJumiaStock() {
    const tb = document.getElementById('jumiaStockTable');
    const meta = document.getElementById('adminJumiaStockMeta');
    if (!tb) return;
    tb.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--muted)">جارٍ مقارنة المخزون…</td></tr>';
    if (meta) meta.textContent = '';
    try {
        const headers = await authHeaders();
        const res = await fetch('/api/integrations-status?action=jumia-stock', { headers });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        const s = data.summary || {};
        if (meta) {
            meta.textContent = `مونتانيا ${s.montana_count ?? 0} · جوميا ${s.jumia_count ?? 0} · مربوط ${s.matched ?? 0} · فروقات ${s.mismatched ?? 0}`;
        }
        const rows = data.rows || [];
        tb.innerHTML = rows.length
            ? rows.map((r) => {
                const delta = r.delta == null ? '—' : r.delta;
                const deltaStyle = r.delta && r.delta !== 0 ? 'color:#c0392b;font-weight:700' : '';
                return `<tr>
                    <td><strong>${r.montana_name || r.jumia_name || '—'}</strong></td>
                    <td dir="ltr">${r.slug || '—'}</td>
                    <td>${r.montana_stock != null ? Number(r.montana_stock).toLocaleString('ar-EG') : '—'}</td>
                    <td dir="ltr">${r.jumia_sellerSku || '—'}</td>
                    <td>${r.jumia_stock != null ? Number(r.jumia_stock).toLocaleString('ar-EG') : '—'}</td>
                    <td style="${deltaStyle}">${delta}</td>
                    <td>${jumiaMatchLabel(r.match)}${r.can_push ? '' : ' · ناقص'}</td>
                </tr>`;
            }).join('')
            : '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--muted)">لا توجد أصناف</td></tr>';
    } catch (e) {
        console.error(e);
        tb.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:40px;color:#c0392b">${e.message || e}</td></tr>`;
        toast(e.message || 'فشل مقارنة المخزون', 'error');
    }
}

async function pushJumiaStock() {
    if (!confirm('هتدفع مخزون الموقع لجوميا (الفروقات فقط). متأكد؟')) return;
    const btn = document.getElementById('adminJumiaStockPushBtn');
    if (btn) btn.disabled = true;
    try {
        const headers = await authHeaders();
        const res = await fetch('/api/integrations-status?action=jumia-stock-push', {
            method: 'POST',
            headers,
            body: JSON.stringify({ onlyMismatched: true }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        toast(data.pushed ? `تم إرسال ${data.pushed} صنف (Feed: ${data.feedId || '—'})` : (data.message || 'لا فروقات'), 'success');
        await loadJumiaStock();
    } catch (e) {
        console.error(e);
        toast(e.message || 'فشل دفع المخزون', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

document.getElementById('adminJumiaStockRefreshBtn')?.addEventListener('click', () => loadJumiaStock());

async function loadAmazonOrders() {
    const tb = document.getElementById('amazonOrdersTable');
    const meta = document.getElementById('adminAmazonMeta');
    if (!tb) return;
    tb.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--muted)">جارٍ سحب الطلبات من أمازون…</td></tr>';
    const days = Number(document.getElementById('adminAmazonDays')?.value || 30);
    try {
        const headers = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=amazon-orders&days=${days}&size=50`, { headers });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        const orders = data.orders || [];
        if (meta) {
            meta.textContent = `${orders.length} طلب · marketplace ${data.marketplace_id || 'EG'}`;
        }
        tb.innerHTML = orders.length
            ? orders.map((o) => {
                const total = o.total != null
                    ? `${Number(o.total).toLocaleString('ar-EG')} ${o.currency || 'EGP'}`
                    : '—';
                const d = o.created_at ? new Date(o.created_at).toLocaleString('ar-EG') : '—';
                const oid = escapeHtml(o.id || '');
                const isMfn = String(o.fulfillment || '').toUpperCase() !== 'AFN';
                return `<tr>
                    <td dir="ltr"><strong>${oid || '—'}</strong></td>
                    <td>${escapeHtml(o.fulfillment || '—')}</td>
                    <td>${total}</td>
                    <td>${escapeHtml(o.status || '—')}</td>
                    <td>${d}</td>
                    <td style="white-space:nowrap;display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn-primary btn-outline" style="font-size:11.5px;padding:5px 9px;" onclick="showAmazonOrderItems('${oid}')"><i class="fas fa-list"></i> المنتجات</button>
                        ${isMfn ? `<button type="button" class="btn-primary" style="font-size:11.5px;padding:5px 9px;" onclick="openAmazonEasyShipModal('${oid}')"><i class="fas fa-truck"></i> طلب مندوب</button>
                        <button type="button" class="btn-primary btn-outline" style="font-size:11.5px;padding:5px 9px;" onclick="printAmazonEasyShipLabel('${oid}')"><i class="fas fa-print"></i> البوليصة</button>` : ''}
                        <a href="https://sellercentral.amazon.eg/orders-v3/order/${oid}" target="_blank" rel="noopener" class="btn-primary btn-outline" style="font-size:11.5px;padding:5px 9px;text-decoration:none;"><i class="fas fa-external-link-alt"></i> أمازون</a>
                    </td>
                </tr>`;
            }).join('')
            : '<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--muted)">لا توجد طلبات أمازون في الفترة المحددة</td></tr>';
    } catch (e) {
        console.error(e);
        tb.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--danger)">${e.message || 'فشل سحب طلبات أمازون'}</td></tr>`;
        toast(e.message || 'فشل سحب طلبات أمازون', 'error');
    }
}

async function showAmazonOrderItems(orderId) {
    const drawer = document.getElementById('amazonOrderDrawer');
    if (!drawer) return;
    drawer.style.display = 'block';
    drawer.innerHTML = `<div style="font-size:13px;"><i class="fas fa-spinner fa-spin"></i> جاري تحميل منتجات الطلب <strong dir="ltr">${escapeHtml(orderId)}</strong>…</div>`;
    try {
        const headers = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=amazon-order-items&orderId=${encodeURIComponent(orderId)}`, { headers });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        const items = data.items || [];
        drawer.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <h4 style="margin:0;font-size:14px;">منتجات طلب أمازون <span dir="ltr">${escapeHtml(orderId)}</span></h4>
                <button type="button" class="btn-primary btn-outline" style="padding:4px 10px;font-size:12px;" onclick="document.getElementById('amazonOrderDrawer').style.display='none'">إغلاق</button>
            </div>
            ${items.length ? items.map(it => `
                <div style="padding:8px 10px;border-radius:8px;background:var(--bg-soft,#f8fafc);margin-bottom:6px;display:flex;justify-content:space-between;gap:12px;font-size:13px;">
                    <div><strong>${escapeHtml(it.title || it.sku)}</strong> <span style="opacity:.7">(SKU: ${escapeHtml(it.sku)} · ASIN: ${escapeHtml(it.asin)})</span></div>
                    <div style="white-space:nowrap;">الكمية: <strong>${it.qtyOrdered}</strong> · ${it.price != null ? `${it.price} ${escapeHtml(it.currency)}` : ''}</div>
                </div>
            `).join('') : '<p style="margin:0;font-size:13px;opacity:.7;">لم يتم العثور على أصناف لهذا الطلب.</p>'}`;
    } catch (e) {
        drawer.innerHTML = `<div style="color:var(--danger);font-size:13px;">تعذر جلب المنتجات: ${escapeHtml(e.message)}</div>`;
    }
}

async function openAmazonEasyShipModal(orderId) {
    const drawer = document.getElementById('amazonOrderDrawer');
    if (!drawer) return;
    drawer.style.display = 'block';
    drawer.innerHTML = `<div style="font-size:13px;"><i class="fas fa-spinner fa-spin"></i> جاري فحص مواعيد مندوب أمازون (Easy Ship) للطلب <strong dir="ltr">${escapeHtml(orderId)}</strong>…</div>`;
    try {
        const headers = { ...(await authHeaders()), 'Content-Type': 'application/json' };
        const res = await fetch('/api/integrations-status?action=amazon-easyship-slots', {
            method: 'POST',
            headers,
            body: JSON.stringify({ amazonOrderId: orderId, lengthCm: 20, widthCm: 15, heightCm: 10, weightGrams: 400 }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        const slots = data.result?.timeSlots || data.result?.payload?.timeSlots || [];
        if (!slots.length) {
            drawer.innerHTML = `<div style="font-size:13px;">لا توجد مواعيد متاحة حالياً عبر API لهذا الطلب. <a href="https://sellercentral.amazon.eg/orders-v3/order/${escapeHtml(orderId)}" target="_blank" rel="noopener">افتح الطلب في Seller Central</a></div>`;
            return;
        }
        drawer.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <h4 style="margin:0;font-size:14px;">اختيار ميعاد مندوب أمازون للطلب <span dir="ltr">${escapeHtml(orderId)}</span></h4>
                <button type="button" class="btn-primary btn-outline" style="padding:4px 10px;font-size:12px;" onclick="document.getElementById('amazonOrderDrawer').style.display='none'">إغلاق</button>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                <select id="easyShipSlotSelect" style="padding:8px 10px;border-radius:8px;border:1px solid var(--border);min-width:260px;">
                    ${slots.map(s => `<option value="${escapeHtml(s.slotId)}">${escapeHtml(new Date(s.startTime).toLocaleString('ar-EG'))} → ${escapeHtml(new Date(s.endTime).toLocaleTimeString('ar-EG'))}</option>`).join('')}
                </select>
                <button type="button" class="btn-primary" onclick="confirmAmazonEasyShip('${escapeHtml(orderId)}')"><i class="fas fa-check"></i> تأكيد طلب المندوب</button>
            </div>`;
    } catch (e) {
        drawer.innerHTML = `<div style="font-size:13px;color:var(--danger);">تعذر جلب مواعيد Easy Ship: ${escapeHtml(e.message)}<br><small style="color:var(--muted)">لو حساب المطور محتاج تفعيل صلاحية Easy Ship على أمازون، تقدر تطلب المندوب مباشرة من <a href="https://sellercentral.amazon.eg/orders-v3/order/${escapeHtml(orderId)}" target="_blank" rel="noopener">Seller Central</a>.</small></div>`;
    }
}

async function confirmAmazonEasyShip(orderId) {
    const slotId = document.getElementById('easyShipSlotSelect')?.value;
    if (!slotId) return;
    try {
        const headers = { ...(await authHeaders()), 'Content-Type': 'application/json' };
        const res = await fetch('/api/integrations-status?action=amazon-easyship-schedule', {
            method: 'POST',
            headers,
            body: JSON.stringify({ amazonOrderId: orderId, timeSlotId: slotId, lengthCm: 20, widthCm: 15, heightCm: 10, weightGrams: 400 }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        toast('تم حجز مندوب أمازون بنجاح! تقدر تطبع البوليصة دلوقتي.', 'success');
        loadAmazonOrders();
    } catch (e) {
        toast('فشل حجز المندوب: ' + (e.message || ''), 'error');
    }
}

async function printAmazonEasyShipLabel(orderId) {
    try {
        const headers = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=amazon-easyship-label&orderId=${encodeURIComponent(orderId)}`, { headers });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        if (data.pending) {
            toast(data.message || 'البوليصة قيد التجهيز، جرب بعد ثواني', 'info');
            return;
        }
        if (data.url) {
            window.open(data.url, '_blank', 'noopener');
        } else {
            toast('لم يرجع رابط البوليصة من أمازون', 'error');
        }
    } catch (e) {
        toast('تعذر طباعة البوليصة: ' + (e.message || ''), 'error');
    }
}

document.getElementById('adminAmazonRefreshBtn')?.addEventListener('click', () => loadAmazonOrders());
document.getElementById('adminAmazonDays')?.addEventListener('change', () => loadAmazonOrders());

async function loadAmazonStock() {
    const tb = document.getElementById('amazonStockTable');
    const meta = document.getElementById('adminAmazonStockMeta');
    if (!tb) return;
    tb.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--muted)">جارٍ المقارنة…</td></tr>';
    try {
        const headers = await authHeaders();
        const res = await fetch('/api/integrations-status?action=amazon-stock', { headers });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        const s = data.summary || {};
        if (meta) {
            meta.textContent = `مونتانيا ${s.montana_count ?? 0} · أمازون ${s.amazon_count ?? 0} · مربوط ${s.matched ?? 0} · فروقات ${s.mismatched ?? 0}`;
            if (data.errors?.listings) meta.textContent += ` · ${data.errors.listings}`;
        }
        const rows = data.rows || [];
        tb.innerHTML = rows.length
            ? rows.map((r) => {
                const delta = r.delta == null ? '—' : r.delta;
                return `<tr>
                    <td><strong>${r.montana_name || r.amazon_name || '—'}</strong></td>
                    <td dir="ltr">${r.slug || '—'}</td>
                    <td>${r.montana_stock != null ? Number(r.montana_stock).toLocaleString('ar-EG') : '—'}</td>
                    <td dir="ltr">${r.amazon_sellerSku || '—'}</td>
                    <td>${r.amazon_stock != null ? Number(r.amazon_stock).toLocaleString('ar-EG') : '—'}</td>
                    <td>${delta}</td>
                    <td>${jumiaMatchLabel(r.match)}${r.can_push ? '' : ' · ناقص'}</td>
                </tr>`;
            }).join('')
            : '<tr><td colspan="7" class="empty">لا أصناف</td></tr>';
    } catch (e) {
        console.error(e);
        tb.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--danger)">${e.message || 'فشل'}</td></tr>`;
        toast(e.message || 'فشل مقارنة مخزون أمازون', 'error');
    }
}

async function pushAmazonStock() {
    if (!confirm('هتدفع مخزون الموقع لأمازون (الفروقات فقط). متأكد؟')) return;
    const btn = document.getElementById('adminAmazonStockPushBtn');
    if (btn) btn.disabled = true;
    try {
        const headers = await authHeaders();
        const res = await fetch('/api/integrations-status?action=amazon-stock-push', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: '{}',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        toast(
            data.pushed
                ? `تم تحديث ${data.pushed} صنف${data.failed ? ` · فشل ${data.failed}` : ''}`
                : (data.message || 'لا فروقات'),
            data.failed ? 'error' : 'success'
        );
        await loadAmazonStock();
    } catch (e) {
        console.error(e);
        toast(e.message || 'فشل دفع المخزون', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

document.getElementById('adminAmazonStockRefreshBtn')?.addEventListener('click', () => loadAmazonStock());
document.getElementById('adminAmazonStockPushBtn')?.addEventListener('click', () => pushAmazonStock());
document.getElementById('adminJumiaStockPushBtn')?.addEventListener('click', () => pushJumiaStock());

// ===== CUSTOMERS =====
async function loadCustomers() {
    const customers = await api('customers', 'GET', null, '?select=*&order=created_at.desc');
    const tb = document.getElementById('customersTable');
    tb.innerHTML = customers.length ? customers.map(c => `<tr>
        <td><strong>${c.name}</strong></td>
        <td>${c.phone || '-'}</td>
        <td>${c.email || '-'}</td>
        <td><strong style="color:var(--gold)">${c.points}</strong></td>
        <td><span class="status active">${c.tier}</span></td>
        <td>${new Date(c.created_at).toLocaleDateString('ar')}</td>
    </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--muted)">لا يوجد عملاء بعد</td></tr>';
}

// ===== CATEGORIES =====
async function loadCategories() {
    const cats = await api('categories', 'GET', null, '?select=*&order=sort_order');
    const tb = document.getElementById('categoriesTable');
    tb.innerHTML = cats.map(c => `<tr>
        <td><i class="fas ${c.icon}" style="color:${c.color};font-size:20px"></i></td>
        <td><strong>${c.name}</strong></td>
        <td>${c.name_en || '-'}</td>
        <td><span class="status ${c.is_active ? 'active' : 'inactive'}">${c.is_active ? 'مفعل' : 'مخفي'}</span></td>
        <td><div class="action-btns">
            <button class="btn-sm btn-edit" onclick="editCategory(${c.id})"><i class="fas fa-pen"></i></button>
            <button class="btn-sm btn-delete" onclick="deleteCategory(${c.id})"><i class="fas fa-trash"></i></button>
        </div></td>
    </tr>`).join('');
}

function openCategoryModal(cat = null) {
    const c = cat || {};
    openModal(c.id ? 'تعديل القسم' : 'إضافة قسم', `
        <div class="form-group"><label>اسم القسم</label><input id="cName" value="${c.name || ''}"></div>
        <div class="form-group"><label>الاسم بالإنجليزي</label><input id="cNameEn" value="${c.name_en || ''}" dir="ltr"></div>
        <div class="form-row">
            <div class="form-group"><label>الأيقونة (Font Awesome)</label><input id="cIcon" value="${c.icon || 'fa-star'}" dir="ltr"></div>
            <div class="form-group"><label>اللون</label><input type="color" id="cColor" value="${c.color || '#9B6CB8'}"></div>
        </div>
        <button class="btn-primary" onclick="saveCategory(${c.id || 'null'})"><i class="fas fa-save"></i> حفظ القسم</button>
    `);
}

async function editCategory(id) {
    const [c] = await api('categories', 'GET', null, `?id=eq.${id}`);
    if (c) openCategoryModal(c);
}

async function saveCategory(id) {
    const data = {
        name: document.getElementById('cName').value,
        name_en: document.getElementById('cNameEn').value,
        slug: document.getElementById('cNameEn').value.toLowerCase().replace(/\s+/g, '-') || 'cat-' + Date.now(),
        icon: document.getElementById('cIcon').value,
        color: document.getElementById('cColor').value,
    };
    if (id) { await api('categories', 'PATCH', data, `?id=eq.${id}`); toast('تم تعديل القسم'); }
    else { await api('categories', 'POST', data); toast('تم إضافة القسم'); }
    closeModal(); loadCategories();
}

async function deleteCategory(id) {
    if (!confirm('هل أنت متأكد؟')) return;
    await api('categories', 'DELETE', null, `?id=eq.${id}`);
    toast('تم حذف القسم', 'error'); loadCategories();
}

// ===== COUPONS =====
async function loadCoupons() {
    const coupons = await api('coupons', 'GET', null, '?select=*&order=id');
    const tb = document.getElementById('couponsTable');
    tb.innerHTML = coupons.map(c => `<tr>
        <td><strong style="font-family:monospace;letter-spacing:1px">${c.code}</strong></td>
        <td>${c.discount_type === 'percentage' ? 'نسبة' : 'مبلغ ثابت'}</td>
        <td><strong>${c.discount_value}${c.discount_type === 'percentage' ? '%' : ' ج.م'}</strong></td>
        <td>${c.min_order} ج.م</td>
        <td>${c.used_count}/${c.max_uses}</td>
        <td><span class="status ${c.is_active ? 'active' : 'inactive'}">${c.is_active ? 'مفعل' : 'منتهي'}</span></td>
        <td><div class="action-btns">
            <button class="btn-sm btn-delete" onclick="deleteCoupon(${c.id})"><i class="fas fa-trash"></i></button>
        </div></td>
    </tr>`).join('');
}

function openCouponModal() {
    openModal('إضافة كوبون', `
        <div class="form-group"><label>الكود</label><input id="cpCode" dir="ltr" placeholder="MONTANA20" style="text-transform:uppercase"></div>
        <div class="form-row">
            <div class="form-group"><label>النوع</label><select id="cpType"><option value="percentage">نسبة مئوية</option><option value="fixed">مبلغ ثابت</option></select></div>
            <div class="form-group"><label>القيمة</label><input type="number" id="cpValue"></div>
        </div>
        <div class="form-row">
            <div class="form-group"><label>الحد الأدنى للطلب</label><input type="number" id="cpMin" value="0"></div>
            <div class="form-group"><label>عدد الاستخدامات</label><input type="number" id="cpMax" value="100"></div>
        </div>
        <button class="btn-primary" onclick="saveCoupon()"><i class="fas fa-save"></i> إضافة الكوبون</button>
    `);
}

async function saveCoupon() {
    await api('coupons', 'POST', {
        code: document.getElementById('cpCode').value.toUpperCase(),
        discount_type: document.getElementById('cpType').value,
        discount_value: parseFloat(document.getElementById('cpValue').value),
        min_order: parseFloat(document.getElementById('cpMin').value) || 0,
        max_uses: parseInt(document.getElementById('cpMax').value) || 100,
    });
    toast('تم إضافة الكوبون'); closeModal(); loadCoupons();
}

async function deleteCoupon(id) {
    if (!confirm('حذف الكوبون؟')) return;
    await api('coupons', 'DELETE', null, `?id=eq.${id}`);
    toast('تم حذف الكوبون', 'error'); loadCoupons();
}

// ===== REVIEWS =====
async function loadReviews() {
    const reviews = await api('reviews', 'GET', null, '?select=*,products(name)&order=created_at.desc');
    const tb = document.getElementById('reviewsTable');
    tb.innerHTML = reviews.length ? reviews.map(r => `<tr>
        <td>${r.customer_name}</td>
        <td>${r.products?.name || '-'}</td>
        <td>${'⭐'.repeat(r.rating)}</td>
        <td>${r.comment || '-'}</td>
        <td>${new Date(r.created_at).toLocaleDateString('ar')}</td>
        <td><button class="btn-sm btn-delete" onclick="deleteReview(${r.id})"><i class="fas fa-trash"></i></button></td>
    </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--muted)">لا توجد تقييمات</td></tr>';
}

async function deleteReview(id) {
    if (!confirm('حذف التقييم؟')) return;
    await api('reviews', 'DELETE', null, `?id=eq.${id}`);
    toast('تم حذف التقييم', 'error'); loadReviews();
}

// ===== INGREDIENTS =====
async function loadIngredients() {
    const rows = await api('ingredients', 'GET', null, '?select=*&order=sort_order');
    document.getElementById('ingredientsTable').innerHTML = rows.length ? rows.map(r => `<tr>
        <td><strong>${r.name}</strong></td>
        <td dir="ltr">${r.slug}</td>
        <td>${r.sort_order}</td>
        <td><div class="action-btns">
            <button class="btn-sm btn-edit" onclick="editIngredient(${r.id})"><i class="fas fa-pen"></i></button>
            <button class="btn-sm btn-delete" onclick="deleteIngredient(${r.id})"><i class="fas fa-trash"></i></button>
        </div></td>
    </tr>`).join('') : '<tr><td colspan="4" style="text-align:center;padding:40px;color:var(--muted)">لا توجد مكونات</td></tr>';
}

function openIngredientModal(ing = null) {
    const r = ing || {};
    openModal(r.id ? 'تعديل مكون' : 'إضافة مكون', `
        <div class="form-group"><label>الاسم</label><input id="ingName" value="${r.name || ''}"></div>
        <div class="form-group"><label>Slug</label><input id="ingSlug" value="${r.slug || ''}" dir="ltr"></div>
        <div class="form-group"><label>الوصف</label><textarea id="ingDesc">${r.description || ''}</textarea></div>
        <div class="form-group"><label>الترتيب</label><input type="number" id="ingOrder" value="${r.sort_order || 0}"></div>
        <button class="btn-primary" onclick="saveIngredient(${r.id || 'null'})"><i class="fas fa-save"></i> حفظ</button>
    `);
}

async function editIngredient(id) {
    const [r] = await api('ingredients', 'GET', null, `?id=eq.${id}`);
    if (r) openIngredientModal(r);
}

async function saveIngredient(id) {
    const data = {
        name: document.getElementById('ingName').value,
        slug: document.getElementById('ingSlug').value || document.getElementById('ingName').value.replace(/\s+/g, '-'),
        description: document.getElementById('ingDesc').value,
        sort_order: parseInt(document.getElementById('ingOrder').value) || 0
    };
    if (id) { await api('ingredients', 'PATCH', data, `?id=eq.${id}`); toast('تم التعديل'); }
    else { await api('ingredients', 'POST', data); toast('تم الإضافة'); }
    closeModal(); loadIngredients();
}

async function deleteIngredient(id) {
    if (!confirm('حذف المكون؟')) return;
    await api('ingredients', 'DELETE', null, `?id=eq.${id}`);
    toast('تم الحذف', 'error'); loadIngredients();
}

// ===== SHIPPING RATES =====
async function loadShippingRates() {
    const rows = await api('shipping_rates', 'GET', null, '?select=*&order=sort_order');
    document.getElementById('shippingTable').innerHTML = rows.map(r => `<tr>
        <td>${r.governorate}</td>
        <td><input type="number" value="${r.cost}" style="width:80px;padding:6px" onchange="updateShippingCost(${r.id}, this.value)"></td>
        <td><span class="status ${r.is_active ? 'active' : 'inactive'}">${r.is_active ? 'نشط' : 'معطل'}</span></td>
        <td><button class="btn-sm btn-edit" onclick="toggleShipping(${r.id}, ${!r.is_active})">${r.is_active ? 'تعطيل' : 'تفعيل'}</button></td>
    </tr>`).join('');
}

async function updateShippingCost(id, cost) {
    await api('shipping_rates', 'PATCH', { cost: parseFloat(cost) || 0 }, `?id=eq.${id}`);
    toast('تم تحديث السعر');
}

async function toggleShipping(id, active) {
    await api('shipping_rates', 'PATCH', { is_active: active }, `?id=eq.${id}`);
    loadShippingRates();
}

// ===== CONTACT MESSAGES =====
async function loadMessages() {
    const rows = await api('contact_messages', 'GET', null, '?select=*&order=created_at.desc&limit=100');
    document.getElementById('messagesTable').innerHTML = rows.length ? rows.map(m => `<tr>
        <td>${m.name}</td>
        <td dir="ltr">${m.email}</td>
        <td>${m.subject}</td>
        <td style="max-width:240px;white-space:pre-wrap;font-size:12px">${m.message}</td>
        <td>${new Date(m.created_at).toLocaleDateString('ar')}</td>
    </tr>`).join('') : '<tr><td colspan="5" style="text-align:center;padding:40px;color:var(--muted)">لا توجد رسائل</td></tr>';
}

async function loadReturns() {
    const rows = await api('return_requests', 'GET', null, '?select=*&order=created_at.desc&limit=100');
    document.getElementById('returnsTable').innerHTML = rows.length ? rows.map(r => `<tr>
        <td dir="ltr">${r.order_number}</td>
        <td>${escHtml(r.customer_name || '')}</td>
        <td dir="ltr">${escHtml(r.customer_phone || '')}</td>
        <td>${escHtml(r.reason || '')}</td>
        <td style="max-width:240px;font-size:12px">${escHtml(r.details || '—')}</td>
        <td><select class="status-select" onchange="updateReturnStatus(${r.id}, this.value)">
            <option value="pending" ${r.status==='pending'?'selected':''}>بانتظار الاستلام</option>
            <option value="approved" ${r.status==='approved'?'selected':''}>تم إعادة الإرسال</option>
            <option value="rejected" ${r.status==='rejected'?'selected':''}>مرفوض</option>
            <option value="completed" ${r.status==='completed'?'selected':''}>مؤكد (بالمخزون)</option>
        </select></td>
        <td>${new Date(r.created_at).toLocaleDateString('ar')}</td>
        <td style="white-space:nowrap;display:flex;gap:6px;flex-wrap:wrap">
            ${r.status !== 'completed' ? `<button type="button" class="btn-sm" style="background:#059669;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer" onclick="confirmReturnReceived(${r.id}, '${escHtml(r.order_number)}')" title="تأكيد الاستلام وإرجاع الكمية للمخزون"><i class="fas fa-check"></i> مؤكد (استلام + مخزون)</button>` : '<span style="color:#059669;font-size:11px;font-weight:700">✓ بالمخزون</span>'}
            <button type="button" class="btn-sm" style="background:#0d9488;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer" onclick="reshipReturnedOrder(${r.id}, '${escHtml(r.order_number)}')" title="إعادة إرسال الشحنة لبوسطة مرة تانية"><i class="fas fa-truck"></i> إرسال تاني</button>
        </td>
    </tr>`).join('') : '<tr><td colspan="8" style="text-align:center;padding:40px;color:var(--muted)">لا توجد طلبات إرجاع</td></tr>';
}

async function syncBostaReturns() {
    const btn = document.getElementById('syncBostaReturnsBtn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري المزامنة...'; }
    try {
        const res = await fetch('/api/send-telegram?action=bosta-sync-returns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'فشل المزامنة');
        toast(`تم فحص ${data.checked || 0} شحنة — مرتجعات جديدة: ${data.syncedCount || 0}`);
        await loadReturns();
    } catch (e) {
        toast(e.message || 'فشل مزامنة مرتجعات بوسطة', 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-sync-alt"></i> مزامنة مرتجعات بوسطة'; }
    }
}

async function confirmReturnReceived(returnId, orderNumber) {
    if (!confirm(`تأكيد استلام مرتجع الأوردر ${orderNumber} وإرجاع منتجاته للمخزون؟`)) return;
    try {
        const res = await fetch('/api/send-telegram?action=bosta-return-confirm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ returnId, orderNumber }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'فشل التأكيد');
        const cnt = (data.restockedItems || []).length;
        toast(data.alreadyConfirmed ? 'تم تأكيده مسبقاً' : `تم تأكيد الاستلام وإرجاع ${cnt} صنف للمخزون ✅`);
        await loadReturns();
        if (typeof loadProducts === 'function') loadProducts();
    } catch (e) {
        toast(e.message || 'فشل تأكيد الاستلام', 'error');
    }
}

async function reshipReturnedOrder(returnId, orderNumber) {
    if (!confirm(`إعادة إرسال الأوردر ${orderNumber} لبوسطة بشحنة جديدة؟`)) return;
    try {
        const res = await fetch('/api/send-telegram?action=bosta-reship', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ returnId, orderNumber }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'فشل إعادة الإرسال');
        toast(`تم إعادة الإرسال لبوسطة برقم تتبع: ${data.tracking_number || ''} 🚚`);
        await loadReturns();
        if (typeof loadOrders === 'function') loadOrders();
    } catch (e) {
        toast(e.message || 'فشل إعادة الإرسال لبوسطة', 'error');
    }
}

async function updateReturnStatus(id, status) {
    await api('return_requests', 'PATCH', { status }, `?id=eq.${id}`);
    toast('تم تحديث حالة الإرجاع');
}

// ===== INVOICES =====
function openManualInvoice() {
    const tok = window.__ADMIN_TOKEN__ || '';
    if (!tok) { toast('سجّل دخول Admin أولاً', 'error'); return; }
    try { localStorage.setItem('__ADMIN_TOKEN__', tok); } catch { /* ignore */ }
    sessionStorage.setItem('__ADMIN_TOKEN__', tok);
    window.open(`invoice.html?at=${encodeURIComponent(tok)}`, '_blank');
}

function openOrderInvoice(orderId) {
    const tok = window.__ADMIN_TOKEN__ || '';
    if (!tok) { toast('سجّل دخول Admin أولاً', 'error'); return; }
    try { localStorage.setItem('__ADMIN_TOKEN__', tok); } catch { /* ignore */ }
    sessionStorage.setItem('__ADMIN_TOKEN__', tok);
    const q = new URLSearchParams({ order_id: String(orderId), at: tok });
    window.open(`invoice.html?${q.toString()}`, '_blank');
}

function openSavedInvoice(invoiceId, autoPrint = false) {
    const tok = window.__ADMIN_TOKEN__ || '';
    if (!tok) { toast('سجّل دخول Admin أولاً', 'error'); return; }
    try { localStorage.setItem('__ADMIN_TOKEN__', tok); } catch { /* ignore */ }
    sessionStorage.setItem('__ADMIN_TOKEN__', tok);
    const q = new URLSearchParams({ invoice_id: String(invoiceId), at: tok });
    if (autoPrint) q.set('print', '1');
    window.open(`invoice.html?${q.toString()}`, '_blank');
}

let _directSaleProducts = [];
let _editingDirectSale = null;

async function openDirectSaleModal(editInvoiceId = null) {
    _editingDirectSale = null;
    try {
        _directSaleProducts = await api('products', 'GET', null, '?select=id,name,price,stock,is_active&is_active=eq.true&order=name') || [];
    } catch (e) {
        toast('تعذر تحميل المنتجات: ' + (e.message || ''), 'error');
        return;
    }
    let inv = null;
    let parsedNotes = {};
    if (editInvoiceId) {
        try {
            const rows = await api('invoices', 'GET', null, `?id=eq.${editInvoiceId}&select=*`);
            inv = Array.isArray(rows) ? rows[0] : null;
            if (!inv) { toast('لم يتم العثور على الفاتورة', 'error'); return; }
            try { parsedNotes = typeof inv.notes === 'string' ? JSON.parse(inv.notes) : (inv.notes || {}); } catch {}
            _editingDirectSale = inv;
        } catch (e) {
            toast('تعذر تحميل بيانات الفاتورة: ' + (e.message || ''), 'error');
            return;
        }
    }
    const initName = inv ? String(inv.customer_name || '').replace(/\s*\(صيدلية\)\s*$/, '').trim() : '';
    const initType = parsedNotes.customerType || (String(inv?.customer_name || '').includes('صيدلي') ? 'صيدلية' : 'شخص');
    const initDisc = parsedNotes.overallDiscountRaw && parsedNotes.overallDiscountRaw !== '0'
        ? parsedNotes.overallDiscountRaw
        : (inv?.discount_pct ? `${inv.discount_pct}%` : '');
    const initPayType = inv ? (inv.payment_type === 'credit' || (inv.status !== 'paid' && Number(inv.balance_due || 0) > 0) ? 'credit' : 'cash') : 'cash';
    const html = `
        <div class="form-row" style="display:grid;grid-template-columns:1fr 140px;gap:10px;">
            <div class="form-group">
                <label>اسم الصيدلية أو العميل *</label>
                <input type="text" id="dsCustomerName" value="${escapeHtml(initName)}" placeholder="مثال: صيدلية النور / أحمد محمد">
            </div>
            <div class="form-group">
                <label>النوع</label>
                <select id="dsCustomerType">
                    <option value="صيدلية" ${initType === 'صيدلية' ? 'selected' : ''}>صيدلية</option>
                    <option value="شخص" ${initType !== 'صيدلية' ? 'selected' : ''}>شخص / عميل مباشر</option>
                </select>
            </div>
        </div>
        <div class="form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="form-group">
                <label>رقم التليفون <small style="color:var(--muted)">(اختياري)</small></label>
                <input type="tel" id="dsPhone" dir="ltr" value="${escapeHtml(inv?.customer_phone || '')}" placeholder="اختياري">
            </div>
            <div class="form-group">
                <label>العنوان <small style="color:var(--muted)">(اختياري)</small></label>
                <input type="text" id="dsAddress" value="${escapeHtml(inv?.customer_address || '')}" placeholder="اختياري">
            </div>
        </div>

        <div class="form-group">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <label style="margin:0;">المنتجات والكميات (${inv ? 'تُعدّل فروق المخزون تلقائياً' : 'يُخصم من المخزون فوراً'})</label>
                <button type="button" class="btn-sm btn-edit" onclick="addDirectSaleRow()"><i class="fas fa-plus"></i> صنف آخر</button>
            </div>
            <div id="dsItemsWrap" style="display:flex;flex-direction:column;gap:8px;"></div>
        </div>

        <div class="form-row" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:10px;">
            <div class="form-group">
                <label>الخصم <small style="color:var(--muted)">(مبلغ أو %)</small></label>
                <input type="text" id="dsDiscount" value="${escapeHtml(initDisc)}" placeholder="مثال: 25% أو 150" oninput="recalcDirectSaleTotal()">
            </div>
            <div class="form-group">
                <label>طريقة الدفع</label>
                <select id="dsPaymentType" onchange="toggleDirectSaleCreditFields()">
                    <option value="cash" ${initPayType === 'cash' ? 'selected' : ''}>كاش (مدفوع بالكامل)</option>
                    <option value="credit" ${initPayType === 'credit' ? 'selected' : ''}>آجل (على الحساب / جزئي)</option>
                </select>
            </div>
            <div class="form-group">
                <label>الإجمالي النهائي <small style="color:#059669;font-weight:700;">· شحن 0 ج</small></label>
                <input type="text" id="dsTotalDisplay" readonly value="0 ج.م" style="font-weight:800;color:var(--purple);background:#f8fafc;">
            </div>
        </div>

        <div id="dsCreditFields" style="display:${initPayType === 'credit' ? 'grid' : 'none'};grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
            <div class="form-group">
                <label>المبلغ المدفوع (ج.م)</label>
                <input type="number" id="dsAmountPaid" min="0" value="${Number(inv?.amount_paid || 0)}" oninput="recalcDirectSaleTotal()">
            </div>
            <div class="form-group">
                <label>تاريخ الاستحقاق <small style="color:var(--muted)">(اختياري)</small></label>
                <input type="date" id="dsDueDate" value="${escapeHtml(inv?.due_date || '')}">
            </div>
        </div>
        <div id="dsBalanceHint" style="display:${initPayType === 'credit' ? 'block' : 'none'};font-size:13px;font-weight:700;color:#b45309;margin-bottom:10px;"></div>

        <div class="form-group">
            <label>ملاحظات <small style="color:var(--muted)">(اختياري)</small></label>
            <input type="text" id="dsNotes" value="${escapeHtml(parsedNotes.note || '')}" placeholder="مثال: تسليم مندوب / خصم جملة">
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <button class="btn-primary" type="button" id="dsSubmitBtn" onclick="submitDirectSale(false)" style="width:100%;justify-content:center;padding:12px;">
                <i class="fas fa-check"></i> ${inv ? 'حفظ التعديلات' : 'تسجيل والخصم من المخزون'}
            </button>
            <button class="btn-primary" type="button" id="dsSubmitPrintBtn" onclick="submitDirectSale(true)" style="width:100%;justify-content:center;padding:12px;background:#0f766e;">
                <i class="fas fa-print"></i> ${inv ? 'حفظ وطباعة الفاتورة' : 'تسجيل وطباعة الفاتورة'}
            </button>
        </div>
    `;
    openModal(inv ? `تعديل فاتورة ${inv.invoice_number || ''}` : 'بيع مباشر / صيدلية (كاش أو آجل)', html);
    if (inv && Array.isArray(inv.line_items) && inv.line_items.length) {
        inv.line_items.forEach(it => addDirectSaleRow(it));
    } else {
        addDirectSaleRow();
    }
}

function addDirectSaleRow(preset = null) {
    const wrap = document.getElementById('dsItemsWrap');
    if (!wrap) return;
    const presetPid = preset ? Number(preset.product_id || 0) : 0;
    const opts = (_directSaleProducts || []).map(p =>
        `<option value="${p.id}" data-price="${Number(p.price || 0)}" data-stock="${Number(p.stock ?? 0)}" ${Number(p.id) === presetPid ? 'selected' : ''}>${escapeHtml(p.name)} (المخزون: ${p.stock ?? 0} — ${p.price} ج)</option>`
    ).join('');
    const row = document.createElement('div');
    row.className = 'ds-item-row';
    row.style.cssText = 'display:grid;grid-template-columns:1fr 75px 95px 32px;gap:6px;align-items:center;';
    const firstProd = (_directSaleProducts || [])[0];
    const initQty = preset ? Math.max(1, parseInt(preset.qty || '1', 10)) : 1;
    const initPrice = preset && preset.price != null ? Number(preset.price) : Number(firstProd?.price || 0);
    row.innerHTML = `
        <select class="ds-prod" onchange="onDirectSaleProdChange(this)" style="padding:8px;border:1px solid var(--border);border-radius:8px;">${opts}</select>
        <input type="number" class="ds-qty" min="1" value="${initQty}" oninput="recalcDirectSaleTotal()" title="الكمية" style="padding:8px;border:1px solid var(--border);border-radius:8px;">
        <input type="number" class="ds-price" min="0" value="${initPrice}" oninput="recalcDirectSaleTotal()" title="سعر الوحدة" style="padding:8px;border:1px solid var(--border);border-radius:8px;">
        <button type="button" class="btn-sm btn-delete" onclick="this.parentElement.remove(); recalcDirectSaleTotal();" title="حذف"><i class="fas fa-times"></i></button>
    `;
    wrap.appendChild(row);
    recalcDirectSaleTotal();
}

function onDirectSaleProdChange(sel) {
    const opt = sel.options[sel.selectedIndex];
    const row = sel.closest('.ds-item-row');
    const priceInput = row?.querySelector('.ds-price');
    if (priceInput && opt) priceInput.value = Number(opt.dataset.price || 0);
    recalcDirectSaleTotal();
}

function toggleDirectSaleCreditFields() {
    const pt = document.getElementById('dsPaymentType')?.value;
    const box = document.getElementById('dsCreditFields');
    const hint = document.getElementById('dsBalanceHint');
    const isCredit = pt === 'credit';
    if (box) box.style.display = isCredit ? 'grid' : 'none';
    if (hint) hint.style.display = isCredit ? 'block' : 'none';
    recalcDirectSaleTotal();
}

function parseDirectSaleDiscount(subtotal) {
    const raw = String(document.getElementById('dsDiscount')?.value || '').trim();
    if (!raw) return { raw: '0', amount: 0, pct: null };
    if (raw.includes('%')) {
        const pct = Math.min(100, Math.max(0, parseFloat(raw) || 0));
        return { raw, amount: Math.round((subtotal * pct) / 100), pct };
    }
    const amt = Math.min(subtotal, Math.max(0, parseFloat(raw) || 0));
    return { raw, amount: amt, pct: null };
}

function recalcDirectSaleTotal() {
    let subtotal = 0;
    document.querySelectorAll('#dsItemsWrap .ds-item-row').forEach(r => {
        const q = Math.max(0, Number(r.querySelector('.ds-qty')?.value || 0));
        const pr = Math.max(0, Number(r.querySelector('.ds-price')?.value || 0));
        subtotal += q * pr;
    });
    const disc = parseDirectSaleDiscount(subtotal);
    const total = Math.max(0, subtotal - disc.amount);
    const disp = document.getElementById('dsTotalDisplay');
    if (disp) disp.value = `${total.toLocaleString('ar-EG')} ج.م`;
    const pt = document.getElementById('dsPaymentType')?.value;
    const hint = document.getElementById('dsBalanceHint');
    if (hint && pt === 'credit') {
        const paid = Math.max(0, Number(document.getElementById('dsAmountPaid')?.value || 0));
        const rem = Math.max(0, total - paid);
        hint.textContent = `المتبقي (آجل): ${rem.toLocaleString('ar-EG')} ج.م${disc.amount ? ` (بعد خصم ${disc.amount.toLocaleString('ar-EG')} ج)` : ''}`;
    }
    return total;
}

async function submitDirectSale(printAfter = false) {
    const name = (document.getElementById('dsCustomerName')?.value || '').trim();
    if (!name) { toast('اكتب اسم الصيدلية أو الشخص أولاً', 'error'); return; }
    const customerType = document.getElementById('dsCustomerType')?.value || 'صيدلية';
    const phone = (document.getElementById('dsPhone')?.value || '').trim();
    const address = (document.getElementById('dsAddress')?.value || '').trim();
    const paymentType = document.getElementById('dsPaymentType')?.value || 'cash';
    const notesText = (document.getElementById('dsNotes')?.value || '').trim();
    const dueDate = document.getElementById('dsDueDate')?.value || null;

    const lineItems = [];
    document.querySelectorAll('#dsItemsWrap .ds-item-row').forEach(r => {
        const sel = r.querySelector('.ds-prod');
        const pid = Number(sel?.value || 0);
        const prod = (_directSaleProducts || []).find(p => Number(p.id) === pid);
        const qty = Math.max(1, parseInt(r.querySelector('.ds-qty')?.value || '1', 10));
        const unitPrice = Math.max(0, Number(r.querySelector('.ds-price')?.value || 0));
        if (pid && prod && qty > 0) {
            lineItems.push({
                product_id: pid,
                name: prod.name,
                qty,
                price: unitPrice,
                discount_pct: 0,
                total: qty * unitPrice,
            });
        }
    });

    if (!lineItems.length) { toast('أضف منتجاً واحداً على الأقل', 'error'); return; }
    const subtotal = lineItems.reduce((s, it) => s + it.total, 0);
    const disc = parseDirectSaleDiscount(subtotal);
    const total = Math.max(0, subtotal - disc.amount);
    const amountPaid = paymentType === 'cash' ? total : Math.min(total, Math.max(0, Number(document.getElementById('dsAmountPaid')?.value || 0)));
    const balanceDue = Math.max(0, total - amountPaid);
    const invStatus = balanceDue <= 0 ? 'paid' : 'pending';

    const btn = document.getElementById('dsSubmitBtn');
    const pBtn = document.getElementById('dsSubmitPrintBtn');
    if (btn) btn.disabled = true;
    if (pBtn) pBtn.disabled = true;

    try {
        const headers = { ...(await authHeaders()), Prefer: 'return=representation' };
        const invPayload = {
            source_type: 'manual',
            customer_name: `${name}${customerType === 'صيدلية' && !name.includes('صيدلي') ? ' (صيدلية)' : ''}`,
            customer_phone: phone || null,
            customer_address: address || null,
            invoice_date: new Date().toISOString().slice(0, 10),
            payment_method: paymentType === 'cash' ? 'cash' : 'credit',
            payment_type: paymentType,
            status: invStatus,
            line_items: lineItems,
            subtotal,
            tax: 0,
            total,
            discount_pct: disc.pct,
            amount_paid: amountPaid,
            balance_due: balanceDue,
            due_date: paymentType === 'credit' ? dueDate : null,
            discount_approved: true,
            notes: JSON.stringify({
                overallDiscountRaw: disc.raw || '0',
                overallDiscountAmount: disc.amount || 0,
                shippingFee: 0,
                customerType,
                paymentType,
                note: notesText,
                summary: `${customerType} · ${paymentType === 'cash' ? 'كاش' : 'آجل'}${disc.amount ? ` · خصم ${disc.raw}` : ''}${notesText ? ' — ' + notesText : ''}`,
            }),
            updated_at: new Date().toISOString(),
        };

        let savedInv = null;
        if (_editingDirectSale?.id) {
            const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/invoices?id=eq.${_editingDirectSale.id}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify(invPayload),
            });
            const patchData = await patchRes.json();
            if (!patchRes.ok || !Array.isArray(patchData) || !patchData[0]?.id) {
                throw new Error(patchData?.message || patchData?.details || 'تعذر تعديل الفاتورة');
            }
            savedInv = patchData[0];

            if (_editingDirectSale.stock_deducted) {
                const oldMap = {};
                (Array.isArray(_editingDirectSale.line_items) ? _editingDirectSale.line_items : []).forEach(it => {
                    const pid = Number(it.product_id || 0);
                    if (pid) oldMap[pid] = (oldMap[pid] || 0) + parseInt(it.qty || 0, 10);
                });
                const newMap = {};
                lineItems.forEach(it => {
                    newMap[it.product_id] = (newMap[it.product_id] || 0) + it.qty;
                });
                const allPids = new Set([...Object.keys(oldMap), ...Object.keys(newMap)]);
                for (const pidStr of allPids) {
                    const pid = Number(pidStr);
                    const delta = (newMap[pid] || 0) - (oldMap[pid] || 0);
                    if (delta !== 0) {
                        const prod = (_directSaleProducts || []).find(p => Number(p.id) === pid);
                        if (prod) {
                            const nextStock = Math.max(0, Number(prod.stock || 0) - delta);
                            await fetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${pid}`, {
                                method: 'PATCH',
                                headers: await authHeaders(),
                                body: JSON.stringify({ stock: nextStock }),
                            });
                        }
                    }
                }
            } else {
                await fetch(`${SUPABASE_URL}/rest/v1/rpc/apply_invoice_stock`, {
                    method: 'POST',
                    headers: await authHeaders(),
                    body: JSON.stringify({
                        p_items: lineItems.map(it => ({ product_id: it.product_id, qty: it.qty })),
                        p_invoice_id: savedInv.id,
                    }),
                });
            }
            toast(`تم تعديل الفاتورة ${savedInv.invoice_number || ''} وتحديث المخزون بنجاح!`, 'success');
        } else {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/invoices`, {
                method: 'POST',
                headers,
                body: JSON.stringify(invPayload),
            });
            const invData = await res.json();
            if (!res.ok || !Array.isArray(invData) || !invData[0]?.id) {
                throw new Error(invData?.message || invData?.details || 'تعذر حفظ الفاتورة');
            }
            savedInv = invData[0];

            const stockRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/apply_invoice_stock`, {
                method: 'POST',
                headers: await authHeaders(),
                body: JSON.stringify({
                    p_items: lineItems.map(it => ({ product_id: it.product_id, qty: it.qty })),
                    p_invoice_id: savedInv.id,
                }),
            });
            const stockJson = await stockRes.json().catch(() => ({}));
            if (!stockRes.ok) {
                toast(`تم حفظ الفاتورة (${savedInv.invoice_number}) لكن تعذر خصم المخزون: ${stockJson?.message || ''}`, 'warning');
            } else {
                toast(`تم تسجيل الفاتورة ${savedInv.invoice_number || ''} والخصم من المخزون بنجاح!`, 'success');
            }
        }
        _editingDirectSale = null;

        closeModal();
        loadDashboard();
        if (document.getElementById('ordersTable')) {
            loadOrders(document.querySelector('#page-orders .filter-bar .filter-btn.active')?.dataset.status || 'all');
        }
        if (document.getElementById('invoicesTable')) loadInvoicesPage();
        if (printAfter) openSavedInvoice(savedInv.id, true);
    } catch (e) {
        toast(e.message || 'حدث خطأ أثناء الحفظ', 'error');
        if (btn) btn.disabled = false;
        if (pBtn) pBtn.disabled = false;
    }
}

async function openInvoicePaymentModal(invoiceId) {
    try {
        const rows = await api('invoices', 'GET', null, `?id=eq.${invoiceId}&select=*`);
        const inv = Array.isArray(rows) ? rows[0] : null;
        if (!inv) { toast('لم يتم العثور على الفاتورة', 'error'); return; }
        const total = Number(inv.total || 0);
        const prevPaid = Number(inv.amount_paid || 0);
        const rem = Math.max(0, Number(inv.balance_due ?? (total - prevPaid)));
        openModal(`سداد فاتورة ${inv.invoice_number || ''}`, `
            <div style="display:flex;flex-direction:column;gap:12px;">
                <div style="padding:12px;border-radius:10px;background:#f8fafc;border:1px solid var(--border);font-size:13.5px;line-height:1.8;">
                    <div><strong>العميل / الصيدلية:</strong> ${escapeHtml(inv.customer_name || '-')}</div>
                    <div><strong>إجمالي الفاتورة:</strong> ${total.toLocaleString('ar-EG')} ج.م</div>
                    <div><strong>المدفوع سابقاً:</strong> <span style="color:#059669;font-weight:700">${prevPaid.toLocaleString('ar-EG')} ج.م</span></div>
                    <div><strong>المتبقي حالياً:</strong> <span style="color:#b45309;font-weight:800">${rem.toLocaleString('ar-EG')} ج.م</span></div>
                </div>
                <div class="form-group">
                    <label>المبلغ المحصّل الآن (ج.م) — اكتب المبلغ كله أو جزء منه</label>
                    <input type="number" id="payInvAmountNow" min="1" max="${rem}" value="${rem}" style="font-weight:800;font-size:15px;">
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn-sm btn-edit" onclick="document.getElementById('payInvAmountNow').value=${rem}">سداد الكل (${rem} ج)</button>
                    ${rem >= 2 ? `<button type="button" class="btn-sm btn-edit" onclick="document.getElementById('payInvAmountNow').value=${Math.round(rem / 2)}">نصف المبلغ (${Math.round(rem / 2)} ج)</button>` : ''}
                </div>
                <button type="button" class="btn-primary" id="payInvSubmitBtn" onclick="submitInvoicePayment(${inv.id}, ${total}, ${prevPaid})" style="width:100%;justify-content:center;padding:12px;background:#059669;">
                    <i class="fas fa-check"></i> تأكيد السداد
                </button>
            </div>
        `);
    } catch (e) {
        toast(e.message || 'تعذر فتح شاشة السداد', 'error');
    }
}

async function submitInvoicePayment(invoiceId, total, prevPaid) {
    const payNow = Math.max(0, Number(document.getElementById('payInvAmountNow')?.value || 0));
    if (payNow <= 0) { toast('اكتب مبلغ أكبر من صفر', 'error'); return; }
    const newPaid = Math.min(total, prevPaid + payNow);
    const newBalance = Math.max(0, total - newPaid);
    const newStatus = newBalance <= 0 ? 'paid' : 'pending';
    const btn = document.getElementById('payInvSubmitBtn');
    if (btn) btn.disabled = true;
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/invoices?id=eq.${invoiceId}`, {
            method: 'PATCH',
            headers: await authHeaders(),
            body: JSON.stringify({
                amount_paid: newPaid,
                balance_due: newBalance,
                status: newStatus,
                updated_at: new Date().toISOString(),
            }),
        });
        if (!res.ok) throw new Error('تعذر تحديث السداد');
        toast(newBalance <= 0 ? 'تم سداد الفاتورة بالكامل!' : `تم تحصيل ${payNow} ج — المتبقي ${newBalance} ج`, 'success');
        closeModal();
        if (document.getElementById('ordersTable')) {
            loadOrders(document.querySelector('#page-orders .filter-bar .filter-btn.active')?.dataset.status || 'all');
        }
        if (document.getElementById('invoicesTable')) loadInvoicesPage();
    } catch (e) {
        toast(e.message || 'خطأ في السداد', 'error');
        if (btn) btn.disabled = false;
    }
}

async function deleteInvoiceAndRefresh(invoiceId, stockDeducted) {
    await deleteInvoiceRecord(invoiceId, stockDeducted);
    if (document.getElementById('ordersTable')) {
        loadOrders(document.querySelector('#page-orders .filter-bar .filter-btn.active')?.dataset.status || 'all');
    }
}

async function markInvoicePaid(invoiceId) {
    return openInvoicePaymentModal(invoiceId);
}

async function loadInvoicesPage() {
    const orders = await api('orders', 'GET', null, '?select=id,order_number,customer_name,customer_phone,total,status,created_at&order=created_at.desc&limit=50');
    const invOrdersTb = document.getElementById('invoiceOrdersTable');
    invOrdersTb.innerHTML = orders.length ? orders.map(o => `<tr>
        <td><strong>${o.order_number}</strong></td>
        <td>${o.customer_name || '-'}<br><small style="color:var(--muted)">${o.customer_phone || ''}</small></td>
        <td><strong style="color:var(--purple)">${o.total} ج.م</strong></td>
        <td><span class="status ${o.status}">${statusAr(o.status)}</span></td>
        <td>${new Date(o.created_at).toLocaleDateString('ar')}</td>
        <td><button class="btn-sm btn-edit" onclick="openOrderInvoice(${o.id})"><i class="fas fa-file-invoice"></i> فاتورة</button></td>
    </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--muted)">لا توجد طلبات</td></tr>';

    let invoices = [];
    try {
        invoices = await api('invoices', 'GET', null, '?select=*,orders(order_number)&order=created_at.desc&limit=100');
    } catch {
        invoices = [];
    }
    const invTb = document.getElementById('invoicesTable');
    const srcMap = { order: 'طلب', doctor: 'CRM', customer: 'عميل', manual: 'يدوي' };
    invTb.innerHTML = invoices.length ? invoices.map(inv => {
        const rem = Number(inv.balance_due ?? (inv.status === 'paid' ? 0 : inv.total) ?? 0);
        const isCredit = inv.payment_type === 'credit' || (inv.status !== 'paid' && rem > 0);
        const payBadge = inv.status === 'paid' || rem <= 0
            ? '<span class="status active">كاش / مدفوع</span>'
            : `<span class="status pending">آجل (متبقي ${rem} ج)</span>`;
        return `<tr>
        <td><strong>${inv.invoice_number}</strong></td>
        <td>${srcMap[inv.source_type] || inv.source_type || '—'}</td>
        <td>${inv.orders?.order_number || '—'}</td>
        <td>${inv.customer_name}<br><small style="color:var(--muted)">${inv.customer_phone || ''}</small></td>
        <td><strong style="color:var(--purple)">${inv.total} ج.م</strong></td>
        <td>${payBadge}</td>
        <td>${inv.stock_deducted ? '<span class="status active">مخصوم</span>' : '<span class="status pending">—</span>'}</td>
        <td>${new Date(inv.invoice_date || inv.created_at).toLocaleDateString('ar')}</td>
        <td style="white-space:nowrap;">
            ${isCredit && rem > 0 ? `<button class="btn-sm btn-edit" style="background:#059669;color:#fff" onclick="markInvoicePaid(${inv.id}, ${Number(inv.total || 0)})" title="تحصيل الآجل"><i class="fas fa-coins"></i> تحصيل</button> ` : ''}
            ${inv.source_type === 'manual' ? `<button class="btn-sm btn-edit" onclick="openDirectSaleModal(${inv.id})" title="تعديل الفاتورة"><i class="fas fa-edit"></i></button> ` : ''}
            <button class="btn-sm btn-edit" onclick="openSavedInvoice(${inv.id})" title="عرض / طباعة الفاتورة"><i class="fas fa-print"></i></button>
            <button class="btn-sm btn-delete" onclick="deleteInvoiceRecord(${inv.id}, ${inv.stock_deducted ? 'true' : 'false'})"><i class="fas fa-trash"></i></button>
        </td>
    </tr>`;
    }).join('') : '<tr><td colspan="9" style="text-align:center;padding:40px;color:var(--muted)">لا توجد فواتير محفوظة — أنشئ فاتورة من طلب واحفظها</td></tr>';
}

async function loadAdminSalesReport() {
    const inp = document.getElementById('adminSalesMonth');
    const out = document.getElementById('adminSalesReport');
    if (!inp || !out) return;
    if (!inp.value) {
        const n = new Date();
        inp.value = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
    }
    const [y, m] = inp.value.split('-').map(Number);
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_sales_report`, {
            method: 'POST', headers: await authHeaders(), body: JSON.stringify({ p_year: y, p_month: m })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'error');
        const t = data.totals || {};
        const brickRows = (data.by_brick || []).slice(0, 5).map(r =>
            `<tr><td>${r.brick || '—'}</td><td>${r.invoice_count || 0}</td><td><strong>${Number(r.revenue || 0).toFixed(0)} ج.م</strong></td></tr>`
        ).join('') || '<tr><td colspan="3">لا بيانات</td></tr>';
        out.innerHTML = `
            <div class="stats-grid" style="margin-bottom:16px">
                <div class="stat-card gold"><div class="stat-info"><h3>${Number(t.total_revenue || 0).toFixed(0)}</h3><span>إيرادات الشهر</span></div></div>
                <div class="stat-card purple"><div class="stat-info"><h3>${t.invoice_count || 0}</h3><span>فواتير</span></div></div>
                <div class="stat-card blue"><div class="stat-info"><h3>${t.pending_b2b || 0}</h3><span>B2B معلّقة (CRM)</span></div></div>
            </div>
            <h4 style="margin-bottom:8px">أعلى المناطق (Brick)</h4>
            <table class="data-table"><thead><tr><th>Brick</th><th>فواتير</th><th>إيراد</th></tr></thead><tbody>${brickRows}</tbody></table>`;
    } catch (e) {
        out.textContent = 'تعذّر تحميل التقرير — تأكد من migration 039';
    }
}

async function deleteInvoiceRecord(id, hadStock) {
    const extra = hadStock ? '\n\nسيتم استرجاع المخزون المخصوم.' : '';
    if (!confirm('حذف هذه الفاتورة من النظام؟' + extra)) return;
    try {
        let invRow = null;
        try {
            const rows = await api('invoices', 'GET', null, `?id=eq.${id}&select=invoice_number,customer_name,total`);
            invRow = Array.isArray(rows) ? rows[0] : null;
        } catch {}
        await api('invoices', 'DELETE', null, `?id=eq.${id}`);
        logAdminActivity({
            action_type: 'DELETE',
            entity_type: 'invoice',
            entity_ref: invRow?.invoice_number || `#${id}`,
            summary: `تم حذف فاتورة متجر رقم ${invRow?.invoice_number || id} للعميل (${invRow?.customer_name || '—'}) بمبلغ ${invRow?.total || 0} ج.م`,
            details: { invoice: invRow, id, hadStock }
        });
        toast('تم حذف الفاتورة', 'error');
        loadInvoicesPage();
    } catch (e) {
        toast('تعذّر حذف الفاتورة: ' + e.message, 'error');
    }
}

// ===== ACCOUNTING (الحسابات وتقفيل الشهر) =====
let _lastAccountingData = null;

function defaultAccountingMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function collectAccountingExpenseInputs() {
    const val = (id) => Number(document.getElementById(id)?.value || 0);
    const metaInput = document.getElementById('acc_metaAdsManual');
    return {
        metaAdsManual: metaInput && metaInput.value !== '' ? Number(metaInput.value) : null,
        tiktokAds: val('acc_tiktokAds'),
        googleAds: val('acc_googleAds'),
        bostaShippingCost: val('acc_bostaShippingCost'),
        cogs: val('acc_cogs'),
        packaging: val('acc_packaging'),
        salaries: val('acc_salaries'),
        otherExpenses: val('acc_otherExpenses'),
        jumiaCommissionPct: val('acc_jumiaCommissionPct'),
        amazonCommissionPct: val('acc_amazonCommissionPct'),
        notes: document.getElementById('acc_notes')?.value || '',
    };
}

async function loadAccountingPage() {
    const inp = document.getElementById('accountingMonthInput');
    if (inp && !inp.value) inp.value = defaultAccountingMonth();
    const month = inp?.value || defaultAccountingMonth();
    const box = document.getElementById('accountingContent');
    const badge = document.getElementById('accountingStatusBadge');
    if (box) box.innerHTML = '<div style="text-align:center;padding:40px;color:var(--muted)"><i class="fas fa-spinner fa-spin"></i> جاري تجميع أرقام الشهر من بوسطة وميتا وجوميا وأمازون...</div>';
    try {
        const hdrs = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=accounting-summary&month=${encodeURIComponent(month)}`, { headers: hdrs });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'فشل تحميل الحسابات');
        _lastAccountingData = data;

        const isClosed = !!data.closed;
        const view = isClosed && data.closedSnapshot ? data.closedSnapshot : data;
        const a = view.autoData || data.autoData;
        const exp = view.expenses || data.expenses;
        const t = view.totals || data.totals;
        const b = a.bosta || {};
        const m = a.metaAds || {};
        const j = a.jumia || {};
        const am = a.amazon || {};
        const ph = a.pharmacy || {};

        if (badge) {
            badge.innerHTML = isClosed
                ? `<span style="background:#059669;color:#fff;padding:4px 12px;border-radius:999px;font-size:12px">✅ الشهر مُقفل (${new Date(data.closedAt).toLocaleDateString('ar-EG')})</span>`
                : `<span style="background:#f59e0b;color:#fff;padding:4px 12px;border-radius:999px;font-size:12px">⏳ مفتوح (يتحدث أوتوماتيك)</span>`;
        }

        const dis = isClosed ? 'disabled' : '';
        const fmt = (n) => Number(n || 0).toLocaleString('ar-EG');

        box.innerHTML = `
            <div class="stats-grid" style="margin-bottom:20px">
                <div class="stat-card green"><div class="stat-icon"><i class="fas fa-coins"></i></div><div class="stat-info"><h3>${fmt(t.netSalesAfterMarketplaces)} ج</h3><span>صافي المبيعات المُسلّمة</span></div></div>
                <div class="stat-card blue"><div class="stat-icon"><i class="fas fa-bullhorn"></i></div><div class="stat-info"><h3>${fmt(t.totalAds)} ج</h3><span>إجمالي الإعلانات (ROAS: ${t.roas}x)</span></div></div>
                <div class="stat-card gold"><div class="stat-icon"><i class="fas fa-receipt"></i></div><div class="stat-info"><h3>${fmt(t.totalOperatingExpenses)} ج</h3><span>إجمالي المصاريف والتكاليف</span></div></div>
                <div class="stat-card ${t.netProfit >= 0 ? 'purple' : 'red'}"><div class="stat-icon"><i class="fas fa-chart-line"></i></div><div class="stat-info"><h3>${fmt(t.netProfit)} ج</h3><span>صافي الربح الفعلي</span></div></div>
            </div>

            <div class="card" style="margin-bottom:18px">
                <h3 style="margin-bottom:12px"><i class="fas fa-robot"></i> الإيرادات وحركة الشحن (تجميع أوتوماتيك لشهر ${data.month})</h3>
                <div class="table-wrap">
                    <table class="data-table">
                        <thead><tr><th>القناة / المصدر</th><th>التفاصيل والكميات</th><th>المبلغ</th><th>ملاحظة</th></tr></thead>
                        <tbody>
                            <tr>
                                <td><strong>🚚 بوسطة — تم الاستلام (Delivered)</strong></td>
                                <td>${b.deliveredCount || 0} أوردر من أصل ${b.sentToBostaCount || 0} اتبعت لبوسطة</td>
                                <td style="color:#059669;font-weight:700">${fmt(b.deliveredAmount)} ج</td>
                                <td>التحويلات المسجلة لبنكك: ${fmt(b.payoutsTotal)} ج (${b.payoutsCount || 0} دفعة)</td>
                            </tr>
                            <tr>
                                <td><strong>↩️ بوسطة — المرتجع (Returned)</strong></td>
                                <td>${b.returnedCount || 0} أوردر مرتجع | ملغي: ${b.cancelledCount || 0}</td>
                                <td style="color:#dc2626;font-weight:700">${fmt(b.returnedAmount)} ج</td>
                                <td>معلّق في الطريق (مرحل): ${b.inTransitCount || 0} أوردر (${fmt(b.inTransitAmount)} ج)</td>
                            </tr>
                            <tr>
                                <td><strong>🟠 جوميا (Jumia)</strong></td>
                                <td>${j.connected ? `مُسلّم/مكتمل: ${j.deliveredCount || 0} | مرتجع/ملغي: ${j.returnedOrCancelledCount || 0}` : `<span style="color:#dc2626">${escHtml(j.error || 'غير متصل')}</span>`}</td>
                                <td style="font-weight:700">${fmt(j.deliveredAmount)} ج</td>
                                <td>صافي بعد العمولة (${exp.jumiaCommissionPct || 0}%): ${fmt(t.jumiaNet)} ج</td>
                            </tr>
                            <tr>
                                <td><strong>🟡 أمازون (Amazon)</strong></td>
                                <td>${am.connected ? `مشحون/مكتمل: ${am.shippedCount || 0} | ملغي: ${am.cancelledCount || 0}` : `<span style="color:#dc2626">${escHtml(am.error || 'غير متصل')}</span>`}</td>
                                <td style="font-weight:700">${fmt(am.shippedAmount)} ج</td>
                                <td>صافي بعد العمولة (${exp.amazonCommissionPct || 0}%): ${fmt(t.amazonNet)} ج</td>
                            </tr>
                            <tr>
                                <td><strong>🏥 فواتير الصيدليات (CRM)</strong></td>
                                <td>${ph.invoicesCount || 0} فاتورة</td>
                                <td style="font-weight:700">${fmt(ph.total)} ج</td>
                                <td>المحصّل منها: ${fmt(ph.paid)} ج</td>
                            </tr>
                            <tr>
                                <td><strong>📢 إعلانات ميتا (Meta Ads)</strong></td>
                                <td>${m.connected ? `مسحوب أوتوماتيك من الحساب الإعلاني (نقرات: ${fmt(m.clicks)})` : `<span style="color:#d97706">إدخال يدوي (${escHtml(m.error || 'التوكن غير مفعّل')})</span>`}</td>
                                <td style="color:#2563eb;font-weight:700">${fmt(m.spend)} ج</td>
                                <td>المستخدم في الحسبة: ${fmt(t.metaSpend)} ج</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <div class="card">
                <h3 style="margin-bottom:12px"><i class="fas fa-wallet"></i> المصاريف الشهرية وتقفيل الشهر</h3>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px">
                    <div class="form-group"><label>إعلانات ميتا (تعديل يدوي اختياري — اتركه فاضي للأوتوماتيك)</label><input type="number" id="acc_metaAdsManual" placeholder="تلقائي: ${m.spend || 0}" value="${exp.metaAdsManual ?? ''}" ${dis}></div>
                    <div class="form-group"><label>إعلانات تيك توك (ج)</label><input type="number" id="acc_tiktokAds" value="${exp.tiktokAds || 0}" ${dis}></div>
                    <div class="form-group"><label>إعلانات جوجل (ج)</label><input type="number" id="acc_googleAds" value="${exp.googleAds || 0}" ${dis}></div>
                    <div class="form-group"><label>مصاريف شحن بوسطة / الباقة (ج)</label><input type="number" id="acc_bostaShippingCost" value="${exp.bostaShippingCost || 0}" ${dis}></div>
                    <div class="form-group"><label>تكلفة البضاعة المباعة COGS (ج)</label><input type="number" id="acc_cogs" value="${exp.cogs || 0}" ${dis}></div>
                    <div class="form-group"><label>التغليف والبوكسات (ج)</label><input type="number" id="acc_packaging" value="${exp.packaging || 0}" ${dis}></div>
                    <div class="form-group"><label>رواتب وعمولات (ج)</label><input type="number" id="acc_salaries" value="${exp.salaries || 0}" ${dis}></div>
                    <div class="form-group"><label>مصاريف أخرى (ج)</label><input type="number" id="acc_otherExpenses" value="${exp.otherExpenses || 0}" ${dis}></div>
                    <div class="form-group"><label>نسبة عمولة جوميا (%)</label><input type="number" step="0.5" id="acc_jumiaCommissionPct" value="${exp.jumiaCommissionPct || 0}" ${dis}></div>
                    <div class="form-group"><label>نسبة عمولة أمازون (%)</label><input type="number" step="0.5" id="acc_amazonCommissionPct" value="${exp.amazonCommissionPct || 0}" ${dis}></div>
                </div>
                <div class="form-group" style="margin-top:10px"><label>ملاحظات تقفيل الشهر</label><textarea id="acc_notes" rows="2" ${dis}>${escHtml(exp.notes || '')}</textarea></div>
                <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
                    ${isClosed
                        ? `<button type="button" class="btn-primary btn-outline" onclick="reopenAccountingMonth()"><i class="fas fa-unlock"></i> إعادة فتح الشهر للتعديل</button>`
                        : `<button type="button" class="btn-primary" onclick="saveAccountingExpenses()"><i class="fas fa-save"></i> حفظ المصاريف وإعادة الحساب</button>
                           <button type="button" class="btn-primary" style="background:#059669" onclick="closeAccountingMonth()"><i class="fas fa-lock"></i> تقفيل الشهر وإرسال ملخص للتليجرام</button>`
                    }
                </div>
            </div>
        `;
    } catch (e) {
        if (box) box.innerHTML = `<div style="text-align:center;padding:40px;color:#dc2626">${escHtml(e.message || 'تعذر تحميل الحسابات')}</div>`;
    }
}

async function saveAccountingExpenses() {
    const month = document.getElementById('accountingMonthInput')?.value || defaultAccountingMonth();
    try {
        const hdrs = { ...(await authHeaders()), 'Content-Type': 'application/json' };
        const res = await fetch('/api/integrations-status?action=accounting-save', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ month, expenses: collectAccountingExpenseInputs() }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'فشل الحفظ');
        toast('تم حفظ المصاريف وتحديث صافي الربح ✅');
        await loadAccountingPage();
    } catch (e) {
        toast(e.message || 'فشل الحفظ', 'error');
    }
}

async function closeAccountingMonth() {
    const month = document.getElementById('accountingMonthInput')?.value || defaultAccountingMonth();
    if (!confirm(`هل أنت متأكد من تقفيل حسابات شهر ${month}؟ سيتم تجميد الأرقام وإرسال التقرير للتليجرام.`)) return;
    try {
        const hdrs = { ...(await authHeaders()), 'Content-Type': 'application/json' };
        const res = await fetch('/api/integrations-status?action=accounting-close', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ month, expenses: collectAccountingExpenseInputs() }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'فشل تقفيل الشهر');
        toast(`تم تقفيل شهر ${month} وإرسال الملخص للتليجرام 🔒✅`);
        await loadAccountingPage();
    } catch (e) {
        toast(e.message || 'فشل تقفيل الشهر', 'error');
    }
}

async function reopenAccountingMonth() {
    const month = document.getElementById('accountingMonthInput')?.value || defaultAccountingMonth();
    if (!confirm(`إعادة فتح شهر ${month} للتعديل؟`)) return;
    try {
        const hdrs = { ...(await authHeaders()), 'Content-Type': 'application/json' };
        const res = await fetch('/api/integrations-status?action=accounting-reopen', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ month }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'فشل إعادة الفتح');
        toast(`تم إعادة فتح شهر ${month} للتعديل`);
        await loadAccountingPage();
    } catch (e) {
        toast(e.message || 'فشل إعادة الفتح', 'error');
    }
}

function exportAccountingCsv() {
    const d = _lastAccountingData;
    if (!d) { toast('حمّل الحسابات أولاً', 'error'); return; }
    const view = d.closed && d.closedSnapshot ? d.closedSnapshot : d;
    const a = view.autoData;
    const e = view.expenses;
    const t = view.totals;
    const rows = [
        ['البند', 'العدد / التفاصيل', 'المبلغ (ج)'],
        ['بوسطة - تم الاستلام', a.bosta.deliveredCount, a.bosta.deliveredAmount],
        ['بوسطة - مرتجع', a.bosta.returnedCount, a.bosta.returnedAmount],
        ['بوسطة - في الطريق (معلق)', a.bosta.inTransitCount, a.bosta.inTransitAmount],
        ['تحويلات بوسطة المستلمة', a.bosta.payoutsCount, a.bosta.payoutsTotal],
        ['جوميا - مكتمل (صافي)', a.jumia.deliveredCount, t.jumiaNet],
        ['أمازون - مشحون (صافي)', a.amazon.shippedCount, t.amazonNet],
        ['فواتير الصيدليات', a.pharmacy.invoicesCount, a.pharmacy.total],
        ['صافي المبيعات', '', t.netSalesAfterMarketplaces],
        ['إعلانات ميتا', '', t.metaSpend],
        ['إعلانات تيك توك', '', e.tiktokAds || 0],
        ['إعلانات جوجل', '', e.googleAds || 0],
        ['مصاريف شحن بوسطة', '', e.bostaShippingCost || 0],
        ['تكلفة البضاعة COGS', '', e.cogs || 0],
        ['التغليف', '', e.packaging || 0],
        ['الرواتب والعمولات', '', e.salaries || 0],
        ['مصاريف أخرى', '', e.otherExpenses || 0],
        ['إجمالي المصاريف', '', t.totalOperatingExpenses],
        ['صافي الربح الفعلي', '', t.netProfit],
    ];
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `montana-accounting-${d.month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}

// ===== CRM =====
function openCrmAdmin(sameTab = true) {
    const url = `${location.origin}/crm/admin/`;
    if (sameTab) {
        location.href = url;
        return;
    }
    const w = window.open(url, '_blank', 'noopener,noreferrer');
    if (!w) location.href = url;
}
function openCrmRep() {
    const url = `${location.origin}/crm/rep/`;
    const w = window.open(url, '_blank', 'noopener,noreferrer');
    if (!w) location.href = url;
}
function openCrmGuide() {
    const url = `${location.origin}/crm/guide.html`;
    const w = window.open(url, '_blank', 'noopener,noreferrer');
    if (!w) location.href = url;
}
function openCrmLogin() {
    location.href = `${location.origin}/crm/`;
}

async function loadCrmPage() {
    const banner = document.getElementById('crmAccessBanner');
    const statsGrid = document.getElementById('crmStatsGrid');
    if (!banner) return;

    let isCrmAdmin = false;
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_crm_admin`, { method: 'POST', headers: await authHeaders(), body: '{}' });
        isCrmAdmin = (await res.json()) === true;
    } catch { /* ignore */ }

    if (isCrmAdmin) {
        banner.innerHTML = '<div class="crm-access ok"><i class="fas fa-check-circle"></i> حساب Admin المتجر مربوط — اضغط «فتح لوحة CRM» للدخول مباشرة</div>';
        statsGrid.style.display = '';
        try {
            const reps = await api('crm_reps', 'GET', null, '?select=id&active=eq.true');
            const pending = await api('crm_doctors', 'GET', null, '?select=id&approved=eq.false');
            const monthStart = new Date();
            monthStart.setDate(1);
            monthStart.setHours(0, 0, 0, 0);
            const visits = await api('crm_visits', 'GET', null, `?select=id&visited_at=gte.${monthStart.toISOString()}`);
            const flagged = await api('crm_visits', 'GET', null, '?select=id&gps_verified=eq.false');
            document.getElementById('crmStatReps').textContent = reps.length;
            document.getElementById('crmStatDoctors').textContent = pending.length;
            document.getElementById('crmStatVisits').textContent = visits.length;
            document.getElementById('crmStatFlagged').textContent = flagged.length;
        } catch {
            statsGrid.style.display = 'none';
        }
    } else {
        banner.innerHTML = '<div class="crm-access warn"><i class="fas fa-info-circle"></i> لوحة CRM تحتاج حساب <strong>crm_reps</strong> بصلاحية Admin. افتح <a href="/crm/" target="_blank" rel="noopener">/crm</a> وسجّل بحساب CRM، أو اربط نفس البريد في جدول المندوبين.</div>';
        statsGrid.style.display = 'none';
    }
}

// ===== SETTINGS =====
async function loadSettings() {
    const settings = await api('site_settings', 'GET', null, '?select=*');
    settings.forEach(s => {
        const el = document.getElementById('set_' + s.key);
        if (el) el.value = s.value || '';
    });
    loadIntegrationStatus();
}

async function loadIntegrationStatus() {
    const paymobEl = document.getElementById('paymobStatus');
    const gridEl = document.getElementById('integrationsStatus');
    const urlsEl = document.getElementById('webhookUrls');
    if (!paymobEl && !gridEl) return;

    let base = 'https://www.montana.com.eg';
    try {
        const cfg = await import('/js/site-config.js');
        base = cfg.PUBLIC_SITE_URL || base;
    } catch { /* use default */ }
    if (urlsEl) {
        urlsEl.innerHTML = `
            <strong>Webhook URLs — انسخها في Meta Developers:</strong><br>
            WhatsApp: <code dir="ltr">${base}/api/whatsapp-webhook</code><br>
            Messenger (Facebook): <code dir="ltr">${base}/api/messenger-webhook</code><br>
            Instagram: <code dir="ltr">${base}/api/instagram-webhook</code><br>
            Telegram (زر تأكيد): <code dir="ltr">${base}/api/telegram-webhook</code><br>
            Paymob (callback): <code dir="ltr">${base}/api/paymob-webhook</code><br>
            Bosta (تحديث الشحن): <code dir="ltr">${base}/api/bosta-webhook</code>`;
    }

    try {
        const res = await fetch('/api/integrations-status');
        const st = await res.json();

        if (paymobEl) {
            paymobEl.className = 'integration-status ' + (st.paymob ? 'ok' : 'off');
            paymobEl.textContent = st.paymob
                ? '✓ Paymob متصل على السيرفر — البطاقة تظهر في Checkout عند التفعيل'
                : '✗ Paymob غير مضبوط — أضف PAYMOB_* في Vercel';
        }

        const bostaEl = document.getElementById('bostaStatus');
        if (bostaEl) {
            bostaEl.className = 'integration-status ' + (st.bosta ? 'ok' : 'off');
            bostaEl.textContent = st.bosta
                ? '✓ Bosta متصل — استخدمي «إرسال لبوسطة» من تفاصيل الطلب'
                : '✗ Bosta غير مضبوط — أضف BOSTA_API_KEY في Vercel';
        }

        if (gridEl) {
            const items = [
                ['Telegram (إشعارات الطلبات)', st.telegram, 'TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID + SUPABASE_SERVICE_ROLE_KEY'],
                ['Bosta (الشحن)', st.bosta, 'BOSTA_API_KEY + BOSTA_PICKUP_LOCATION_ID'],
                ['WhatsApp Business (شات)', st.whatsapp, 'WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID'],
                ['Messenger (شات)', st.messenger, 'MESSENGER_PAGE_TOKEN'],
                ['Instagram DM (شات)', st.instagram, 'INSTAGRAM_PAGE_TOKEN'],
                ['Gemini (شات AI)', st.gemini, 'GEMINI_API_KEY']
            ];
            gridEl.innerHTML = items.map(([label, ok, hint]) => `
                <div class="integration-badge ${ok ? 'ok' : 'off'}">
                    <span>${label}</span>
                    <span>${ok ? '✓ مربوط' : '— غير مضبوط'}</span>
                </div>
                ${ok ? '' : `<small style="color:var(--muted);font-size:10px;margin:-4px 0 4px 4px">${hint}</small>`}
            `).join('');
        }
    } catch {
        if (paymobEl) { paymobEl.className = 'integration-status off'; paymobEl.textContent = 'تعذّر التحقق — شغّل السيرفر محلياً أو انشر على Vercel'; }
        if (gridEl) gridEl.textContent = 'تعذّر التحقق من حالة الربط';
    }
}

async function saveSettings() {
    const keys = ['site_name','site_tagline','phone','email','whatsapp','address','working_hours',
        'free_shipping_min','shipping_cost','express_shipping_cost','return_days',
        'instapay_wallet_number','instapay_wallet_name',
        'primary_color','dark_color','facebook_url','instagram_url','tiktok_url','paymob_card_enabled'];

    for (const key of keys) {
        const el = document.getElementById('set_' + key);
        if (!el) continue;
        const value = String(el.value ?? '');
        const existing = await api('site_settings', 'GET', null, `?key=eq.${key}&select=key`);
        if (existing.length) {
            await api('site_settings', 'PATCH', { value, updated_at: new Date().toISOString() }, `?key=eq.${key}`);
        } else {
            await api('site_settings', 'POST', { key, value });
        }
    }
    toast('تم حفظ الإعدادات');
    loadIntegrationStatus();
}

// Status select styling
document.addEventListener('change', e => {
    if (e.target.classList.contains('status-select')) {
        e.target.style.color = { pending: '#D4AF37', confirmed: '#3b82f6', preparing: '#3b82f6', shipped: '#9B6CB8', delivered: '#27ae60', cancelled: '#EF5350' }[e.target.value];
    }
});


// ===== MARKETING (Montaña Ads Brain) =====
async function loadMarketing() {
    const spendEl = document.getElementById('mktSpend');
    const deliveredEl = document.getElementById('mktDelivered');
    const deliveryRateEl = document.getElementById('mktDeliveryRate');
    const cpdoEl = document.getElementById('mktCpdo');
    const roasEl = document.getElementById('mktRoas');
    const trackingBadge = document.getElementById('mktTrackingBadge');
    const trackingList = document.getElementById('mktTrackingList');
    const ordersTable = document.getElementById('mktOrdersTable');

    if (!spendEl) return;

    // Loading states
    spendEl.innerHTML = '<i class="fas fa-spinner fa-spin" style="font-size:16px"></i>';
    deliveredEl.innerHTML = '<i class="fas fa-spinner fa-spin" style="font-size:16px"></i>';
    cpdoEl.innerHTML = '<i class="fas fa-spinner fa-spin" style="font-size:16px"></i>';
    roasEl.innerHTML = '<i class="fas fa-spinner fa-spin" style="font-size:16px"></i>';
    ordersTable.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text-muted)"><i class="fas fa-spinner fa-spin"></i> جاري جلب الأوردرات والحسابات...</td></tr>';

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=marketing-dashboard', { headers: hdrs });
        const data = await res.json();

        if (!data.ok) {
            toast('تعذر تحميل بيانات التسويق: ' + (data.error || 'خطأ غير معروف'), 'error');
            return;
        }

        const k = data.kpis || {};
        const meta = data.metaConnection || {};
        const audit = data.trackingAudit || {};
        const orders = data.recentOrders || [];

        // Meta connection status banner
        const metaBadge = document.getElementById('mktMetaBadge');
        const metaSub = document.getElementById('mktMetaSubtext');
        if (metaBadge && metaSub) {
            if (meta.connected) {
                metaBadge.style.background = '#dcfce7';
                metaBadge.style.color = '#15803d';
                metaBadge.innerHTML = '<i class="fas fa-check-circle"></i> متصل بنجاح مع Meta Marketing API';
                metaSub.innerHTML = `الحساب: <strong>${meta.adAccountId}</strong> | الصرف: <strong>${(k.spend || 0).toLocaleString()} ج.م</strong> | الإصدار: ${meta.apiVersion}`;
            } else {
                metaBadge.style.background = '#fef3c7';
                metaBadge.style.color = '#b45309';
                metaBadge.innerHTML = '<i class="fas fa-triangle-exclamation"></i> غير متصل (بانتظار رمز التوكن)';
                metaSub.innerHTML = `Ad Account: <strong>${meta.adAccountId}</strong> | ${meta.error || 'أدخل توكن Meta لحساب الصرف والعائد تلقائياً'}`;
            }
        }

        loadMetaCampaigns();
        // KPIs
        spendEl.textContent = (k.spend || 0).toLocaleString() + ' ج.م';
        deliveredEl.textContent = k.deliveredOrders || 0;
        deliveryRateEl.textContent = (k.deliveryRate || 0) + '%';
        cpdoEl.textContent = k.cpdo ? k.cpdo.toLocaleString() + ' ج.م' : (k.spend > 0 ? '0 ج.م' : '—');
        roasEl.textContent = k.deliveredRoas ? k.deliveredRoas + 'x' : (k.spend > 0 ? '0x' : '—');

        // Tracking Health
        const score = audit.score ?? 0;
        const maxScore = audit.maxScore ?? 10;
        if (trackingBadge) {
            trackingBadge.textContent = `${score}/${maxScore}`;
            if (score >= 8) {
                trackingBadge.style.background = '#dcfce7';
                trackingBadge.style.color = '#15803d';
            } else if (score >= 5) {
                trackingBadge.style.background = '#fef3c7';
                trackingBadge.style.color = '#b45309';
            } else {
                trackingBadge.style.background = '#fee2e2';
                trackingBadge.style.color = '#b91c1c';
            }
        }

        if (trackingList) {
            if (audit.checks && audit.checks.length > 0) {
                trackingList.innerHTML = audit.checks.map(c => {
                    const isPass = c.status === 'pass';
                    const isWarn = c.status === 'warn';
                    const icon = isPass ? 'fa-circle-check' : (isWarn ? 'fa-triangle-exclamation' : 'fa-circle-xmark');
                    const color = isPass ? '#10b981' : (isWarn ? '#f59e0b' : '#ef4444');
                    const bg = isPass ? 'rgba(16,185,129,0.06)' : (isWarn ? 'rgba(245,158,11,0.06)' : 'rgba(239,68,68,0.06)');

                    return `
                        <div style="background:${bg};border-right:3px solid ${color};padding:10px 12px;border-radius:6px;display:flex;align-items:flex-start;gap:10px;">
                            <i class="fas ${icon}" style="color:${color};font-size:16px;margin-top:2px;"></i>
                            <div style="flex:1;">
                                <strong style="color:var(--text);font-size:13px;display:block;">${c.title}</strong>
                                <div style="color:var(--text-muted,#64748b);font-size:12px;margin-top:2px;">${c.message}</div>
                                ${c.action ? `<div style="color:#d97706;font-size:11.5px;margin-top:3px;font-weight:600;"><i class="fas fa-arrow-left"></i> ${c.action}</div>` : ''}
                            </div>
                        </div>
                    `;
                }).join('');
            } else {
                trackingList.innerHTML = '<p class="empty">لا توجد بيانات فحص متاحة</p>';
            }
        }

        // Recent Orders Table
        if (ordersTable) {
            if (orders.length > 0) {
                const statusMap = {
                    delivered: { label: 'تم التسليم', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
                    pending: { label: 'قيد الانتظار', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
                    confirmed: { label: 'مؤكد', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
                    shipped: { label: 'تم الشحن', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
                    cancelled: { label: 'ملغي / راجع', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
                };

                ordersTable.innerHTML = orders.map(o => {
                    const st = statusMap[o.status] || { label: o.status || 'غير محدد', color: '#64748b', bg: '#f1f5f9' };
                    const date = o.created_at ? new Date(o.created_at).toLocaleDateString('ar-EG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
                    const channel = o.chat_channel || 'web';
                    const channelBadge = channel === 'messenger' 
                        ? '<span class="badge" style="background:#0084ff;color:white;font-size:10px;"><i class="fab fa-facebook-messenger"></i> ماسنجر</span>'
                        : (channel === 'instagram' 
                            ? '<span class="badge" style="background:#e1306c;color:white;font-size:10px;"><i class="fab fa-instagram"></i> انستجرام</span>'
                            : '<span class="badge" style="background:#475569;color:white;font-size:10px;"><i class="fas fa-globe"></i> الموقع</span>');

                    return `
                        <tr>
                            <td style="font-weight:700;font-family:monospace;">${o.order_number || ('#' + o.id)}</td>
                            <td>${o.customer_name || 'عميل مونتانيا'}</td>
                            <td>${o.governorate || o.city || '—'}</td>
                            <td style="font-weight:700;">${Number(o.total || 0).toLocaleString()} ج.م</td>
                            <td>${channelBadge}</td>
                            <td><span class="badge" style="background:${st.bg};color:${st.color};font-weight:600;">${st.label}</span></td>
                            <td style="font-size:12px;color:var(--text-muted);">${date}</td>
                        </tr>
                    `;
                }).join('');
            } else {
                ordersTable.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text-muted)">لا توجد أوردرات في الفترة المحددة</td></tr>';
            }
        }

    } catch (e) {
        console.error('loadMarketing error:', e);
        toast('خطأ أثناء تحميل بيانات التسويق: ' + e.message, 'error');
    }
}

// Open Meta Token Modal
function openMetaTokenModal() {
    const html = `
        <div style="display:flex;flex-direction:column;gap:14px;text-align:right;">
            <p style="margin:0;font-size:13.5px;color:var(--text-muted,#475569);line-height:1.6;">
                لربط <strong>Montaña Ads Brain</strong> مع حسابك الإعلاني في Meta وقراءة الصرف والنتائج تلقائياً، أدخل <strong>System User Token</strong> الدائم من Meta Business Manager.
            </p>

            <div style="background:rgba(139,92,246,0.06);border:1px solid rgba(139,92,246,0.2);padding:12px;border-radius:8px;font-size:12.5px;line-height:1.6;">
                <strong style="color:#7c3aed;display:block;margin-bottom:4px;"><i class="fas fa-circle-info"></i> خطوات الحصول على التوكن (5 دقائق):</strong>
                1. افتح <a href="https://business.facebook.com/settings/system-users" target="_blank" style="color:#2563eb;text-decoration:underline;">إعدادات الأعمال (Business Settings)</a>.<br>
                2. من القائمة الجانبية: <strong>Users → System Users</strong> ثم أنشئ مستخدم باسم "Montana-AI".<br>
                3. اختر <strong>Admin System User</strong> ثم اضغط <strong>Generate New Token</strong>.<br>
                4. حدد الصلاحيات: <code>ads_read, ads_management, pages_read_engagement</code>.<br>
                5. انسخ التوكن والصقه هنا.
            </div>

            <div>
                <label style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;">رمز الوصول (Meta System User Token):</label>
                <textarea id="metaTokenInput" rows="3" placeholder="EAAB..." style="width:100%;font-family:monospace;font-size:12px;padding:10px;border-radius:8px;border:1px solid var(--border);resize:vertical;" dir="ltr"></textarea>
            </div>

            <div id="metaTokenTestResult" style="display:none;padding:10px;border-radius:6px;font-size:12.5px;"></div>

            <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px;">
                <button class="btn-primary btn-outline" type="button" onclick="closeModal()">إلغاء</button>
                <button class="btn-primary" type="button" id="metaTokenSaveBtn" onclick="saveMetaToken()"><i class="fas fa-check"></i> اختبار وحفظ التوكن</button>
            </div>
        </div>
    `;
    openModal('إعداد والتحقق من توكن Meta Ads', html);
}

// Save & test Meta Token
async function saveMetaToken() {
    const input = document.getElementById('metaTokenInput');
    const resultDiv = document.getElementById('metaTokenTestResult');
    const saveBtn = document.getElementById('metaTokenSaveBtn');
    const token = input ? input.value.trim() : '';

    if (!token) {
        toast('يرجى لصق التوكن أولاً', 'error');
        return;
    }

    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الاختبار...';
    resultDiv.style.display = 'block';
    resultDiv.style.background = '#f8fafc';
    resultDiv.style.color = '#475569';
    resultDiv.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الاتصال بحساب Meta الإعلاني...';

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=marketing-token-test', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ token })
        });
        const data = await res.json();

        if (data.ok) {
            resultDiv.style.background = '#dcfce7';
            resultDiv.style.color = '#15803d';
            resultDiv.innerHTML = `<i class="fas fa-check-circle"></i> تم الاتصال بنجاح! الحساب: <strong>${data.name || data.adAccountId}</strong> (${data.currency || 'EGP'})`;

            // Save to site_settings
            const existing = await api('site_settings', 'GET', null, `?key=eq.meta_system_user_token&select=key`);
            if (existing.length) {
                await api('site_settings', 'PATCH', { value: token, updated_at: new Date().toISOString() }, `?key=eq.meta_system_user_token`);
            } else {
                await api('site_settings', 'POST', { key: 'meta_system_user_token', value: token });
            }

            saveBtn.innerHTML = '<i class="fas fa-check"></i> تم الحفظ!';
            saveBtn.style.background = '#15803d';
            toast('تم حفظ توكن Meta وتفعيله بنجاح!');
            setTimeout(() => {
                closeModal();
                loadMarketing();
            }, 800);
        } else {
            resultDiv.style.background = '#fee2e2';
            resultDiv.style.color = '#b91c1c';
            resultDiv.innerHTML = `<i class="fas fa-circle-xmark"></i> فشل الاتصال: ${data.error || 'رمز التوكن غير صالح أو منتهي الصلاحية'}`;
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<i class="fas fa-check"></i> اختبار وحفظ التوكن';
        }
    } catch (e) {
        resultDiv.style.background = '#fee2e2';
        resultDiv.style.color = '#b91c1c';
        resultDiv.innerHTML = `<i class="fas fa-circle-xmark"></i> خطأ في الاتصال: ${e.message}`;
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i class="fas fa-check"></i> اختبار وحفظ التوكن';
    }
}


// ===== INIT =====
loadDashboard();
const startPage = new URLSearchParams(location.search).get('page');
if (startPage) document.querySelector(`[data-page="${startPage}"]`)?.click();


// ===== BOT MONITOR & TRAINING HUB =====
let currentBotFilterChannel = '';
let currentActiveSessionId = '';
let botConversationsData = [];
let botSearchDebounceTimer = null;

function switchBotTab(tab) {
    const liveContent = document.getElementById('botLiveTabContent');
    const followupContent = document.getElementById('botFollowupTabContent');
    const rulesContent = document.getElementById('botRulesTabContent');
    const contactContent = document.getElementById('botContactTabContent');
    const tabBtnLive = document.getElementById('tabBtnBotLive');
    const tabBtnFollowup = document.getElementById('tabBtnBotFollowup');
    const tabBtnRules = document.getElementById('tabBtnBotRules');
    const tabBtnContact = document.getElementById('tabBtnContactForm');

    if (!liveContent) return;

    // Reset styles
    [tabBtnLive, tabBtnFollowup, tabBtnRules, tabBtnContact].forEach(btn => {
        if (btn) {
            btn.className = 'btn-primary btn-outline';
        }
    });

    liveContent.style.display = 'none';
    if (followupContent) followupContent.style.display = 'none';
    rulesContent.style.display = 'none';
    contactContent.style.display = 'none';

    if (tab === 'live') {
        liveContent.style.display = 'grid';
        if (tabBtnLive) tabBtnLive.className = 'btn-primary';
    } else if (tab === 'followup') {
        if (followupContent) followupContent.style.display = 'block';
        if (tabBtnFollowup) {
            tabBtnFollowup.className = 'btn-primary';
            tabBtnFollowup.style.background = '#0ea5e9';
            tabBtnFollowup.style.borderColor = '#0ea5e9';
            tabBtnFollowup.style.color = '#fff';
        }
        loadFollowupCandidates();
    } else if (tab === 'rules') {
        rulesContent.style.display = 'block';
        if (tabBtnRules) tabBtnRules.className = 'btn-primary';
        loadBotRules();
    } else if (tab === 'contact') {
        contactContent.style.display = 'block';
        if (tabBtnContact) tabBtnContact.className = 'btn-primary';
        loadMessages();
    }
}

let _currentFollowupCandidates = [];

async function loadFollowupCandidates() {
    const tableBody = document.getElementById('followupCandidatesTable');
    const countEl = document.getElementById('followupCandidatesCount');
    const statusMsg = document.getElementById('followupStatusMsg');
    const scanIcon = document.getElementById('followupScanIcon');
    const tabCount = document.getElementById('botFollowupCount');

    if (!tableBody) return;
    if (scanIcon) scanIcon.className = 'fas fa-spinner fa-spin';
    if (statusMsg) statusMsg.textContent = 'جاري فحص المحادثات والتحقق من سياسة الـ 24 ساعة...';

    try {
        const res = await fetch('/api/integrations-status?action=customer-followup-preview&limit=25');
        const data = await res.json();
        
        if (!data.ok) {
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#ef4444;padding:20px;">خطأ أثناء الفحص: ${data.error || 'مشكلة في الاتصال'}</td></tr>`;
            if (statusMsg) statusMsg.textContent = 'حدث خطأ';
            return;
        }

        const candidates = data.candidates || [];
        _currentFollowupCandidates = candidates;
        if (countEl) countEl.textContent = candidates.length;
        if (tabCount) tabCount.textContent = candidates.length;
        if (statusMsg) statusMsg.textContent = `تم العثور على ${candidates.length} عميل مؤهل للمتابعة الآمنة`;

        if (!candidates.length) {
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:30px;">
                <i class="fas fa-check-circle" style="color:#10b981;font-size:24px;margin-bottom:8px;display:block;"></i>
                ممتاز! لا يوجد عملاء معلقين يحتاجون متابعة حالياً (جميع من تحدثوا إما أتموا طلباتهم أو تمت متابعتهم بالفعل).
            </td></tr>`;
            return;
        }

        tableBody.innerHTML = candidates.map((c, idx) => {
            const channelIcon = c.channel === 'instagram'
                ? '<i class="fab fa-instagram" style="color:#e1306c;"></i> إنستجرام'
                : '<i class="fab fa-facebook-messenger" style="color:#0084ff;"></i> ماسنجر';
            
            return `<tr>
                <td>
                    <div style="font-weight:600;font-size:13px;color:var(--text-main);">${escapeHtml(c.subscriberName)}</div>
                    <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${channelIcon} (${escapeHtml(c.contactId)})</div>
                </td>
                <td>
                    <div style="font-size:12.5px;color:var(--text-main);">${escapeHtml(c.lastInput || 'استفسار عن العرض')}</div>
                    <div style="font-size:11px;color:#8b5cf6;margin-top:2px;">${escapeHtml(c.selectedBundle || 'منتج')}</div>
                </td>
                <td>
                    <span style="display:inline-block;padding:2px 7px;border-radius:10px;background:#f1f5f9;font-size:11.5px;font-weight:600;color:#334155;">
                        منذ ${c.elapsedHours} ساعة
                    </span>
                </td>
                <td>
                    <div id="followupMsg_${idx}" style="font-size:12px;background:#f8fafc;padding:8px 10px;border-radius:6px;border:1px solid #e2e8f0;line-height:1.45;color:#1e293b;">
                        ${escapeHtml(c.messageText)}
                    </div>
                </td>
                <td style="white-space:nowrap;">
                    <button class="btn-primary" type="button" style="font-size:11.5px;padding:5px 10px;background:#0ea5e9;border-color:#0ea5e9;" onclick="sendSingleFollowup('${c.contactId}', '${c.channel}', ${idx}, this)">
                        <i class="fas fa-paper-plane"></i> إرسال الآن
                    </button>
                </td>
            </tr>`;
        }).join('');
    } catch (e) {
        console.error('loadFollowupCandidates error:', e);
        tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#ef4444;padding:20px;">خطأ في الاتصال بالخادم</td></tr>`;
    } finally {
        if (scanIcon) scanIcon.className = 'fas fa-search';
    }
}

async function sendSingleFollowup(contactId, channel, idx, btn) {
    if (!confirm('هل تريد إرسال رسالة المتابعة لهذا العميل عبر ماني شات الآن؟')) return;
    
    const candidate = _currentFollowupCandidates[idx];
    if (!candidate) return;

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> إرسال...';
    }

    try {
        const res = await fetch('/api/integrations-status?action=customer-followup-send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contactId: candidate.contactId,
                channel: candidate.channel,
                messageText: candidate.messageText,
            }),
        });
        const data = await res.json();
        if (data.ok) {
            btn.className = 'btn-primary';
            btn.style.background = '#10b981';
            btn.style.borderColor = '#10b981';
            btn.innerHTML = '<i class="fas fa-check"></i> تم الإرسال';
            showToast('تم إرسال رسالة المتابعة ووسم العميل بنجاح!', 'success');
        } else {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> فشل';
            showToast('تعذر الإرسال: ' + (data.error || 'خطأ غير معروف'), 'error');
        }
    } catch (e) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> خطأ';
        showToast('خطأ في الاتصال', 'error');
    }
}

async function sendBatchFollowups() {
    if (!_currentFollowupCandidates || !_currentFollowupCandidates.length) {
        await loadFollowupCandidates();
        if (!_currentFollowupCandidates.length) {
            alert('لا يوجد عملاء مؤهلين للإرسال في الوقت الحالي.');
            return;
        }
    }

    const candidates = [..._currentFollowupCandidates];
    const count = candidates.length;
    if (!confirm(`هل تريد إرسال المتابعات التلقائية المجهزة لجميع الـ (${count}) عملاء المؤهلين؟`)) return;

    const icon = document.getElementById('followupSendAllIcon');
    const statusMsg = document.getElementById('followupStatusMsg');
    const tableBody = document.getElementById('followupCandidatesTable');
    if (icon) icon.className = 'fas fa-spinner fa-spin';

    let sent = 0;
    let failed = 0;
    let lastError = '';

    try {
        for (let idx = 0; idx < candidates.length; idx++) {
            const candidate = candidates[idx];
            if (statusMsg) statusMsg.textContent = `جاري الإرسال ${idx + 1} من ${count}... (نجح: ${sent} | فشل: ${failed})`;

            const rowBtn = tableBody?.querySelectorAll('tr')[idx]?.querySelector('button');
            if (rowBtn) {
                rowBtn.disabled = true;
                rowBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> إرسال...';
            }

            try {
                const res = await fetch('/api/integrations-status?action=customer-followup-send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contactId: candidate.contactId,
                        channel: candidate.channel,
                        messageText: candidate.messageText,
                    }),
                });
                const data = await res.json();
                if (data.ok) {
                    sent++;
                    if (rowBtn) {
                        rowBtn.className = 'btn-primary';
                        rowBtn.style.background = '#10b981';
                        rowBtn.style.borderColor = '#10b981';
                        rowBtn.innerHTML = '<i class="fas fa-check"></i> تم الإرسال';
                    }
                } else {
                    failed++;
                    lastError = data.error || 'خطأ غير معروف';
                    if (rowBtn) {
                        rowBtn.disabled = false;
                        rowBtn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> فشل';
                        rowBtn.title = lastError;
                    }
                }
            } catch (err) {
                failed++;
                lastError = err?.message || 'خطأ في الاتصال';
                if (rowBtn) {
                    rowBtn.disabled = false;
                    rowBtn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> خطأ';
                }
            }
            await new Promise(r => setTimeout(r, 350));
        }

        if (statusMsg) statusMsg.textContent = `اكتمل الإرسال: تم إرسال ${sent} بنجاح${failed ? ` وفشل ${failed}` : ''}`;
        if (sent > 0 && failed === 0) {
            showToast(`تم إرسال ${sent} رسالة متابعة بنجاح!`, 'success');
            loadFollowupCandidates();
        } else if (sent > 0) {
            showToast(`تم إرسال ${sent} رسالة بنجاح، وفشل ${failed} (${lastError})`, 'warning');
        } else {
            showToast(`تعذر الإرسال للجميع (${lastError || 'خطأ غير معروف'})`, 'error');
        }
    } finally {
        if (icon) icon.className = 'fas fa-paper-plane';
    }
}

async function loadBotConversations() {
    const listEl = document.getElementById('botConversationsList');
    const icon = document.getElementById('botRefreshIcon');
    const countEl = document.getElementById('botConvsCount');
    const searchInput = document.getElementById('botConvSearchInput');
    const search = searchInput ? searchInput.value.trim() : '';

    if (!listEl) return;
    if (icon) icon.className = 'fas fa-spinner fa-spin';

    try {
        const hdrs = await authHeaders();
        const url = `/api/integrations-status?action=bot-conversations-list&channel=${encodeURIComponent(currentBotFilterChannel)}&search=${encodeURIComponent(search)}&limit=60`;
        const res = await fetch(url, { headers: hdrs });
        const data = await res.json();

        if (icon) icon.className = 'fas fa-sync-alt';

        if (!data.ok) {
            listEl.innerHTML = `<div style="text-align:center;padding:20px;color:var(--text-danger,#ef4444);font-size:13px;">تعذر تحميل المحادثات: ${data.error || 'خطأ في الاتصال'}</div>`;
            return;
        }

        botConversationsData = data.conversations || [];
        if (countEl) countEl.textContent = botConversationsData.length;

        if (!botConversationsData.length) {
            listEl.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);font-size:13px;">لا توجد محادثات مسجلة بهذه الفلاتر</div>';
            return;
        }

        listEl.innerHTML = botConversationsData.map(c => {
            const isActive = c.sessionId === currentActiveSessionId;
            const channelIcons = {
                instagram: '<i class="fab fa-instagram" style="color:#e1306c;"></i>',
                messenger: '<i class="fab fa-facebook-messenger" style="color:#0084ff;"></i>',
                whatsapp: '<i class="fab fa-whatsapp" style="color:#25d366;"></i>',
                web: '<i class="fas fa-globe" style="color:#8b5cf6;"></i>'
            };
            const chIcon = channelIcons[c.channel] || '<i class="fas fa-comments"></i>';

            const statusColors = {
                converted: 'background:#dcfce7;color:#15803d;',
                needs_human: 'background:#fee2e2;color:#b91c1c;',
                hesitant: 'background:#fef3c7;color:#b45309;',
                active: 'background:#f1f5f9;color:#475569;'
            };
            const sStyle = statusColors[c.status] || statusColors.active;

            const timeStr = c.updatedAt ? new Date(c.updatedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date(c.updatedAt).toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' }) : '';

            return `
                <div onclick="selectBotConversation('${c.sessionId}')" style="padding:10px 12px;border-radius:8px;border:1px solid ${isActive ? 'var(--primary,#8b5cf6)' : 'var(--border,#e2e8f0)'};background:${isActive ? '#f5f3ff' : '#ffffff'};cursor:pointer;transition:all 0.15s ease;display:flex;flex-direction:column;gap:5px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <span>${chIcon}</span>
                            <strong style="font-size:13px;color:${isActive ? '#6d28d9' : '#1e293b'};">${c.customerName || 'عميلة'}</strong>
                        </div>
                        <span style="font-size:10px;padding:2px 6px;border-radius:4px;${sStyle}">${c.statusLabel}</span>
                    </div>
                    <div style="font-size:11.5px;color:var(--text-muted,#64748b);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:rtl;">
                        💬 ${c.lastUserMsg || c.lastBotReply || 'بدء المحادثة...'}
                    </div>
                    <div style="display:flex;align-items:center;justify-content:space-between;font-size:10.5px;color:var(--text-muted,#94a3b8);margin-top:2px;">
                        <span>${c.customerPhone ? ('📞 ' + c.customerPhone) : ('💬 ' + c.turnsCount + ' رسالة')}</span>
                        <span>${timeStr}</span>
                    </div>
                </div>
            `;
        }).join('');

    } catch (err) {
        if (icon) icon.className = 'fas fa-sync-alt';
        console.error('loadBotConversations error:', err);
    }
}

function filterBotChannel(channel, btn) {
    currentBotFilterChannel = channel;
    const pills = btn.parentElement.querySelectorAll('button');
    pills.forEach(p => p.className = 'btn-primary btn-outline');
    btn.className = 'btn-primary';
    loadBotConversations();
}

function debounceBotSearch() {
    clearTimeout(botSearchDebounceTimer);
    botSearchDebounceTimer = setTimeout(() => {
        loadBotConversations();
    }, 350);
}

async function selectBotConversation(sessionId) {
    currentActiveSessionId = sessionId;
    // Re-render list to highlight active item
    loadBotConversations();

    const emptyState = document.getElementById('botChatEmptyState');
    const activeView = document.getElementById('botChatActiveView');
    const msgContainer = document.getElementById('botChatMessagesContainer');

    if (!emptyState || !activeView || !msgContainer) return;

    emptyState.style.display = 'none';
    activeView.style.display = 'flex';
    msgContainer.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);"><i class="fas fa-spinner fa-spin fa-2x"></i><br><br>جاري تحميل نص المحادثة...</div>';

    try {
        const hdrs = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=bot-conversation-detail&sessionId=${encodeURIComponent(sessionId)}`, { headers: hdrs });
        const data = await res.json();

        if (!data.ok || !data.conversation) {
            msgContainer.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-danger);">تعذر جلب تفاصيل المحادثة</div>';
            return;
        }

        const conv = data.conversation;
        const nameEl = document.getElementById('botChatCustomerName');
        const phoneEl = document.getElementById('botChatCustomerPhone');
        const badgeEl = document.getElementById('botChatChannelBadge');
        const sidEl = document.getElementById('botChatSessionIdShort');
        const timeEl = document.getElementById('botChatTime');
        const avatarEl = document.getElementById('botChatCustomerAvatar');

        if (nameEl) nameEl.textContent = conv.customerName || 'عميلة مونتانيا';
        if (phoneEl) phoneEl.textContent = conv.customerPhone ? ('هاتف: ' + conv.customerPhone) : 'الهاتف غير مسجل بعد';
        if (badgeEl) badgeEl.textContent = conv.channel.toUpperCase();
        if (sidEl) sidEl.textContent = 'ID: ' + conv.sessionId.slice(-14);
        if (timeEl && conv.updatedAt) timeEl.textContent = new Date(conv.updatedAt).toLocaleTimeString('ar-EG');
        if (avatarEl) avatarEl.textContent = (conv.customerName || 'ع').trim().charAt(0);

        const history = conv.history || [];
        if (!history.length) {
            msgContainer.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);">لا توجد رسائل سابقة في هذه الجلسة</div>';
            return;
        }

        let html = '';
        let lastUserText = '';

        history.forEach((m, idx) => {
            const isBot = m.role === 'bot';
            if (!isBot) {
                lastUserText = m.text;
                html += `
                    <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:8px;max-width:80%;align-self:flex-start;">
                        <div style="width:32px;height:32px;border-radius:50%;background:#e2e8f0;color:#475569;display:flex;align-items:center;justify-content:center;font-size:13px;flex-shrink:0;">
                            <i class="fas fa-user"></i>
                        </div>
                        <div style="background:#ffffff;border:1px solid #e2e8f0;padding:10px 14px;border-radius:12px 12px 12px 2px;color:#1e293b;font-size:13px;line-height:1.6;box-shadow:0 1px 2px rgba(0,0,0,0.03);white-space:pre-wrap;direction:rtl;">
                            ${escapeHtml(m.text)}
                        </div>
                    </div>
                `;
            } else {
                const encodedUser = encodeURIComponent(lastUserText || '');
                const encodedBot = encodeURIComponent(m.text || '');
                html += `
                    <div style="display:flex;flex-direction:column;align-items:flex-end;margin-bottom:12px;max-width:85%;align-self:flex-end;">
                        <div style="display:flex;align-items:flex-start;gap:10px;flex-direction:row-reverse;">
                            <div style="width:32px;height:32px;border-radius:50%;background:#9275A4;color:white;display:flex;align-items:center;justify-content:center;font-size:13px;flex-shrink:0;box-shadow:0 2px 4px rgba(146,117,164,0.3);">
                                <i class="fas fa-robot"></i>
                            </div>
                            <div style="background:#9275A4;color:#ffffff;padding:10px 14px;border-radius:12px 12px 2px 12px;font-size:13px;line-height:1.6;box-shadow:0 2px 6px rgba(146,117,164,0.25);white-space:pre-wrap;direction:rtl;">
                                ${escapeHtml(m.text)}
                            </div>
                        </div>
                        <div style="display:flex;gap:6px;margin-top:5px;padding-right:42px;">
                            <button type="button" class="btn-primary btn-outline" style="font-size:11px;padding:3px 8px;border-radius:6px;background:#ffffff;" onclick="openCorrectModal(decodeURIComponent('${encodedUser}'), decodeURIComponent('${encodedBot}'), '${conv.sessionId}')">
                                <i class="fas fa-pencil-alt" style="color:#8b5cf6;"></i> تصحيح هذا الرد وتدريب البوت
                            </button>
                        </div>
                    </div>
                `;
            }
        });

        msgContainer.innerHTML = html;
        msgContainer.scrollTop = msgContainer.scrollHeight;

    } catch (e) {
        msgContainer.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-danger);">خطأ في تحميل المحادثة: ' + e.message + '</div>';
    }
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Modal to teach and correct bot reply
function openCorrectModal(userMsg, botReply, sessionId) {
    const html = `
        <div style="display:flex;flex-direction:column;gap:14px;direction:rtl;text-align:right;">
            <div style="background:#f8fafc;padding:12px;border-radius:8px;border-right:4px solid #8b5cf6;">
                <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:4px;">سؤال / رسالة العميل:</div>
                <div style="font-size:13px;color:#1e293b;font-weight:600;" id="correctModalUserMsg">${escapeHtml(userMsg || 'سؤال عام')}</div>
            </div>

            <div style="background:#fff1f2;padding:12px;border-radius:8px;border-right:4px solid #f43f5e;">
                <div style="font-size:12px;font-weight:700;color:#e11d48;margin-bottom:4px;">رد البوت القديم (الذي ترغب في تصحيحه):</div>
                <div style="font-size:12.5px;color:#881337;" id="correctModalOldReply">${escapeHtml(botReply || '—')}</div>
            </div>

            <div>
                <label style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;color:#1e293b;">
                    الرد النموذجي المعتمد (الذي يجب أن يقوله البوت من الآن فصاعداً):
                </label>
                <textarea id="correctModalIdealReply" rows="4" style="width:100%;padding:10px;border-radius:8px;border:1px solid var(--border,#cbd5e1);font-size:13px;line-height:1.6;" placeholder="اكتب الرد الصحيح بالعامية المصرية كما ترغب أن تقوله البائعة للعميلة..."></textarea>
            </div>

            <div>
                <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;color:#64748b;">
                    ملاحظة أو توجيه عام للبوت (اختياري):
                </label>
                <input type="text" id="correctModalNote" style="width:100%;padding:8px 10px;border-radius:6px;border:1px solid var(--border,#cbd5e1);font-size:12.5px;" placeholder="مثال: لو سألت عن الشحن للمحافظات قول كذا...">
            </div>

            <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:10px;">
                <button class="btn-primary btn-outline" type="button" onclick="closeModal()">إلغاء</button>
                <button class="btn-primary" type="button" id="saveBotCorrectionBtn" onclick="submitBotCorrection('${sessionId}')">
                    <i class="fas fa-graduation-cap"></i> حفظ وتدريب البوت فوراً
                </button>
            </div>
        </div>
    `;
    openModal('تعليم وتصحيح ذكاء البوت (Teach Bot)', html);
}

function openNewRuleModal() {
    const html = `
        <div style="display:flex;flex-direction:column;gap:14px;direction:rtl;text-align:right;">
            <div>
                <label style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;color:#1e293b;">
                    سؤال أو موضوع العميل (Trigger Query):
                </label>
                <input type="text" id="correctModalUserMsg" style="width:100%;padding:8px 10px;border-radius:6px;border:1px solid var(--border,#cbd5e1);font-size:13px;" placeholder="مثال: عند السؤال عن التوصيل المجاني أو التقسيط...">
            </div>

            <div>
                <label style="display:block;font-size:13px;font-weight:700;margin-bottom:6px;color:#1e293b;">
                    الرد النموذجي المعتمد (Approved Bot Reply):
                </label>
                <textarea id="correctModalIdealReply" rows="4" style="width:100%;padding:10px;border-radius:8px;border:1px solid var(--border,#cbd5e1);font-size:13px;line-height:1.6;" placeholder="اكتب رد البوت الذي تريده أن يلتزم به دائماً..."></textarea>
            </div>

            <div>
                <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;color:#64748b;">
                    ملاحظة أو قاعدة تشغيلية (اختياري):
                </label>
                <input type="text" id="correctModalNote" style="width:100%;padding:8px 10px;border-radius:6px;border:1px solid var(--border,#cbd5e1);font-size:12.5px;" placeholder="مثال: يمنع الوعد بتوصيل نفس اليوم...">
            </div>

            <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:10px;">
                <button class="btn-primary btn-outline" type="button" onclick="closeModal()">إلغاء</button>
                <button class="btn-primary" type="button" id="saveBotCorrectionBtn" onclick="submitBotCorrection('')">
                    <i class="fas fa-check"></i> حفظ التوجيه في عقل البوت
                </button>
            </div>
        </div>
    `;
    openModal('إضافة توجيه جديد لذكاء البوت', html);
}

async function submitBotCorrection(sessionId) {
    const userMsgEl = document.getElementById('correctModalUserMsg');
    const oldReplyEl = document.getElementById('correctModalOldReply');
    const idealReplyEl = document.getElementById('correctModalIdealReply');
    const noteEl = document.getElementById('correctModalNote');
    const saveBtn = document.getElementById('saveBotCorrectionBtn');

    const customerQuery = userMsgEl ? (userMsgEl.value || userMsgEl.textContent || '') : '';
    const badReply = oldReplyEl ? oldReplyEl.textContent : '';
    const idealReply = idealReplyEl ? idealReplyEl.value.trim() : '';
    const ruleNote = noteEl ? noteEl.value.trim() : '';

    if (!idealReply) {
        toast('يرجى كتابة الرد النموذجي أولاً', 'error');
        return;
    }

    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري التدريب والحفظ...';
    }

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=bot-correction-save', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({
                customerQuery,
                badReply,
                idealReply,
                ruleNote,
                sessionId
            })
        });
        const data = await res.json();

        if (data.ok) {
            toast('تم تدريب البوت بنجاح! سيتم تطبيق هذا التوجيه على جميع المحادثات القادمة.');
            closeModal();
            loadBotRules();
        } else {
            toast('فشل الحفظ: ' + (data.error || 'خطأ غير معروف'), 'error');
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.innerHTML = '<i class="fas fa-graduation-cap"></i> إعادة المحاولة';
            }
        }
    } catch (e) {
        toast('خطأ في الاتصال: ' + e.message, 'error');
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<i class="fas fa-graduation-cap"></i> إعادة المحاولة';
        }
    }
}

async function loadBotRules() {
    const tableBody = document.getElementById('botRulesTableBody');
    const countEl = document.getElementById('botRulesCount');
    if (!tableBody) return;

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=bot-corrections-list', { headers: hdrs });
        const data = await res.json();

        if (!data.ok) {
            tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-danger)">تعذر تحميل القواعد</td></tr>';
            return;
        }

        const rules = data.rules || [];
        if (countEl) countEl.textContent = rules.length;

        if (!rules.length) {
            tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:30px;color:var(--text-muted)">لا توجد تصحيحات حتى الآن. يمكنك تصحيح أي رد مباشرة من نافذة المحادثات الحية!</td></tr>';
            return;
        }

        tableBody.innerHTML = rules.map(r => `
            <tr>
                <td style="font-weight:600;color:#1e293b;max-width:200px;">${escapeHtml(r.customerQuery || 'سؤال عام')}</td>
                <td style="color:#0f172a;line-height:1.5;max-width:320px;white-space:pre-wrap;background:#f8fafc;padding:8px 12px;border-radius:6px;">${escapeHtml(r.idealReply)}</td>
                <td style="color:#64748b;font-size:12px;">${escapeHtml(r.ruleNote || '—')}</td>
                <td>
                    <button class="btn-primary btn-outline" style="color:#ef4444;border-color:#ef4444;font-size:11px;padding:3px 8px;" onclick="deleteBotRule('${r.id}')">
                        <i class="fas fa-trash"></i> حذف
                    </button>
                </td>
            </tr>
        `).join('');

    } catch (e) {
        console.error('loadBotRules error:', e);
    }
}

async function deleteBotRule(ruleId) {
    if (!confirm('هل أنت متأكد من حذف هذه القاعدة من ذاكرة البوت؟')) return;
    try {
        const hdrs = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=bot-correction-delete&ruleId=${encodeURIComponent(ruleId)}`, { headers: hdrs });
        const data = await res.json();
        if (data.ok) {
            toast('تم حذف القاعدة من البوت');
            loadBotRules();
        } else {
            toast('تعذر الحذف', 'error');
        }
    } catch (e) {
        toast('خطأ: ' + e.message, 'error');
    }
}

async function toggleCurrentSessionPause() {
    if (!currentActiveSessionId) return;
    const btn = document.getElementById('botChatPauseBtn');
    if (!btn) return;
    const isPaused = btn.innerHTML.includes('استئناف');

    btn.disabled = true;
    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=bot-pause-toggle', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ sessionId: currentActiveSessionId, pause: !isPaused })
        });
        const data = await res.json();
        btn.disabled = false;
        if (data.ok) {
            if (data.paused) {
                btn.innerHTML = '<i class="fas fa-play"></i> استئناف البوت لهذه العميلة';
                btn.style.color = '#15803d';
                btn.style.borderColor = '#15803d';
                toast('تم إيقاف البوت مؤقتاً لهذة المحادثة بنجاح');
            } else {
                btn.innerHTML = '<i class="fas fa-pause"></i> إيقاف البوت لهذه العميلة';
                btn.style.color = '';
                btn.style.borderColor = '';
                toast('تم استئناف ردود البوت');
            }
        }
    } catch (e) {
        btn.disabled = false;
        toast('خطأ: ' + e.message, 'error');
    }
}


// ===== AI BOT DEEP SCAN & OPTIMIZATION =====
async function triggerAiBotScan(count = 20) {
    const loadingHtml = `
        <div style="text-align:center;padding:40px 20px;direction:rtl;">
            <div style="font-size:48px;color:#10b981;margin-bottom:16px;">
                <i class="fas fa-brain fa-spin"></i>
            </div>
            <h3 style="font-size:18px;color:#1e293b;margin-bottom:8px;">جاري الفحص الذكي لآخر ${count} محادثة...</h3>
            <p style="font-size:13px;color:#64748b;max-width:380px;margin:0 auto 16px;line-height:1.6;">
                الذكاء الاصطناعي يقرأ حالياً حوارات العملاء بالكامل، ويحلل أسباب التردد، ويستخرج أفضل التوصيات لزيادة نسبة المبيعات.
            </p>
            <div style="width:200px;height:6px;background:#e2e8f0;border-radius:3px;margin:0 auto;overflow:hidden;">
                <div style="width:60%;height:100%;background:#10b981;animation:indeterminate 1.5s infinite linear;"></div>
            </div>
        </div>
    `;
    openModal('فحص وتحليل ذكاء البوت (AI Deep Scan)', loadingHtml);

    try {
        const hdrs = await authHeaders();
        const res = await fetch(`/api/integrations-status?action=bot-ai-deep-scan&count=${count}`, { headers: hdrs });
        const data = await res.json();

        if (!data.ok || !data.report) {
            const errHtml = `
                <div style="text-align:center;padding:30px;direction:rtl;">
                    <div style="font-size:40px;color:#ef4444;margin-bottom:12px;"><i class="fas fa-exclamation-triangle"></i></div>
                    <h3 style="color:#1e293b;font-size:16px;">تعذر إتمام الفحص الذكي</h3>
                    <p style="color:#64748b;font-size:13px;margin:6px 0 16px;">${escapeHtml(data.error || 'خطأ غير معروف')}</p>
                    <button class="btn-primary" onclick="triggerAiBotScan(${count})"><i class="fas fa-sync-alt"></i> إعادة المحاولة</button>
                </div>
            `;
            openModal('فحص وتحليل ذكاء البوت', errHtml);
            return;
        }

        const rep = data.report;
        const metrics = rep.metrics || {};
        const dropoffs = rep.topDropoffReasons || [];
        const recs = rep.recommendations || [];

        // Store globally to avoid quote escaping issues in HTML
        window.__lastAiRecs = recs;

        // Fetch currently saved rules to show which ones are already active
        let activeRulesList = [];
        try {
            const rulesRes = await fetch('/api/integrations-status?action=bot-corrections-list', { headers: hdrs });
            const rulesData = await rulesRes.json();
            if (rulesData.ok) activeRulesList = rulesData.rules || [];
        } catch (_) {}

        const reportHtml = `
            <div style="display:flex;flex-direction:column;gap:16px;direction:rtl;text-align:right;max-height:80vh;overflow-y:auto;padding-left:4px;">
                <!-- Summary Card -->
                <div style="background:linear-gradient(135deg, #f0fdf4, #f8fafc);border:1px solid #bbf7d0;border-radius:10px;padding:16px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
                        <h4 style="margin:0;font-size:15px;color:#166534;"><i class="fas fa-chart-pie"></i> ملخص فحص ${metrics.totalScanned || count} محادثة أخيرة</h4>
                        <div style="display:flex;gap:6px;">
                            <span class="badge" style="background:#dcfce7;color:#15803d;font-size:12px;">معدل التحويل: <strong>${metrics.conversionRate || '—'}</strong></span>
                            <span class="badge" style="background:#e0e7ff;color:#4338ca;font-size:12px;">أوردرات مكتملة: <strong>${metrics.convertedCount || 0}</strong></span>
                        </div>
                    </div>
                    <p style="margin:0;font-size:13px;color:#334155;line-height:1.6;">${escapeHtml(rep.overview || '')}</p>
                </div>

                <!-- Drop-off Reasons -->
                ${dropoffs.length ? `
                    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:14px;">
                        <h4 style="margin:0 0 8px;font-size:13.5px;color:#991b1b;"><i class="fas fa-user-slash"></i> أبرز أسباب تردد العملاء وعدم الشراء:</h4>
                        <ul style="margin:0;padding-right:20px;font-size:12.5px;color:#7f1d1d;line-height:1.6;">
                            ${dropoffs.map(d => `<li style="margin-bottom:4px;">${escapeHtml(d)}</li>`).join('')}
                        </ul>
                    </div>
                ` : ''}

                <!-- Recommendations with One-Click Activation -->
                <div>
                    <h4 style="margin:0 0 10px;font-size:14px;color:#1e293b;"><i class="fas fa-lightbulb" style="color:#eab308;"></i> اقتراحات وتعديلات ذكية للبوت (اضغط لاعتماد أي توجيه فوراً):</h4>
                    <div style="display:flex;flex-direction:column;gap:12px;">
                        ${recs.map((rec, idx) => {
                            const isAlreadyActive = activeRulesList.some(r => r.customerQuery === rec.title);

                            return `
                                <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:14px;box-shadow:0 1px 3px rgba(0,0,0,0.03);display:flex;flex-direction:column;gap:8px;">
                                    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                                        <strong style="font-size:13.5px;color:#0f172a;">${escapeHtml(rec.title)}</strong>
                                        <span class="badge" style="background:#f1f5f9;color:#475569;font-size:11px;">${escapeHtml(rec.category || 'تطوير البيع')}</span>
                                    </div>
                                    <div style="font-size:12px;color:#64748b;line-height:1.5;">
                                        <strong>المشكلة المرصودة:</strong> ${escapeHtml(rec.problemObserved)}
                                    </div>
                                    <div style="background:#f8fafc;border-right:3px solid #10b981;padding:8px 12px;border-radius:4px;font-size:12.5px;color:#15803d;line-height:1.5;">
                                        <strong>التوجيه والرد المقترح:</strong> "${escapeHtml(rec.suggestedRule)}"
                                    </div>
                                    <div style="display:flex;justify-content:flex-end;margin-top:4px;">
                                        ${isAlreadyActive ? `
                                            <span style="background:#dcfce7;border:1px solid #86efac;color:#15803d;font-weight:700;font-size:12px;padding:6px 14px;border-radius:6px;">
                                                <i class="fas fa-check-circle"></i> تم التفعيل في عقل البوت لايف ✅
                                            </span>
                                        ` : `
                                            <button class="btn-primary" style="background:#10b981;border-color:#10b981;font-size:12px;padding:6px 14px;" onclick="activateSuggestedRuleByIndex(this, ${idx})">
                                                <i class="fas fa-check"></i> موافق - تفعيل في البوت فوراً 🚀
                                            </button>
                                        `}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>

                <div style="display:flex;justify-content:flex-end;margin-top:10px;">
                    <button class="btn-primary btn-outline" type="button" onclick="closeModal()">إغلاق التقرير</button>
                </div>
            </div>
        `;
        openModal('تقرير الفحص الذكي واقتراحات التحسين', reportHtml);

    } catch (e) {
        openModal('فحص ذكاء البوت', `<div style="text-align:center;padding:30px;color:#ef4444;">حدث خطأ: ${e.message}</div>`);
    }
}

async function activateSuggestedRuleByIndex(btn, idx) {
    const rec = (window.__lastAiRecs || [])[idx];
    if (!rec) {
        toast('تعذر تحديد التوجيه', 'error');
        return;
    }

    const title = rec.title || 'توجيه ذكي';
    const idealReply = rec.suggestedRule || '';
    const ruleNote = rec.problemObserved || '';

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري التفعيل في عقل البوت...';
    }

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=bot-correction-save', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({
                customerQuery: title,
                idealReply: idealReply,
                ruleNote: ruleNote,
                sessionId: 'ai-scan-auto'
            })
        });
        const data = await res.json();

        if (data.ok) {
            toast('تم تفعيل التوجيه في عقل البوت بنجاح! سيتم اعتماده في كل المحادثات القادمة.');
            if (btn) {
                btn.style.background = '#dcfce7';
                btn.style.borderColor = '#86efac';
                btn.style.color = '#15803d';
                btn.innerHTML = '<i class="fas fa-check-circle"></i> تم التفعيل في عقل البوت لايف ✅';
            }
            loadBotRules();
        } else {
            toast('فشل التفعيل: ' + (data.error || 'خطأ غير معروف'), 'error');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-redo"></i> إعادة المحاولة';
            }
        }
    } catch (err) {
        toast('خطأ في الاتصال: ' + err.message, 'error');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-redo"></i> إعادة المحاولة';
        }
    }
}


// ===== META CAMPAIGNS & AI MARKETING AUDIT =====
let metaCampaignsData = [];

async function loadMetaCampaigns() {
    const tableBody = document.getElementById('mktCampaignsTableBody');
    const countEl = document.getElementById('mktCampaignsCount');
    const refreshIcon = document.getElementById('mktCampRefreshIcon');

    if (!tableBody) return;
    if (refreshIcon) refreshIcon.className = 'fas fa-spinner fa-spin';

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=marketing-campaigns-list', { headers: hdrs });
        const data = await res.json();

        if (refreshIcon) refreshIcon.className = 'fas fa-sync-alt';

        if (!data.ok) {
            tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-danger)">تعذر جلب الحملات: ${data.error || 'خطأ في الاتصال'}</td></tr>`;
            return;
        }

        metaCampaignsData = data.campaigns || [];
        if (countEl) countEl.textContent = metaCampaignsData.length;

        if (!metaCampaignsData.length) {
            tableBody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-muted)">لا توجد حملات مسجلة في هذا الحساب الإعلاني</td></tr>';
            return;
        }

        const objectiveMap = {
            OUTCOME_SALES: 'مبيعات (Sales)',
            OUTCOME_ENGAGEMENT: 'تفاعل (Engagement)',
            OUTCOME_TRAFFIC: 'زيارات (Traffic)',
            OUTCOME_AWARENESS: 'وعي بالبراند (Awareness)',
            MESSAGES: 'رسائل (Messages)'
        };

        tableBody.innerHTML = metaCampaignsData.map(c => {
            const isActive = c.status === 'ACTIVE';
            const statusBadge = isActive
                ? '<span class="badge" style="background:#dcfce7;color:#15803d;"><i class="fas fa-circle" style="font-size:7px;margin-left:4px;"></i> نشط</span>'
                : '<span class="badge" style="background:#f1f5f9;color:#64748b;"><i class="fas fa-pause" style="font-size:7px;margin-left:4px;"></i> متوقف</span>';

            const objLabel = objectiveMap[c.objective] || c.objective;
            const spendFormatted = Number(c.spend || 0).toLocaleString('ar-EG') + ' ج.م';
            const budgetFormatted = c.dailyBudget ? (Number(c.dailyBudget).toLocaleString('ar-EG') + ' ج.م/يوم') : '—';

            return `
                <tr>
                    <td style="font-weight:600;max-width:260px;direction:rtl;">
                        <a href="https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=303958922504233" target="_blank" style="color:var(--text);text-decoration:none;" title="فتح في مدير الإعلانات">
                            ${escapeHtml(c.name)} <i class="fas fa-external-link-alt" style="font-size:10px;color:var(--text-muted);margin-right:4px;"></i>
                        </a>
                    </td>
                    <td>${statusBadge}</td>
                    <td style="font-size:12px;color:var(--text-muted);">${objLabel}</td>
                    <td style="font-size:12px;">${budgetFormatted}</td>
                    <td style="font-weight:700;color:#0f172a;">${spendFormatted}</td>
                    <td>${Number(c.clicks || 0).toLocaleString()}</td>
                    <td>${c.cpc} ج.م</td>
                    <td>${c.ctr}</td>
                    <td>
                        ${isActive ? `
                            <button class="btn-primary btn-outline" style="color:#ef4444;border-color:#ef4444;font-size:11px;padding:4px 10px;" onclick="toggleCampaign('${c.id}', 'PAUSED', this)">
                                <i class="fas fa-pause"></i> إيقاف
                            </button>
                        ` : `
                            <button class="btn-primary btn-outline" style="color:#10b981;border-color:#10b981;font-size:11px;padding:4px 10px;" onclick="toggleCampaign('${c.id}', 'ACTIVE', this)">
                                <i class="fas fa-play"></i> تشغيل
                            </button>
                        `}
                    </td>
                </tr>
            `;
        }).join('');

    } catch (err) {
        if (refreshIcon) refreshIcon.className = 'fas fa-sync-alt';
        console.error('loadMetaCampaigns error:', err);
    }
}

async function toggleCampaign(campaignId, newStatus, btn) {
    const isPausing = newStatus === 'PAUSED';
    const actionWord = isPausing ? 'إيقاف' : 'تشغيل';

    if (!confirm(`هل أنت متأكد من ${actionWord} هذه الحملة على Meta Ads؟`)) return;

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    }

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=marketing-campaign-toggle', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ campaignId, status: newStatus })
        });
        const data = await res.json();

        if (data.ok) {
            toast(`تم ${actionWord} الحملة بنجاح على Meta Ads!`);
            loadMetaCampaigns();
        } else {
            toast(`تعذر ${actionWord} الحملة: ` + (data.error || 'خطأ في Meta API'), 'error');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = isPausing ? '<i class="fas fa-pause"></i> إيقاف' : '<i class="fas fa-play"></i> تشغيل';
            }
        }
    } catch (e) {
        toast('خطأ في الاتصال: ' + e.message, 'error');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = isPausing ? '<i class="fas fa-pause"></i> إيقاف' : '<i class="fas fa-play"></i> تشغيل';
        }
    }
}

async function toggleCampaignFromModal(campaignId, newStatus, btn) {
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الإيقاف...';
    }
    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=marketing-campaign-toggle', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ campaignId, status: newStatus })
        });
        const data = await res.json();
        if (data.ok) {
            toast('تم إيقاف الحملة بنجاح على Meta Ads!');
            btn.style.background = '#dcfce7';
            btn.style.borderColor = '#86efac';
            btn.style.color = '#15803d';
            btn.innerHTML = '<i class="fas fa-check-circle"></i> تم إيقاف الحملة بنجاح';
            loadMetaCampaigns();
        } else {
            toast('فشل الإيقاف: ' + (data.error || 'خطأ'), 'error');
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-stop"></i> إعادة المحاولة';
        }
    } catch (e) {
        toast('خطأ: ' + e.message, 'error');
        btn.disabled = false;
    }
}

// AI Marketing & Ad Campaign Audit
async function triggerMarketingAiAudit() {
    const loadingHtml = `
        <div style="text-align:center;padding:40px 20px;direction:rtl;">
            <div style="font-size:48px;color:#8b5cf6;margin-bottom:16px;">
                <i class="fas fa-brain fa-spin"></i>
            </div>
            <h3 style="font-size:18px;color:#1e293b;margin-bottom:8px;">جاري الفحص الذكي للحملات ومقارنتها بالتسليم الفعلي...</h3>
            <p style="font-size:13px;color:#64748b;max-width:420px;margin:0 auto 16px;line-height:1.6;">
                الذكاء الاصطناعي يقوم بتحليل صرف كل حملة، تكلفة النقرات، والربط مع الأوردرات المسلمة من بوسطة لاكتشاف الحملات المهدرة للميزانية واقتراح إعلانات رابحة جديدة.
            </p>
        </div>
    `;
    openModal('فحص وتدقيق الإعلانات بالذكاء الاصطناعي (AI Ads Audit)', loadingHtml);

    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=marketing-ai-analysis', { headers: hdrs });
        const data = await res.json();

        if (!data.ok || !data.analysis) {
            openModal('فحص الإعلانات', `
                <div style="text-align:center;padding:30px;direction:rtl;">
                    <div style="font-size:36px;color:#ef4444;margin-bottom:10px;"><i class="fas fa-exclamation-triangle"></i></div>
                    <h3>تعذر تحليل الحملات</h3>
                    <p style="color:#64748b;font-size:13px;">${escapeHtml(data.error || 'خطأ غير متوقع')}</p>
                </div>
            `);
            return;
        }

        const a = data.analysis;
        const audits = a.campaignAudit || [];
        const creatives = a.creativeAngles || a.creativeSuggestions || [];
        const sci = a.scientificAudit || {};

        const html = `
            <div style="display:flex;flex-direction:column;gap:16px;direction:rtl;text-align:right;max-height:80vh;overflow-y:auto;padding-left:4px;">
                <!-- Summary Card -->
                <div style="background:linear-gradient(135deg, #f5f3ff, #faf5ff);border:1px solid #ddd6fe;border-radius:10px;padding:16px;">
                    <h4 style="margin:0 0 6px;font-size:14.5px;color:#6d28d9;"><i class="fas fa-chart-line"></i> تقرير التحليل العلمي المباشر (خوارزميات Meta وسوق التجميل بمصر)</h4>
                    <p style="margin:0 0 10px;font-size:13px;color:#334155;line-height:1.6;">${escapeHtml(a.summary || '')}</p>
                    
                    ${sci.algorithmFinding ? `
                        <div style="background:#fff;border-right:3px solid #8b5cf6;padding:10px 12px;border-radius:6px;font-size:12.5px;color:#1e293b;margin-bottom:8px;line-height:1.5;">
                            <strong>🔬 تحليل الخوارزميات (Meta Auction Formula):</strong> ${escapeHtml(sci.algorithmFinding)}
                        </div>
                    ` : ''}
                    
                    ${sci.egyptMarketInsight ? `
                        <div style="background:#fff;border-right:3px solid #0284c7;padding:10px 12px;border-radius:6px;font-size:12.5px;color:#0f172a;line-height:1.5;">
                            <strong>🇪🇬 مقارنة مع منافسي السوق المصري (Starville, Infinity, etc):</strong> ${escapeHtml(sci.egyptMarketInsight)}
                        </div>
                    ` : ''}
                </div>

                <!-- Campaign Audits (Flags & Pauses) -->
                <div>
                    <h4 style="margin:0 0 10px;font-size:14px;color:#1e293b;"><i class="fas fa-traffic-light"></i> تدقيق الحملات الحالية (إيقاف أو توسيع بالأرقام):</h4>
                    <div style="display:flex;flex-direction:column;gap:10px;">
                        ${audits.map(item => {
                            const rec = item.recommendation || item.action || '';
                            const isPause = rec === 'PAUSE' || rec === 'STOP';
                            const badgeColor = isPause ? 'background:#fee2e2;color:#b91c1c;' : 'background:#dcfce7;color:#15803d;';

                            return `
                                <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                                    <div style="max-width:70%;">
                                        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                                            <strong style="font-size:13.5px;color:#0f172a;">${escapeHtml(item.campaignName)}</strong>
                                            <span class="badge" style="${badgeColor}font-size:11px;">${escapeHtml(item.recommendationLabel || item.actionLabel || rec)}</span>
                                        </div>
                                        <div style="font-size:12px;color:#64748b;line-height:1.5;">${escapeHtml(item.scientificReason || item.reason || '')}</div>
                                    </div>
                                    <div>
                                        ${isPause ? `
                                            <button class="btn-primary" style="background:#ef4444;border-color:#ef4444;font-size:11.5px;padding:5px 12px;" onclick="toggleCampaignFromModal('${item.campaignId}', 'PAUSED', this)">
                                                <i class="fas fa-stop"></i> إيقاف الحملة فوراً
                                            </button>
                                        ` : ''}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>

                <!-- Suggested New Winning Ad Creatives -->
                <div>
                    <h4 style="margin:0 0 10px;font-size:14px;color:#1e293b;"><i class="fas fa-wand-magic-sparkles" style="color:#d946ef;"></i> زوايا إعلانية ونصوص مقترحة للروتينات (مبنية على سيكولوجية المستهلك المصري):</h4>
                    <div style="display:flex;flex-direction:column;gap:12px;">
                        ${creatives.map(c => `
                            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:14px;">
                                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                                    <strong style="font-size:13.5px;color:#8b5cf6;">${escapeHtml(c.bundle || '')}</strong>
                                    ${c.targetProblem ? `<span style="font-size:11.5px;color:#64748b;background:#f1f5f9;padding:2px 8px;border-radius:4px;">حل مشكلة: ${escapeHtml(c.targetProblem)}</span>` : ''}
                                </div>
                                <div style="background:#f8fafc;padding:8px 12px;border-radius:6px;margin-bottom:8px;font-size:12.5px;color:#0f172a;border-right:3px solid #8b5cf6;">
                                    <strong>Hook (أول 3 ثواني من الفيديو):</strong> "${escapeHtml(c.hook3Sec || c.hook || '')}"
                                </div>
                                <div style="font-size:12.5px;color:#334155;line-height:1.6;white-space:pre-wrap;background:#fafafa;padding:10px;border-radius:6px;border:1px dashed #cbd5e1;margin-bottom:8px;">
                                    ${escapeHtml(c.bodyCopy || '')}
                                </div>
                                ${c.competitorEdge ? `
                                    <div style="font-size:11.5px;color:#166534;background:#f0fdf4;padding:6px 10px;border-radius:5px;border:1px solid #bbf7d0;">
                                        <strong>💡 الميزة التنافسية ضد منتجات الصيدليات:</strong> ${escapeHtml(c.competitorEdge)}
                                    </div>
                                ` : ''}
                            </div>
                        `).join('')}
                    </div>
                </div>

                <div style="display:flex;justify-content:flex-end;margin-top:10px;">
                    <button class="btn-primary btn-outline" type="button" onclick="closeModal()">إغلاق التقرير</button>
                </div>
            </div>
        `;
        openModal('تقرير فحص وتدقيق الإعلانات', html);

    } catch (err) {
        openModal('فحص الإعلانات', `<div style="text-align:center;padding:30px;color:#ef4444;">خطأ: ${err.message}</div>`);
    }
}


// ===== FACEBOOK COMMENTS MANAGEMENT =====
let currentCommentsFilter = 'pending';
let currentCommentsSearch = '';
let commentsSearchTimer = null;
let fbCommentsData = [];

async function loadFacebookComments() {
    const container = document.getElementById('fbCommentsContainer');
    const refreshIcon = document.getElementById('fbCommentsRefreshIcon');
    if (refreshIcon) refreshIcon.classList.add('fa-spin');

    try {
        const hdrs = await authHeaders();
        const url = `/api/integrations-status?action=fb-comments-list&status=${encodeURIComponent(currentCommentsFilter)}&search=${encodeURIComponent(currentCommentsSearch)}`;
        const res = await fetch(url, { headers: hdrs });
        const data = await res.json();

        if (refreshIcon) refreshIcon.classList.remove('fa-spin');

        if (!data.ok) {
            container.innerHTML = `<div style="text-align:center;padding:40px;color:#ef4444;"><i class="fas fa-exclamation-triangle"></i> تعذر تحميل التعليقات: ${data.error || 'خطأ غير معروف'}</div>`;
            return;
        }

        fbCommentsData = data.comments || [];
        const pendingCount = data.pendingCount || 0;
        const totalCount = data.total || 0;

        // Update badges & counts
        const pendingBadge = document.getElementById('pendingCommentsBadge');
        if (pendingBadge) {
            if (pendingCount > 0) {
                pendingBadge.textContent = pendingCount;
                pendingBadge.style.display = 'inline-block';
            } else {
                pendingBadge.style.display = 'none';
            }
        }
        const countPendingEl = document.getElementById('fbCountPending');
        if (countPendingEl) countPendingEl.textContent = pendingCount;
        const countTotalEl = document.getElementById('fbCountTotal');
        if (countTotalEl) countTotalEl.textContent = totalCount;

        renderFacebookComments(fbCommentsData);

    } catch (err) {
        if (refreshIcon) refreshIcon.classList.remove('fa-spin');
        container.innerHTML = `<div style="text-align:center;padding:40px;color:#ef4444;"><i class="fas fa-exclamation-triangle"></i> خطأ في جلب التعليقات: ${err.message}</div>`;
    }
}

function filterCommentsStatus(status, btn) {
    currentCommentsFilter = status;
    document.querySelectorAll('#page-comments .filter-bar .filter-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    loadFacebookComments();
}

function debounceCommentsSearch() {
    clearTimeout(commentsSearchTimer);
    commentsSearchTimer = setTimeout(() => {
        currentCommentsSearch = document.getElementById('fbCommentsSearch')?.value.trim() || '';
        loadFacebookComments();
    }, 350);
}

function renderFacebookComments(comments) {
    const container = document.getElementById('fbCommentsContainer');
    if (!container) return;

    if (!comments || comments.length === 0) {
        container.innerHTML = `
            <div class="card" style="text-align:center;padding:50px 20px;color:var(--text-muted,#94a3b8);">
                <div style="font-size:42px;color:#cbd5e1;margin-bottom:12px;"><i class="fab fa-facebook"></i></div>
                <h3 style="color:#475569;font-size:16px;">لا توجد تعليقات في هذا القسم</h3>
                <p style="font-size:13px;margin-top:6px;">أي تعليق جديد على منشورات أو إعلانات صفحة فيسبوك سيظهر هنا تلقائياً ليرد عليه الموظف فوراً.</p>
            </div>
        `;
        return;
    }

    const html = comments.map(c => {
        const isReplied = c.status === 'replied';
        const isIgnored = c.status === 'ignored';
        const dateStr = c.created_at ? new Date(c.created_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }) : '—';
        const repliedTimeStr = c.replied_at ? new Date(c.replied_at).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }) : '';

        return `
            <div class="card" id="comment_card_${escapeHtml(c.comment_id)}" style="padding:16px;border:1px solid #e2e8f0;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,0.05);transition:all 0.2s;">
                <!-- Header -->
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:10px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:10px;">
                        <div style="width:38px;height:38px;border-radius:50%;background:#e0e7ff;color:#3730a3;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;">
                            ${escapeHtml((c.from_name || 'ع').charAt(0))}
                        </div>
                        <div>
                            <div style="display:flex;align-items:center;gap:8px;">
                                <strong style="font-size:14px;color:#0f172a;">${escapeHtml(c.from_name || 'عميل فيسبوك')}</strong>
                                <span style="font-size:11px;color:#1877f2;background:#eff6ff;padding:2px 6px;border-radius:4px;"><i class="fab fa-facebook"></i> فيسبوك</span>
                            </div>
                            <div style="font-size:11.5px;color:var(--text-muted,#94a3b8);margin-top:2px;">
                                <i class="fas fa-clock"></i> ${dateStr} ${c.post_name ? ` · <span>منشور: ${escapeHtml(c.post_name)}</span>` : ''}
                            </div>
                        </div>
                    </div>
                    <div>
                        ${isReplied ? `
                            <span style="background:#d1fae5;color:#065f46;padding:4px 10px;border-radius:12px;font-size:11.5px;font-weight:700;"><i class="fas fa-check-circle"></i> تم الرد بنجاح</span>
                        ` : isIgnored ? `
                            <span style="background:#f1f5f9;color:#64748b;padding:4px 10px;border-radius:12px;font-size:11.5px;font-weight:700;"><i class="fas fa-archive"></i> متجاهل / مكتمل</span>
                        ` : `
                            <span style="background:#fef3c7;color:#b45309;padding:4px 10px;border-radius:12px;font-size:11.5px;font-weight:700;"><i class="fas fa-clock"></i> بانتظار الرد</span>
                        `}
                    </div>
                </div>

                <!-- Comment Body -->
                <div style="font-size:13.5px;color:#1e293b;line-height:1.6;background:#f8fafc;padding:12px 14px;border-radius:8px;border-right:3px solid #1877f2;margin-bottom:12px;">
                    ${escapeHtml(c.message)}
                </div>

                <!-- Replied Box if already replied -->
                ${isReplied ? `
                    <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:10px 14px;border-radius:8px;font-size:13px;color:#166534;margin-bottom:8px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                            <strong><i class="fas fa-reply"></i> رد الصفحة (${escapeHtml(c.replied_by || 'الموظف')}):</strong>
                            <span style="font-size:11px;color:#15803d;">${repliedTimeStr}</span>
                        </div>
                        <div style="white-space:pre-wrap;">${escapeHtml(c.reply_text || '')}</div>
                    </div>
                ` : ''}

                <!-- Actions / Reply Form (if not replied) -->
                ${!isReplied ? `
                    <!-- Quick Reply Chips -->
                    <div style="margin-bottom:8px;">
                        <div style="font-size:11px;color:#64748b;margin-bottom:4px;font-weight:700;">💡 ردود سريعة بضغطة واحدة:</div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn-sm" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:14px;padding:3px 10px;font-size:11.5px;cursor:pointer;" onclick="setQuickReply('${escapeHtml(c.comment_id)}', 'أهلاً بحضرتك يا فندم 💜 روتين التفتيح الكامل 3 منتجات بـ 777 ج والشحن مجاناً والمعاينة قبل الدفع عند الاستلام 🌸')">روتين التفتيح (777 ج)</button>
                            <button type="button" class="btn-sm" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:14px;padding:3px 10px;font-size:11.5px;cursor:pointer;" onclick="setQuickReply('${escapeHtml(c.comment_id)}', 'أهلاً بحضرتك يا فندم 💜 روتين بعد الليزر والنضارة بـ 618 ج والشحن مجاني والمعاينة قبل الدفع عند الاستلام ✨')">روتين بعد الليزر (618 ج)</button>
                            <button type="button" class="btn-sm" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:14px;padding:3px 10px;font-size:11.5px;cursor:pointer;" onclick="setQuickReply('${escapeHtml(c.comment_id)}', 'أهلاً بحضرتك يا فندم 💜 روتين نضارة الوجه وترطيب الجسم بـ 558 ج والشحن مجاني والمعاينة قبل الدفع 🌿')">نضارة الوجه (558 ج)</button>
                            <button type="button" class="btn-sm" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:14px;padding:3px 10px;font-size:11.5px;cursor:pointer;" onclick="setQuickReply('${escapeHtml(c.comment_id)}', 'أهلاً بحضرتك يا فندم نورتينا 💜 بعتنا لحضرتك كل التفاصيل على الخاص، شيكي على رسايلك 🌸')">تم الرد في الخاص</button>
                        </div>
                    </div>

                    <!-- Reply Input -->
                    <div style="margin-bottom:8px;">
                        <textarea id="replyInput_${escapeHtml(c.comment_id)}" rows="2" placeholder="اكتب ردك على التعليق هنا..." style="width:100%;padding:10px;border-radius:8px;border:1px solid #cbd5e1;font-size:13px;font-family:inherit;resize:vertical;box-sizing:border-box;"></textarea>
                    </div>

                    <!-- Action Buttons -->
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                        <div style="display:flex;gap:8px;">
                            <button type="button" id="btnReplyPub_${escapeHtml(c.comment_id)}" class="btn-primary" style="background:#1877f2;border-color:#1877f2;padding:6px 14px;font-size:12.5px;" onclick="submitCommentReply('${escapeHtml(c.comment_id)}', 'public')">
                                <i class="fas fa-paper-plane"></i> إرسال رد في التعليقات
                            </button>
                            <button type="button" id="btnReplyPriv_${escapeHtml(c.comment_id)}" class="btn-primary btn-outline" style="padding:6px 14px;font-size:12.5px;color:#0084ff;border-color:#0084ff;" onclick="submitCommentReply('${escapeHtml(c.comment_id)}', 'private')">
                                <i class="fab fa-facebook-messenger"></i> رد في الخاص (رسالة)
                            </button>
                        </div>
                        <div style="display:flex;gap:6px;">
                            <button type="button" class="btn-sm" style="background:#f8fafc;color:#64748b;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;cursor:pointer;" onclick="changeCommentStatus('${escapeHtml(c.comment_id)}', 'ignored')">
                                <i class="fas fa-check"></i> اكتمال / تجاهل
                            </button>
                            ${c.permalink_url ? `
                                <a href="${escapeHtml(c.permalink_url)}" target="_blank" rel="noopener noreferrer" class="btn-sm" style="background:#f8fafc;color:#1877f2;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;text-decoration:none;display:inline-flex;align-items:center;gap:4px;">
                                    <i class="fas fa-external-link-alt"></i> فتح البوست
                                </a>
                            ` : ''}
                        </div>
                    </div>
                ` : `
                    <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px;">
                        <button type="button" class="btn-sm" style="background:#f8fafc;color:#64748b;border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px;cursor:pointer;" onclick="changeCommentStatus('${escapeHtml(c.comment_id)}', 'pending')">
                            <i class="fas fa-undo"></i> إعادة كمعلق
                        </button>
                        ${c.permalink_url ? `
                            <a href="${escapeHtml(c.permalink_url)}" target="_blank" rel="noopener noreferrer" class="btn-sm" style="background:#f8fafc;color:#1877f2;border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px;text-decoration:none;display:inline-flex;align-items:center;gap:4px;">
                                <i class="fas fa-external-link-alt"></i> فتح البوست
                            </a>
                        ` : ''}
                    </div>
                `}
            </div>
        `;
    }).join('');

    container.innerHTML = html;
}

function setQuickReply(commentId, text) {
    const input = document.getElementById(`replyInput_${commentId}`);
    if (input) {
        input.value = text;
        input.focus();
    }
}

async function submitCommentReply(commentId, replyType = 'public') {
    const input = document.getElementById(`replyInput_${commentId}`);
    const replyText = input ? input.value.trim() : '';

    if (!replyText) {
        toast('من فضلك اكتب نص الرد أولاً', 'error');
        if (input) input.focus();
        return;
    }

    const pubBtn = document.getElementById(`btnReplyPub_${commentId}`);
    const privBtn = document.getElementById(`btnReplyPriv_${commentId}`);
    if (pubBtn) pubBtn.disabled = true;
    if (privBtn) privBtn.disabled = true;

    try {
        toast('جارٍ إرسال الرد إلى فيسبوك...');
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=fb-comment-reply', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({
                commentId,
                replyText,
                repliedBy: 'مسؤول الصفحة',
                replyType,
            }),
        });

        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'فشل إرسال الرد لفيسبوك');

        toast(replyType === 'private' ? '✅ تم إرسال الرد في رسالة خاصة بنجاح!' : '✅ تم نشر الرد في التعليقات بنجاح!');
        loadFacebookComments();

    } catch (err) {
        toast('خطأ في إرسال الرد: ' + (err.message || err), 'error');
        if (pubBtn) pubBtn.disabled = false;
        if (privBtn) privBtn.disabled = false;
    }
}

async function changeCommentStatus(commentId, newStatus) {
    try {
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=fb-comment-status', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ commentId, status: newStatus }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'فشل تحديث الحالة');
        toast('تم تحديث حالة التعليق');
        loadFacebookComments();
    } catch (err) {
        toast('خطأ: ' + err.message, 'error');
    }
}

async function syncFacebookComments() {
    try {
        toast('جارٍ فحص ومزامنة التعليقات من صفحة فيسبوك...');
        const hdrs = await authHeaders();
        const res = await fetch('/api/integrations-status?action=fb-comments-sync', {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ postsLimit: 10 }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'فشل الاتصال بفيسبوك');
        if (data.synced > 0) {
            toast(`✅ تم استيراد وتحديث ${data.synced} تعليق جديد بنجاح!`);
        } else if (data.info) {
            toast(`ℹ️ ${data.info}`, 'info');
        } else {
            toast('✅ تم فحص التعليقات بنجاح');
        }
        loadFacebookComments();
    } catch (err) {
        toast('خطأ أثناء المزامنة: ' + (err.message || err), 'error');
    }
}
