const API_BASE = window.CAMPUS_TRADE_API || 'http://localhost:8080/api';
const STATIC_BASE = API_BASE.replace(/\/api$/, '');
const TOKEN_KEY = 'campus_trade_token';
const USER_KEY = 'campus_trade_user';

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));

function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

function bindEnterSearch(input, search) {
    input?.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        search();
    });
}

function getUser() {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
        return null;
    }
}

function saveUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}

function goHome() {
    window.location.href = '../../index.html';
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

function money(value) {
    return `¥${Number(value || 0).toFixed(2)}`;
}

function formatTime(value) {
    if (!value) return '-';
    return String(value).replace('T', ' ').slice(0, 16);
}

function assetUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    return `${STATIC_BASE}${url.startsWith('/') ? url : `/${url}`}`;
}

function firstImage(images) {
    if (!images) return '';
    return String(images).split(',').map(item => item.trim()).find(Boolean) || '';
}

function statusText(status) {
    const map = {
        ON_SALE: '在售',
        TRADING: '交易中',
        PENDING: '待确认',
        COMPLETED: '已完成',
        FINISHED: '已完成',
        SOLD: '已售出',
        OFF_SHELF: '已下架',
        VIOLATION: '违规下架',
        CANCELED: '已取消',
        CANCELLED: '已取消',
        REJECTED: '已拒绝'
    };
    return map[status] || status || '-';
}

function statusBadge(status) {
    const red = ['SOLD', 'VIOLATION', 'REJECTED', 'CANCELED', 'CANCELLED'];
    const green = ['ON_SALE', 'COMPLETED', 'FINISHED'];
    const orange = ['TRADING', 'PENDING', 'OFF_SHELF'];
    const color = red.includes(status) ? 'red' : green.includes(status) ? 'green' : orange.includes(status) ? 'orange' : '';
    return `<span class="badge ${color}">${statusText(status)}</span>`;
}

async function apiRequest(path, options = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
    };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers
    });
    const text = await response.text();
    let result = null;
    if (text) {
        try {
            result = JSON.parse(text);
        } catch {
            result = text;
        }
    }
    if (!response.ok) throw new Error(result?.message || '请求失败');
    if (result && typeof result === 'object' && 'code' in result) {
        if (result.code !== 0) throw new Error(result.message || '操作失败');
        return result.data;
    }
    return result;
}

async function uploadImage(file) {
    const data = new FormData();
    data.append('file', file);
    const headers = {};
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_BASE}/files/upload`, {
        method: 'POST',
        headers,
        body: data
    });
    const result = await response.json();
    if (!response.ok || result.code !== 0) throw new Error(result.message || '图片上传失败');
    return result.data;
}

async function apiFormRequest(path, data) {
    const headers = {};
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        headers,
        body: data
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.code !== 0) throw new Error(result?.message || '请求失败');
    return result.data;
}

function ensureRole(role) {
    const token = getToken();
    const user = getUser();
    if (!token || !user) {
        goHome();
        return false;
    }
    if (role === 'ADMIN' && user.role !== 'ADMIN') {
        window.location.href = '../student/index.html';
        return false;
    }
    if (role === 'STUDENT' && user.role === 'ADMIN') {
        window.location.href = '../admin/index.html';
        return false;
    }
    return true;
}

function initLayout() {
    const user = getUser() || {};
    const userName = $('#userName');
    if (userName) userName.textContent = user.nickname || user.username || '用户';
    $('#logoutBtn')?.addEventListener('click', () => {
        clearSession();
        goHome();
    });

    const fileName = window.location.pathname.split('/').pop() || 'index.html';
    $$('[data-nav]').forEach(link => {
        link.classList.toggle('active', link.getAttribute('href') === fileName);
    });
    if (user.role === 'STUDENT') {
        refreshUnreadBadge();
        refreshTradeBadge();
    }
}

function setNavBadge(href, count, label) {
    const link = $$('[data-nav]').find(item => item.getAttribute('href') === href);
    if (!link) return;
    let badge = link.querySelector('.nav-badge');
    if (Number(count) <= 0) {
        badge?.remove();
        link.removeAttribute('title');
        return;
    }
    if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        badge.setAttribute('aria-hidden', 'true');
        link.appendChild(badge);
    }
    badge.textContent = Number(count) > 99 ? '99+' : String(count);
    link.title = `${label}：${count}`;
}

function setNavMessageBadge(count) {
    setNavBadge('messages.html', count, '未读留言');
}

async function refreshUnreadBadge() {
    try {
        const count = await apiRequest('/messages/unread-count');
        setNavMessageBadge(count);
    } catch {
        setNavMessageBadge(0);
    }
}

function completedTradeReadKey(userId) {
    return `campus_trade_completed_seen_${userId}`;
}

function getSeenCompletedTradeIds(userId) {
    try {
        const ids = JSON.parse(localStorage.getItem(completedTradeReadKey(userId)) || '[]');
        return new Set(Array.isArray(ids) ? ids.map(String) : []);
    } catch {
        return new Set();
    }
}

function markBuyerCompletedTradesSeen(trades, userId) {
    if (!userId) return;
    const seen = getSeenCompletedTradeIds(userId);
    trades
        .filter(trade =>
            Number(trade.buyerId) === Number(userId) &&
            ['COMPLETED', 'FINISHED'].includes(trade.status)
        )
        .forEach(trade => seen.add(String(trade.id)));
    localStorage.setItem(completedTradeReadKey(userId), JSON.stringify(Array.from(seen)));
}

async function refreshTradeBadge() {
    try {
        const userId = getUser()?.id;
        const result = await apiRequest('/trades');
        const trades = Array.isArray(result) ? result : (result?.records || result?.list || []);
        const seenCompleted = getSeenCompletedTradeIds(userId);
        const sellerPendingCount = trades.filter(trade =>
            Number(trade.sellerId) === Number(userId) && trade.status === 'PENDING'
        ).length;
        const buyerUnreadCompletedCount = trades.filter(trade =>
            Number(trade.buyerId) === Number(userId) &&
            ['COMPLETED', 'FINISHED'].includes(trade.status) &&
            !seenCompleted.has(String(trade.id))
        ).length;
        setNavBadge('my-trades.html', sellerPendingCount + buyerUnreadCompletedCount, '待处理交易通知');
    } catch {
        setNavBadge('my-trades.html', 0, '待处理交易通知');
    }
}

async function loadCategories(selects = []) {
    const categories = await apiRequest('/items/categories');
    selects.filter(Boolean).forEach(select => {
        const current = select.value;
        select.innerHTML = '<option value="">全部分类</option>' + categories.map(item =>
            `<option value="${item.id}">${escapeHtml(item.name)}</option>`
        ).join('');
        if (current) select.value = current;
    });
    return categories;
}

function renderCover(item, index = 0) {
    const image = assetUrl(firstImage(item.images));
    const alt = index % 4;
    return `<div class="item-cover alt-${alt}">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.title)}">` : ''}</div>`;
}

async function initStudentHome() {
    const categorySelect = $('#categoryFilter');

    const loadItems = async () => {
        const params = new URLSearchParams({ pageNum: '1', pageSize: '12', status: 'ON_SALE' });
        const keyword = $('#keyword')?.value.trim();
        const categoryId = categorySelect?.value;
        if (keyword) params.set('keyword', keyword);
        if (categoryId) params.set('categoryId', categoryId);
        const page = await apiRequest(`/items?${params}`);
        const list = page?.records || page?.list || page || [];
        const grid = $('#itemGrid');
        if (!grid) return;
        grid.innerHTML = list.length ? list.map((item, index) => `
            <article class="item-card">
                ${renderCover(item, index)}
                <div class="item-body">
                    <h3 class="item-title">${escapeHtml(item.title)}</h3>
                    <div class="price">${money(item.price)}</div>
                    <p class="desc">${escapeHtml(item.description || item.categoryName || '暂无描述')}</p>
                    <div class="card-bottom">
                        <span class="badge">浏览 ${item.viewCount || 0}</span>
                        <button class="btn" data-detail="${item.id}">查看详情</button>
                    </div>
                </div>
            </article>
        `).join('') : '<div class="empty">暂时没有找到对应物品</div>';
    };

    const categoryPanel = $('.category-nav-panel');
    const toggleButton = $('#resetBtn');

    $('#searchBtn')?.addEventListener('click', loadItems);
    bindEnterSearch($('#keyword'), loadItems);
    toggleButton?.addEventListener('click', () => {
        categoryPanel?.classList.toggle('is-collapsed');
        const isCollapsed = categoryPanel?.classList.contains('is-collapsed');
        toggleButton.setAttribute(
            'aria-label',
            isCollapsed ? '展开分类导航' : '收起分类导航'
        );
        toggleButton.setAttribute('aria-expanded', String(!isCollapsed));
    });
    categorySelect?.addEventListener('change', loadItems);
    $$('.category-nav-link').forEach(button => {
        button.addEventListener('click', () => {
            const keywordInput = $('#keyword');
            if (keywordInput) keywordInput.value = button.dataset.homeKeyword || button.textContent.replace('↗', '').trim();
            if (categorySelect) categorySelect.value = '';
            loadItems();
        });
    });
    $('#publishBtn')?.addEventListener('click', () => {
        window.location.href = 'my-products.html#publish';
    });
    $('#itemGrid')?.addEventListener('click', async event => {
        const button = event.target.closest('[data-detail]');
        if (button) await openItemDetail(button.dataset.detail);
    });
    await loadItems();
}

function bindStudentIridescence() {
    const page = document.body.dataset.page || '';
    if (!page.startsWith('student') || document.body.dataset.iridescenceReady === 'true') return;
    document.body.dataset.iridescenceReady = 'true';

    const updatePosition = event => {
        const x = event ? (event.clientX / window.innerWidth) * 100 : 50;
        const y = event ? (event.clientY / window.innerHeight) * 100 : 45;
        document.body.style.setProperty('--iris-x', `${x.toFixed(2)}%`);
        document.body.style.setProperty('--iris-y', `${y.toFixed(2)}%`);
    };

    updatePosition();
    window.addEventListener('pointermove', updatePosition, { passive: true });
}

async function openItemDetail(id) {
    const item = await apiRequest(`/items/${id}`);
    const modal = $('#detailModal');
    const body = $('#detailBody');
    if (!modal || !body) return;
    const image = assetUrl(firstImage(item.images));
    body.innerHTML = `
        <div class="detail-cover">${image ? `<img class="detail-image" src="${escapeHtml(image)}" alt="${escapeHtml(item.title)}">` : ''}</div>
        <div class="detail-list">
            <strong>物品名称：${escapeHtml(item.title)}</strong>
            <span>分类：${escapeHtml(item.categoryName || '-')}</span>
            <span>价格：<b class="price">${money(item.price)}</b></span>
            <span>状态：${statusBadge(item.status)}</span>
            <span>浏览：${item.viewCount || 0}</span>
            <span>描述：${escapeHtml(item.description || '暂无描述')}</span>
        </div>
        <textarea id="messageText" class="field" style="width:100%;height:90px;padding-top:12px" placeholder="想咨询卖家的问题..."></textarea>
        <div class="toolbar" style="margin-top:14px">
            <button class="btn" id="sendMessageBtn">留言咨询</button>
            <button class="btn green" id="startTradeBtn">发起交易</button>
        </div>
    `;
    modal.classList.add('open');
    $('#sendMessageBtn')?.addEventListener('click', async () => {
        const content = $('#messageText')?.value.trim();
        if (!content) return alert('请先输入留言内容');
        await apiRequest('/messages', {
            method: 'POST',
            body: JSON.stringify({ itemId: item.id, content })
        });
        $('#messageText').value = '';
        alert('留言已发送');
    });
    $('#startTradeBtn')?.addEventListener('click', async () => {
        await apiRequest('/trades', {
            method: 'POST',
            body: JSON.stringify({ itemId: item.id })
        });
        await refreshTradeBadge();
        alert('交易已发起，请到“我的交易”查看');
        modal.classList.remove('open');
    });
}

async function initStudentProducts() {
    const categorySelect = $('#publishCategory');
    const publishForm = $('#publishForm');
    const publishPanel = $('#publishPanel');
    const publishSubmitButton = $('#publishSubmitBtn');
    const cancelEditButton = $('#cancelEditBtn');
    const aiAnalyzeButton = $('#aiAnalyzeBtn');
    const aiAnalyzeStatus = $('#aiAnalyzeStatus');
    let editingItem = null;
    await loadCategories([categorySelect]);

    const resetEditor = () => {
        editingItem = null;
        publishForm?.reset();
        if ($('#imagePreview')) $('#imagePreview').textContent = '';
        if (aiAnalyzeStatus) aiAnalyzeStatus.textContent = '请先选择一张清晰的商品图片';
        if (aiAnalyzeButton) {
            aiAnalyzeButton.disabled = true;
            aiAnalyzeButton.textContent = 'AI 识别并估价';
        }
        if (publishSubmitButton) publishSubmitButton.textContent = '提交发布';
        cancelEditButton?.classList.add('hidden');
    };

    const openEditor = async id => {
        const item = await apiRequest(`/items/${id}`);
        editingItem = item;
        if (!publishForm) return;
        publishForm.elements.title.value = item.title || '';
        publishForm.elements.categoryId.value = item.categoryId || '';
        publishForm.elements.price.value = item.price ?? '';
        publishForm.elements.description.value = item.description || '';
        const existingImages = String(item.images || '').split(',').filter(Boolean).length;
        if ($('#imagePreview')) {
            $('#imagePreview').textContent = existingImages
                ? `当前已有 ${existingImages} 张图片；不重新选择将保留原图`
                : '当前没有图片，可重新选择上传';
        }
        if (publishSubmitButton) publishSubmitButton.textContent = '保存修改';
        cancelEditButton?.classList.remove('hidden');
        publishPanel?.classList.remove('hidden');
        publishPanel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const loadMine = async () => {
        const list = await apiRequest('/items/mine');
        const tbody = $('#myProductsBody');
        if (!tbody) return;
        tbody.innerHTML = list.length ? list.map(item => `
            <tr>
                <td>${escapeHtml(item.title)}</td>
                <td>${escapeHtml(item.categoryName || '-')}</td>
                <td><span class="my-product-price">${money(item.price)}</span></td>
                <td>${formatTime(item.createdAt)}</td>
                <td>${statusBadge(item.status)}</td>
                <td>
                    <div class="table-actions">
                        <button class="btn ghost" data-edit="${item.id}">修改</button>
                        ${item.status === 'ON_SALE' ? `<button class="btn orange" data-off="${item.id}">下架</button>` : ''}
                    </div>
                </td>
            </tr>
        `).join('') : '<tr><td colspan="6" class="empty">你还没有发布物品</td></tr>';
    };

    $('#togglePublishBtn')?.addEventListener('click', () => {
        if (!publishPanel?.classList.contains('hidden') && editingItem) resetEditor();
        publishPanel?.classList.toggle('hidden');
    });
    if (window.location.hash === '#publish') publishPanel?.classList.remove('hidden');

    cancelEditButton?.addEventListener('click', () => {
        resetEditor();
        publishPanel?.classList.add('hidden');
    });

    $('#publishImages')?.addEventListener('change', event => {
        const names = Array.from(event.target.files || []).map(file => file.name);
        $('#imagePreview').textContent = names.length ? `已选择：${names.join('、')}` : '';
        if (aiAnalyzeButton) aiAnalyzeButton.disabled = names.length === 0;
        if (aiAnalyzeStatus) {
            aiAnalyzeStatus.textContent = names.length
                ? '图片已就绪，点击按钮即可自动填写'
                : '请先选择一张清晰的商品图片';
        }
    });

    aiAnalyzeButton?.addEventListener('click', async () => {
        const image = $('#publishImages')?.files?.[0];
        if (!image) return alert('请先选择一张商品图片');
        const hintParts = [
            publishForm?.elements.title?.value,
            publishForm?.elements.description?.value
        ].filter(Boolean);
        const data = new FormData();
        data.append('image', image);
        if (hintParts.length) data.append('hint', hintParts.join('；'));

        aiAnalyzeButton.disabled = true;
        aiAnalyzeButton.classList.add('loading');
        aiAnalyzeButton.textContent = 'AI 正在分析...';
        if (aiAnalyzeStatus) aiAnalyzeStatus.textContent = '正在识别商品并结合历史交易估价，请稍候';
        try {
            const result = await apiFormRequest('/ai/item-analysis', data);
            publishForm.elements.title.value = result.title || '';
            publishForm.elements.categoryId.value = String(result.categoryId || '');
            publishForm.elements.price.value = result.suggestedPrice ?? '';
            publishForm.elements.description.value = result.description || '';
            const confidence = Math.round(Number(result.confidence || 0) * 100);
            if (aiAnalyzeStatus) {
                aiAnalyzeStatus.innerHTML = `识别为 <b>${escapeHtml(result.condition || '二手商品')}</b>，建议区间 <b>${money(result.priceMin)}–${money(result.priceMax)}</b>；${escapeHtml(result.priceBasis || 'AI 估价')}，置信度 ${confidence}%`;
            }
        } catch (error) {
            if (aiAnalyzeStatus) aiAnalyzeStatus.textContent = error.message || 'AI 分析失败，请稍后重试';
        } finally {
            aiAnalyzeButton.disabled = false;
            aiAnalyzeButton.classList.remove('loading');
            aiAnalyzeButton.textContent = '重新识别并估价';
        }
    });

    publishForm?.addEventListener('submit', async event => {
        event.preventDefault();
        const form = new FormData(event.target);
        const files = Array.from($('#publishImages')?.files || []);
        const imageUrls = [];
        for (const file of files) {
            imageUrls.push(await uploadImage(file));
        }
        const payload = {
            title: String(form.get('title') || '').trim(),
            categoryId: Number(form.get('categoryId')),
            price: Number(form.get('price')),
            description: String(form.get('description') || '').trim(),
            images: imageUrls.length ? imageUrls.join(',') : (editingItem?.images || '')
        };
        await apiRequest(editingItem ? `/items/${editingItem.id}` : '/items', {
            method: editingItem ? 'PUT' : 'POST',
            body: JSON.stringify({
                ...payload
            })
        });
        const wasEditing = Boolean(editingItem);
        resetEditor();
        publishPanel?.classList.add('hidden');
        alert(wasEditing ? '修改成功' : '发布成功');
        await loadMine();
    });

    $('#myProductsBody')?.addEventListener('click', async event => {
        const editButton = event.target.closest('[data-edit]');
        if (editButton) {
            await openEditor(editButton.dataset.edit);
            return;
        }
        const offButton = event.target.closest('[data-off]');
        if (offButton) {
            await apiRequest(`/items/${offButton.dataset.off}/off-shelf`, { method: 'PUT' });
            await loadMine();
        }
    });
    await loadMine();
}

async function initStudentTrades() {
    const loadTrades = async () => {
        const role = $('#roleFilter')?.value || '';
        const status = $('#statusFilter')?.value || '';
        const user = getUser() || {};
        let list = await apiRequest('/trades');
        markBuyerCompletedTradesSeen(list, user.id);
        if (role === 'buyer') list = list.filter(item => item.buyerId === user.id);
        if (role === 'seller') list = list.filter(item => item.sellerId === user.id);
        if (status) list = list.filter(item => item.status === status);
        const tbody = $('#tradesBody');
        tbody.innerHTML = list.length ? list.map(item => {
            const myRole = item.buyerId === user.id ? '买家' : '卖家';
            const other = item.buyerId === user.id ? item.sellerName : item.buyerName;
            const canConfirm = item.sellerId === user.id && ['PENDING', 'TRADING'].includes(item.status);
            const canCancel = ['PENDING', 'TRADING'].includes(item.status);
            return `
                <tr>
                    <td>T${escapeHtml(item.id)}</td>
                    <td>${escapeHtml(item.itemTitle || item.itemName || '-')}</td>
                    <td><span class="badge ${myRole === '卖家' ? 'green' : ''}">${myRole}</span></td>
                    <td>${escapeHtml(other || '-')}</td>
                    <td class="trade-price">${money(item.price)}</td>
                    <td>${formatTime(item.createdAt)}</td>
                    <td>${statusBadge(item.status)}</td>
                    <td>
                        ${canConfirm ? `<button class="btn green" data-confirm="${item.id}">确认完成</button>` : ''}
                        ${canCancel ? `<button class="btn gray" data-cancel="${item.id}">取消</button>` : statusText(item.status)}
                    </td>
                </tr>
            `;
        }).join('') : '<tr><td colspan="8" class="empty">暂无交易记录</td></tr>';
    };
    $('#filterBtn')?.addEventListener('click', loadTrades);
    $('#tradeResetBtn')?.addEventListener('click', () => {
        $('#roleFilter').value = '';
        $('#statusFilter').value = '';
        loadTrades();
    });
    $('#tradesBody')?.addEventListener('click', async event => {
        const confirm = event.target.closest('[data-confirm]');
        const cancel = event.target.closest('[data-cancel]');
        if (confirm) await apiRequest(`/trades/${confirm.dataset.confirm}/confirm`, { method: 'PUT' });
        if (cancel) await apiRequest(`/trades/${cancel.dataset.cancel}/cancel`, { method: 'PUT' });
        if (confirm || cancel) {
            await loadTrades();
            await refreshTradeBadge();
        }
    });
    await loadTrades();
    await refreshTradeBadge();
}

async function initStudentMessages() {
    const currentUser = getUser() || {};
    const list = await apiRequest('/messages');
    const count = await apiRequest('/messages/unread-count').catch(() => 0);
    const countBox = $('#unreadCount');
    if (countBox) countBox.textContent = count;
    const tbody = $('#messagesBody');
    tbody.innerHTML = list.length ? list.map(item => `
        <tr>
            <td>${escapeHtml(item.itemTitle || '-')}</td>
            <td><span class="message-sender">${Number(item.senderId) === Number(currentUser.id) ? `我 → ${escapeHtml(item.receiverName || '对方')}` : escapeHtml(item.senderName || '对方')}</span></td>
            <td>${escapeHtml(item.content)}</td>
            <td>${item.readStatus === 0 ? '<span class="badge red">未读</span>' : '<span class="badge green">已读</span>'}</td>
            <td>${formatTime(item.createdAt)}</td>
            <td>
                ${item.readStatus === 0 && Number(item.receiverId) === Number(currentUser.id) ? `<button class="btn" data-read="${item.id}">标记已读</button>` : ''}
                <button class="btn green" data-reply="${item.id}">回复</button>
            </td>
        </tr>
    `).join('') : '<tr><td colspan="6" class="empty">暂无留言</td></tr>';
    tbody.addEventListener('click', async event => {
        const readButton = event.target.closest('[data-read]');
        if (readButton) {
            await apiRequest(`/messages/${readButton.dataset.read}/read`, { method: 'PUT' });
            window.location.reload();
            return;
        }
        const replyButton = event.target.closest('[data-reply]');
        if (!replyButton) return;
        const message = list.find(item => String(item.id) === String(replyButton.dataset.reply));
        if (!message) return;
        const receiverId = Number(message.senderId) === Number(currentUser.id) ? message.receiverId : message.senderId;
        const content = prompt(`回复 ${Number(message.senderId) === Number(currentUser.id) ? (message.receiverName || '对方') : (message.senderName || '对方')}：`);
        if (!content || !content.trim()) return;
        await apiRequest('/messages', {
            method: 'POST',
            body: JSON.stringify({
                itemId: message.itemId,
                receiverId,
                content: content.trim()
            })
        });
        alert('回复已发送');
        window.location.reload();
    });
}

async function initStudentProfile() {
    let user = getUser();
    const profileBody = $('#profileBody');
    const renderProfile = currentUser => {
        profileBody.innerHTML = `
            <form class="form-grid" id="profileForm">
                <input class="field" name="username" value="${escapeHtml(currentUser.username || '')}" disabled>
                <input class="field" name="nickname" value="${escapeHtml(currentUser.nickname || '')}" placeholder="昵称">
                <input class="field" name="phone" value="${escapeHtml(currentUser.phone || '')}" placeholder="联系电话">
                <input class="field" name="avatar" value="${escapeHtml(currentUser.avatar || '')}" placeholder="头像地址">
                <button class="btn" type="submit">保存资料</button>
            </form>
        `;
        $('#profileForm')?.addEventListener('submit', async event => {
            event.preventDefault();
            const form = new FormData(event.target);
            const updated = await apiRequest('/auth/me', {
                method: 'PUT',
                body: JSON.stringify({
                    nickname: String(form.get('nickname') || '').trim(),
                    phone: String(form.get('phone') || '').trim(),
                    avatar: String(form.get('avatar') || '').trim()
                })
            });
            saveUser(updated);
            alert('资料已保存');
            initLayout();
            renderProfile(updated);
        });
    };

    if (user) {
        renderProfile(user);
    }
    try {
        user = await apiRequest('/auth/me');
        saveUser(user);
        initLayout();
        renderProfile(user);
    } catch (error) {
        if (!user) {
            alert('请先登录');
            goHome();
        }
    }
}

async function initAdminHome() {
    const stats = await apiRequest('/admin/stats').catch(() => ({}));
    $('#adminStats').innerHTML = `
        <div class="stat-card"><span class="stat-number">${stats.userCount || 0}</span>用户总数</div>
        <div class="stat-card"><span class="stat-number">${stats.itemCount || 0}</span>商品数量</div>
        <div class="stat-card"><span class="stat-number">${stats.completedTradeCount || 0}</span>完成交易</div>
    `;
    const loadUsers = () => renderAdminUsers('#homeUsersBody', 4);
    const loadItems = () => renderAdminItems('#homeItemsBody', 5);

    $('#homeUsersBody')?.addEventListener('click', async event => {
        const button = event.target.closest('[data-user-status]');
        if (!button) return;
        await apiRequest(`/admin/users/${button.dataset.userStatus}/status?status=${button.dataset.status}`, { method: 'PUT' });
        await loadUsers();
    });
    $('#homeItemsBody')?.addEventListener('click', async event => {
        const button = event.target.closest('[data-take-down]');
        if (!button) return;
        await apiRequest(`/admin/items/${button.dataset.takeDown}/take-down`, { method: 'PUT' });
        await loadItems();
    });

    await loadUsers();
    await loadItems();
}

async function renderAdminUsers(target, size = 20, keyword = '') {
    const params = new URLSearchParams({ pageNum: '1', pageSize: String(size) });
    if (keyword) params.set('keyword', keyword);
    const page = await apiRequest(`/admin/users?${params}`);
    const list = page?.records || page?.list || page || [];
    $(target).innerHTML = list.length ? list.map(user => `
        <tr>
            <td>${escapeHtml(user.username)}</td>
            <td>${escapeHtml(user.nickname || user.username)}</td>
            <td>${escapeHtml(user.phone || '-')}</td>
            <td>${formatTime(user.createdAt)}</td>
            <td>${user.role === 'ADMIN' ? '-' : `<button class="btn orange" data-user-status="${user.id}" data-status="${user.status === 1 ? 0 : 1}">${user.status === 1 ? '禁用' : '启用'}</button>`}</td>
        </tr>
    `).join('') : '<tr><td colspan="5" class="empty">暂无用户</td></tr>';
}

async function renderAdminItems(target, size = 20, filters = {}) {
    const params = new URLSearchParams({ pageNum: '1', pageSize: String(size) });
    if (filters.keyword) params.set('keyword', filters.keyword);
    if (filters.categoryId) params.set('categoryId', filters.categoryId);
    if (filters.status) params.set('status', filters.status);
    const page = await apiRequest(`/items?${params}`);
    const list = page?.records || page?.list || page || [];
    $(target).innerHTML = list.length ? list.map(item => `
        <tr>
            <td>P${escapeHtml(item.id)}</td>
            <td>${escapeHtml(item.title)}</td>
            <td>${escapeHtml(item.categoryName || '-')}</td>
            <td class="price" style="font-size:18px">${money(item.price)}</td>
            <td>${escapeHtml(item.sellerName || item.sellerUsername || '-')}</td>
            <td>${formatTime(item.createdAt)}</td>
            <td>${statusBadge(item.status)}</td>
            <td>${item.status === 'ON_SALE' ? `<button class="btn red" data-take-down="${item.id}">强制下架</button>` : '-'}</td>
        </tr>
    `).join('') : '<tr><td colspan="8" class="empty">暂无商品</td></tr>';
}

async function initAdminUsers() {
    const load = () => renderAdminUsers('#usersBody', 50, $('#userKeyword')?.value.trim() || '');
    $('#userSearchBtn')?.addEventListener('click', load);
    bindEnterSearch($('#userKeyword'), load);
    $('#usersBody')?.addEventListener('click', async event => {
        const button = event.target.closest('[data-user-status]');
        if (!button) return;
        await apiRequest(`/admin/users/${button.dataset.userStatus}/status?status=${button.dataset.status}`, { method: 'PUT' });
        await load();
    });
    await load();
}

async function initAdminProducts() {
    await loadCategories([$('#adminCategory')]);
    const load = () => renderAdminItems('#productsBody', 80, {
        keyword: $('#adminKeyword')?.value.trim(),
        categoryId: $('#adminCategory')?.value,
        status: $('#adminStatus')?.value
    });
    $('#adminProductSearchBtn')?.addEventListener('click', load);
    bindEnterSearch($('#adminKeyword'), load);
    $('#adminProductResetBtn')?.addEventListener('click', () => {
        $('#adminKeyword').value = '';
        $('#adminCategory').value = '';
        $('#adminStatus').value = '';
        load();
    });
    $('#productsBody')?.addEventListener('click', async event => {
        const button = event.target.closest('[data-take-down]');
        if (!button) return;
        await apiRequest(`/admin/items/${button.dataset.takeDown}/take-down`, { method: 'PUT' });
        await load();
    });
    await load();
}

async function initAdminTrades() {
    const load = async () => {
        const params = new URLSearchParams({ pageNum: '1', pageSize: '80' });
        const keyword = $('#adminTradeKeyword')?.value.trim();
        const status = $('#adminTradeStatus')?.value;
        if (keyword) params.set('keyword', keyword);
        if (status) params.set('status', status);
        const page = await apiRequest(`/admin/trades?${params}`);
        const list = page?.records || page?.list || page || [];
        $('#adminTradesBody').innerHTML = list.length ? list.map(item => `
            <tr>
                <td>T${escapeHtml(item.id)}</td>
                <td>${escapeHtml(item.itemTitle || '-')}</td>
                <td>${escapeHtml(item.sellerName || '-')}</td>
                <td>${escapeHtml(item.buyerName || '-')}</td>
                <td class="trade-price">${money(item.price)}</td>
                <td>${formatTime(item.createdAt)}</td>
                <td>${statusBadge(item.status)}</td>
            </tr>
        `).join('') : '<tr><td colspan="7" class="empty">暂无交易记录</td></tr>';
    };
    $('#adminTradeSearchBtn')?.addEventListener('click', load);
    bindEnterSearch($('#adminTradeKeyword'), load);
    $('#adminTradeResetBtn')?.addEventListener('click', () => {
        $('#adminTradeKeyword').value = '';
        $('#adminTradeStatus').value = '';
        load();
    });
    await load();
}

async function initAdminStatistics() {
    const stats = await apiRequest('/admin/stats').catch(() => ({}));
    $('#statsCards').innerHTML = `
        <div class="stat-card"><span class="stat-number">${stats.itemCount || 0}</span>物品发布数量</div>
        <div class="stat-card"><span class="stat-number">${stats.completedTradeCount || 0}</span>交易完成数量</div>
        <div class="stat-card"><span class="stat-number">${money(stats.tradeAmount || 0)}</span>交易总金额</div>
    `;
    const hot = await apiRequest('/admin/hot-categories').catch(() => []);
    const totalCategoryTrades = hot.reduce((sum, item) => sum + Number(item.tradeCount || 0), 0);
    $('#hotCategoryBody').innerHTML = hot.length ? hot.map((item, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHtml(item.categoryName || item.name)}</td>
            <td>${Number(item.tradeCount || 0)}</td>
            <td>${totalCategoryTrades ? `${(Number(item.tradeCount || 0) * 100 / totalCategoryTrades).toFixed(1)}%` : '0%'}</td>
        </tr>
    `).join('') : '<tr><td colspan="4" class="empty">暂无排行数据</td></tr>';
    $('#exportStatsBtn')?.addEventListener('click', async () => {
        const response = await fetch(`${API_BASE}/admin/trade-report/export?start=2000-01-01&end=2099-12-31`, {
            headers: { Authorization: `Bearer ${getToken()}` }
        });
        if (!response.ok) throw new Error('导出失败');
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `校园二手交易报表-${new Date().toISOString().slice(0, 10)}.xlsx`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    });
}

function bindModalClose() {
    $$('.modal').forEach(modal => {
        modal.addEventListener('click', event => {
            if (event.target === modal || event.target.closest('[data-close]')) {
                modal.classList.remove('open');
            }
        });
    });
}

async function initStudentMessagesChat() {
    const currentUser = getUser() || {};
    const list = await apiRequest('/messages');
    const count = await apiRequest('/messages/unread-count').catch(() => 0);
    const countBox = $('#unreadCount');
    if (countBox) countBox.textContent = count;

    const tbody = $('#messagesBody');
    const panel = tbody?.closest('.panel');
    const tableWrap = panel?.querySelector('.table-wrap');
    if (!tableWrap) return;

    if (!list.length) {
        tableWrap.innerHTML = '<div class="chat-empty">暂无留言。你可以在商品详情里先联系卖家。</div>';
        return;
    }

    const conversations = new Map();
    list.forEach(message => {
        const mine = Number(message.senderId) === Number(currentUser.id);
        const otherId = mine ? message.receiverId : message.senderId;
        const otherName = mine ? message.receiverName : message.senderName;
        const key = `${message.itemId}-${otherId}`;
        if (!conversations.has(key)) {
            conversations.set(key, {
                key,
                itemId: message.itemId,
                itemTitle: message.itemTitle || '未知物品',
                otherId,
                otherName: otherName || '同学',
                messages: []
            });
        }
        conversations.get(key).messages.push(message);
    });

    const conversationList = Array.from(conversations.values()).map(conversation => {
        conversation.messages.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
        conversation.latest = conversation.messages[conversation.messages.length - 1];
        conversation.unread = conversation.messages.filter(item =>
            item.readStatus === 0 && Number(item.receiverId) === Number(currentUser.id)
        ).length;
        return conversation;
    }).sort((a, b) => new Date(b.latest.createdAt || 0) - new Date(a.latest.createdAt || 0));

    tableWrap.innerHTML = `
        <div class="chat-shell">
            <aside class="chat-list" id="conversationList"></aside>
            <section class="chat-room">
                <div class="chat-room-head" id="chatRoomHead"></div>
                <div class="chat-messages" id="chatMessages"></div>
                <form class="chat-input-bar" id="chatForm">
                    <input class="field" id="chatText" autocomplete="off" placeholder="输入回复内容，按 Enter 发送">
                    <button class="btn" type="submit">发送</button>
                </form>
            </section>
        </div>
    `;

    const listBox = $('#conversationList');
    const headBox = $('#chatRoomHead');
    const messagesBox = $('#chatMessages');
    const form = $('#chatForm');
    const input = $('#chatText');
    let activeKey = conversationList[0]?.key;

    const renderList = () => {
        listBox.innerHTML = conversationList.map(conversation => `
            <button class="chat-conversation ${conversation.key === activeKey ? 'active' : ''}" data-chat="${conversation.key}">
                <span class="chat-avatar">${escapeHtml((conversation.otherName || '?').slice(0, 1))}</span>
                <span class="chat-conversation-main">
                    <strong>${escapeHtml(conversation.otherName)}</strong>
                    <small>${escapeHtml(conversation.itemTitle)}</small>
                    <em>${escapeHtml(conversation.latest.content || '')}</em>
                </span>
                ${conversation.unread ? `<span class="chat-unread">${conversation.unread}</span>` : ''}
            </button>
        `).join('');
    };

    const markActiveRead = async conversation => {
        const unreadMessages = conversation.messages.filter(item =>
            item.readStatus === 0 && Number(item.receiverId) === Number(currentUser.id)
        );
        if (!unreadMessages.length) return;
        unreadMessages.forEach(item => item.readStatus = 1);
        conversation.unread = 0;
        if (countBox) {
            countBox.textContent = Math.max(0, Number(countBox.textContent || 0) - unreadMessages.length);
            setNavMessageBadge(Number(countBox.textContent || 0));
        }
        renderList();
        await Promise.all(unreadMessages.map(item =>
            apiRequest(`/messages/${item.id}/read`, { method: 'PUT' }).catch(() => null)
        ));
    };

    const renderChat = async () => {
        const conversation = conversations.get(activeKey);
        if (!conversation) return;
        headBox.innerHTML = `
            <div>
                <strong>${escapeHtml(conversation.otherName)}</strong>
                <span>关于：${escapeHtml(conversation.itemTitle)}</span>
            </div>
        `;
        messagesBox.innerHTML = conversation.messages.map(message => {
            const mine = Number(message.senderId) === Number(currentUser.id);
            const name = mine ? '我' : conversation.otherName;
            return `
                <div class="chat-message ${mine ? 'mine' : 'theirs'}">
                    <div class="chat-avatar">${escapeHtml((name || '?').slice(0, 1))}</div>
                    <div class="chat-message-body">
                        <div class="chat-meta">${escapeHtml(name)} · ${formatTime(message.createdAt)}</div>
                        <div class="chat-bubble">${escapeHtml(message.content)}</div>
                    </div>
                </div>
            `;
        }).join('');
        messagesBox.scrollTop = messagesBox.scrollHeight;
        await markActiveRead(conversation);
    };

    listBox.addEventListener('click', event => {
        const button = event.target.closest('[data-chat]');
        if (!button) return;
        activeKey = button.dataset.chat;
        renderList();
        renderChat();
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const content = input.value.trim();
        const conversation = conversations.get(activeKey);
        if (!content || !conversation) return;
        input.disabled = true;
        const sent = await apiRequest('/messages', {
            method: 'POST',
            body: JSON.stringify({
                itemId: conversation.itemId,
                receiverId: conversation.otherId,
                content
            })
        });
        const localMessage = {
            ...sent,
            itemId: conversation.itemId,
            itemTitle: conversation.itemTitle,
            senderId: currentUser.id,
            senderName: currentUser.nickname || currentUser.username || '我',
            receiverId: conversation.otherId,
            receiverName: conversation.otherName,
            content,
            readStatus: 0,
            createdAt: sent.createdAt || new Date().toISOString()
        };
        conversation.messages.push(localMessage);
        conversation.latest = localMessage;
        input.value = '';
        input.disabled = false;
        input.focus();
        renderList();
        await renderChat();
    });

    renderList();
    await renderChat();
}

async function initStudentProfileEnhanced() {
    let user = getUser();
    const profileBody = $('#profileBody');
    if (!profileBody) return;

    const renderProfile = currentUser => {
        const avatar = currentUser.avatar ? assetUrl(currentUser.avatar) : '';
        const displayName = currentUser.nickname || currentUser.username || '同学';
        profileBody.innerHTML = `
            <div class="profile-layout">
                <aside class="profile-card">
                    <div class="profile-avatar-wrap">
                        ${avatar
                            ? `<img class="profile-avatar-img" id="avatarPreview" src="${escapeHtml(avatar)}" alt="头像">`
                            : `<div class="profile-avatar-placeholder" id="avatarPreview">${escapeHtml(displayName.slice(0, 1))}</div>`
                        }
                    </div>
                    <strong>${escapeHtml(displayName)}</strong>
                    <span>${escapeHtml(currentUser.username || '')}</span>
                    <label class="btn avatar-upload">
                        上传头像
                        <input type="file" id="avatarFile" accept="image/*" hidden>
                    </label>
                    <small>支持本地图片上传，也可以填写头像地址。</small>
                </aside>

                <form class="profile-form" id="profileForm">
                    <label class="form-item">
                        <span>登录账号</span>
                        <input class="field" name="username" value="${escapeHtml(currentUser.username || '')}" disabled>
                    </label>
                    <label class="form-item">
                        <span>姓名 / 昵称</span>
                        <input class="field" name="nickname" value="${escapeHtml(currentUser.nickname || '')}" placeholder="请输入姓名或昵称">
                    </label>
                    <label class="form-item">
                        <span>联系电话</span>
                        <input class="field" name="phone" value="${escapeHtml(currentUser.phone || '')}" placeholder="请输入联系电话">
                    </label>
                    <label class="form-item">
                        <span>头像地址</span>
                        <input class="field" id="avatarInput" name="avatar" value="${escapeHtml(currentUser.avatar || '')}" placeholder="上传后自动填入，也可手动填写 URL">
                    </label>
                    <button class="btn profile-save" type="submit">保存资料</button>
                </form>
            </div>
        `;

        $('#avatarFile')?.addEventListener('change', async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            const uploadButton = event.target.closest('.avatar-upload');
            uploadButton?.classList.add('loading');
            try {
                const url = await uploadImage(file);
                const input = $('#avatarInput');
                if (input) input.value = url;
                const preview = $('#avatarPreview');
                if (preview) {
                    preview.outerHTML = `<img class="profile-avatar-img" id="avatarPreview" src="${escapeHtml(assetUrl(url))}" alt="头像">`;
                }
            } finally {
                uploadButton?.classList.remove('loading');
            }
        });

        $('#profileForm')?.addEventListener('submit', async event => {
            event.preventDefault();
            const form = new FormData(event.target);
            const updated = await apiRequest('/auth/me', {
                method: 'PUT',
                body: JSON.stringify({
                    nickname: String(form.get('nickname') || '').trim(),
                    phone: String(form.get('phone') || '').trim(),
                    avatar: String(form.get('avatar') || '').trim()
                })
            });
            saveUser(updated);
            initLayout();
            renderProfile(updated);
            alert('资料已保存');
        });
    };

    if (user) renderProfile(user);
    try {
        user = await apiRequest('/auth/me');
        saveUser(user);
        initLayout();
        renderProfile(user);
    } catch (error) {
        if (!user) {
            alert('请先登录');
            goHome();
        }
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const page = document.body.dataset.page;
    const role = page?.startsWith('admin') ? 'ADMIN' : 'STUDENT';
    if (!ensureRole(role)) return;
    initLayout();
    bindStudentIridescence();
    bindModalClose();

    const map = {
        studentHome: initStudentHome,
        studentProducts: initStudentProducts,
        studentTrades: initStudentTrades,
        studentMessages: initStudentMessagesChat,
        studentProfile: initStudentProfileEnhanced,
        adminHome: initAdminHome,
        adminUsers: initAdminUsers,
        adminProducts: initAdminProducts,
        adminTrades: initAdminTrades,
        adminStatistics: initAdminStatistics
    };
    try {
        await map[page]?.();
    } catch (error) {
        alert(error.message || '页面加载失败');
    }
});
