document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
        event.preventDefault();
        document.querySelector(link.getAttribute('href')).scrollIntoView({ behavior: 'smooth' });
    });
});

document.querySelectorAll('[data-scroll-target]').forEach(button => {
    button.addEventListener('click', () => {
        document.querySelector(button.dataset.scrollTarget)?.scrollIntoView({ behavior: 'smooth' });
    });
});

const API_BASE = window.CAMPUS_TRADE_API || 'http://localhost:8080/api';
const STATIC_BASE = API_BASE.replace(/\/api\/?$/, '');
const TOKEN_KEY = 'campus_trade_token';
const USER_KEY = 'campus_trade_user';
const thumbClasses = ['t1', 't2', 't3', 't4', 't5', 't6'];
const categoryLookup = {
    all: null,
    digital: 1,
    books: 2,
    life: 3,
    sports: 4
};

let marketFetchTimer = null;
let activeDetailItem = null;

const getToken = () => localStorage.getItem(TOKEN_KEY);
const getCurrentUser = () => {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch (error) {
        return null;
    }
};

const setCurrentUser = (token, user) => {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    updateAuthButton();
    refreshBusinessCenter();
    refreshAdminDashboard();
};

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[char]));

const showToast = message => {
    const toast = document.querySelector('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2600);
};

const moneyText = value => `￥${Number(value || 0).toFixed(2).replace(/\.00$/, '')}`;

const assetUrl = url => {
    const value = String(url || '').trim();
    if (!value) return '';
    if (/^(https?:)?\/\//i.test(value) || /^(data|blob):/i.test(value)) return value;
    return `${STATIC_BASE}${value.startsWith('/') ? value : `/${value}`}`;
};

const firstImage = images => String(images || '')
    .split(',')
    .map(url => url.trim())
    .find(Boolean) || '';

const statusText = status => ({
    ON_SALE: '在售',
    TRADING: '交易中',
    SOLD: '已售出',
    OFF_SHELF: '已下架',
    TAKEN_DOWN: '违规下架',
    VIOLATION: '违规下架',
    PENDING: '待确认',
    COMPLETED: '已完成',
    CANCELLED: '已取消'
}[status] || status || '未知');

const formatNumber = value => Number(value || 0).toLocaleString('zh-CN');

const formatDate = date => {
    const pad = value => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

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
    const payload = await response.json().catch(() => ({}));

    if (!response.ok || payload.code !== 0) {
        throw new Error(payload.message || '请求失败，请确认后端服务已启动');
    }
    return payload.data;
}

function categoryKeyFromName(name = '') {
    if (name.includes('数码')) return 'digital';
    if (name.includes('书') || name.includes('学习') || name.includes('教材')) return 'books';
    if (name.includes('运动') || name.includes('器材')) return 'sports';
    if (name.includes('生活') || name.includes('宿舍')) return 'life';
    return 'life';
}

function updateAuthButton() {
    const button = document.querySelector('#authOpenBtn');
    const user = getCurrentUser();
    if (!button) return;
    button.textContent = user ? `${user.nickname || user.username} · 退出` : '登录 / 注册';
}

function renderMarketItems(items) {
    const gallery = document.querySelector('.circular-gallery');
    if (!gallery || !items?.length) return;

    gallery.innerHTML = items.map((item, index) => {
        const categoryKey = categoryKeyFromName(item.categoryName);
        const thumbClass = thumbClasses[index % thumbClasses.length];
        const imageUrl = assetUrl(firstImage(item.images));

        return `
            <article class="item-card" data-category="${categoryKey}" data-item-id="${item.id}">
                <div class="thumb ${thumbClass}">${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(item.title)}" loading="lazy">` : ''}</div>
                <h3>${escapeHtml(item.title)}</h3>
                <p>${escapeHtml(item.categoryName || '校园闲置')}</p>
                <b>${escapeHtml(moneyText(item.price))}</b>
            </article>
        `;
    }).join('');

    renderFeaturedItems(items);

    initScrollReveal();
    document.dispatchEvent(new CustomEvent('market:items-updated'));
    document.dispatchEvent(new CustomEvent('market:filtered'));
}

function renderFeaturedItems(items) {
    const cards = Array.from(document.querySelectorAll('.swap-card'));
    if (!cards.length) return;

    const featured = [
        ...items.filter(item => firstImage(item.images)),
        ...items.filter(item => !firstImage(item.images))
    ].slice(0, cards.length);
    const labels = ['最新发布', '同校交易', '快速流转'];

    cards.forEach((card, index) => {
        const item = featured[index];
        if (!item) return;
        const visual = card.querySelector('.swap-visual');
        const imageUrl = assetUrl(firstImage(item.images));
        card.dataset.itemId = item.id;
        card.querySelector('.swap-card-bar span:last-child').textContent = labels[index];
        card.querySelector('.swap-tag').textContent = `${item.categoryName || '校园闲置'} · ${item.sellerName || '同校同学'}`;
        card.querySelector('h3').textContent = item.title || '校园闲置';
        card.querySelector('strong').textContent = moneyText(item.price);
        if (visual) {
            visual.innerHTML = imageUrl
                ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(item.title)}">`
                : '';
        }
    });
}

async function loadMarketItems({ category = 'all', keyword = '' } = {}) {
    const params = new URLSearchParams({
        pageNum: '1',
        pageSize: '12'
    });
    if (keyword) params.set('keyword', keyword);
    if (categoryLookup[category]) params.set('categoryId', categoryLookup[category]);

    const page = await apiRequest(`/items?${params.toString()}`);
    const records = page?.records || [];
    if (records.length) {
        renderMarketItems(records);
    }
}

function scheduleMarketLoad(filters) {
    window.clearTimeout(marketFetchTimer);
    marketFetchTimer = window.setTimeout(() => {
        loadMarketItems(filters).catch(() => {
            // 后端未启动时保留静态演示卡片，页面仍然可看。
        });
    }, 260);
}

function requireLogin() {
    if (getToken()) return true;
    window.openAuthModal?.();
    showToast('请先登录校园账号');
    return false;
}

async function refreshBusinessCenter() {
    const myItemsList = document.querySelector('#myItemsList');
    const myMessagesList = document.querySelector('#myMessagesList');
    const myTradesList = document.querySelector('#myTradesList');
    const unreadBadge = document.querySelector('#unreadBadge');

    if (!getToken()) {
        if (myItemsList) myItemsList.innerHTML = '<p class="empty-text">登录后查看你发布的闲置商品。</p>';
        if (myMessagesList) myMessagesList.innerHTML = '<p class="empty-text">登录后查看留言记录。</p>';
        if (myTradesList) myTradesList.innerHTML = '<p class="empty-text">登录后查看交易记录。</p>';
        if (unreadBadge) unreadBadge.textContent = '0 未读';
        return;
    }

    try {
        const [items, messages, trades, unreadCount] = await Promise.all([
            apiRequest('/items/mine'),
            apiRequest('/messages'),
            apiRequest('/trades'),
            apiRequest('/messages/unread-count')
        ]);

        if (myItemsList) {
            myItemsList.innerHTML = items.length ? items.map(item => `
                <div class="business-row">
                    <strong>${escapeHtml(item.title)}</strong>
                    <span>${escapeHtml(item.categoryName || '校园闲置')} · ${statusText(item.status)} · ${moneyText(item.price)}</span>
                    <p>${escapeHtml(item.description || '暂无描述')}</p>
                    <div class="business-row-actions">
                        ${item.status === 'ON_SALE' ? `<button class="glass-btn" type="button" data-off-shelf="${item.id}">下架</button>` : ''}
                    </div>
                </div>
            `).join('') : '<p class="empty-text">你还没有发布闲置，去上面发布第一件吧。</p>';
        }

        if (myMessagesList) {
            myMessagesList.innerHTML = messages.length ? messages.slice(0, 8).map(message => `
                <div class="business-row">
                    <strong>${escapeHtml(message.itemTitle || '商品留言')}</strong>
                    <span>${escapeHtml(message.senderName || '同学')} · ${message.readStatus === 0 ? '未读' : '已读'}</span>
                    <p>${escapeHtml(message.content)}</p>
                    <div class="business-row-actions">
                        ${message.readStatus === 0 ? `<button class="glass-btn" type="button" data-read-message="${message.id}">标记已读</button>` : ''}
                    </div>
                </div>
            `).join('') : '<p class="empty-text">暂无留言，等同学来咨询你的闲置吧。</p>';
        }

        if (myTradesList) {
            myTradesList.innerHTML = trades.length ? trades.slice(0, 8).map(trade => `
                <div class="business-row">
                    <strong>${escapeHtml(trade.itemTitle || '交易记录')}</strong>
                    <span>${statusText(trade.status)} · ${moneyText(trade.price)}</span>
                    <p>买家：${escapeHtml(trade.buyerName || '-')} · 卖家：${escapeHtml(trade.sellerName || '-')}</p>
                    <div class="business-row-actions">
                        ${trade.status === 'PENDING' ? `<button class="primary-btn" type="button" data-confirm-trade="${trade.id}">确认完成</button><button class="glass-btn" type="button" data-cancel-trade="${trade.id}">取消</button>` : ''}
                    </div>
                </div>
            `).join('') : '<p class="empty-text">暂无交易记录，浏览商品后可以发起交易。</p>';
        }

        if (unreadBadge) unreadBadge.textContent = `${unreadCount || 0} 未读`;
    } catch (error) {
        showToast(error.message);
    }
}

function initBusinessCenter() {
    document.querySelectorAll('[data-refresh-business]').forEach(button => {
        button.addEventListener('click', refreshBusinessCenter);
    });

    document.addEventListener('click', async event => {
        const readId = event.target.closest('[data-read-message]')?.dataset.readMessage;
        const offShelfId = event.target.closest('[data-off-shelf]')?.dataset.offShelf;
        const confirmId = event.target.closest('[data-confirm-trade]')?.dataset.confirmTrade;
        const cancelId = event.target.closest('[data-cancel-trade]')?.dataset.cancelTrade;

        try {
            if (readId) {
                await apiRequest(`/messages/${readId}/read`, { method: 'PUT' });
                showToast('已标记为已读');
                refreshBusinessCenter();
            }
            if (offShelfId) {
                await apiRequest(`/items/${offShelfId}/off-shelf`, { method: 'PUT' });
                showToast('商品已下架');
                refreshBusinessCenter();
                loadMarketItems().catch(() => {});
            }
            if (confirmId) {
                await apiRequest(`/trades/${confirmId}/confirm`, { method: 'PUT' });
                showToast('交易已确认完成');
                refreshBusinessCenter();
                loadMarketItems().catch(() => {});
            }
            if (cancelId) {
                await apiRequest(`/trades/${cancelId}/cancel`, { method: 'PUT' });
                showToast('交易已取消');
                refreshBusinessCenter();
                loadMarketItems().catch(() => {});
            }
        } catch (error) {
            showToast(error.message);
        }
    });

    refreshBusinessCenter();
}

function initItemDetailModal() {
    const modal = document.querySelector('#itemDetailModal');
    const closeBtn = document.querySelector('#detailCloseBtn');
    const thumb = document.querySelector('#detailThumb');
    const category = document.querySelector('#detailCategory');
    const title = document.querySelector('#detailTitle');
    const desc = document.querySelector('#detailDesc');
    const price = document.querySelector('#detailPrice');
    const messageContent = document.querySelector('#messageContent');
    const sendMessageBtn = document.querySelector('#sendMessageBtn');
    const createTradeBtn = document.querySelector('#createTradeBtn');

    const close = () => {
        modal?.classList.remove('open');
        modal?.setAttribute('aria-hidden', 'true');
        activeDetailItem = null;
    };

    const open = item => {
        activeDetailItem = item;
        if (thumb) {
            const categoryKey = categoryKeyFromName(item.categoryName);
            const detailThumbClass = { digital: 't1', books: 't2', sports: 't3', life: 't4' }[categoryKey] || 't1';
            const imageUrl = assetUrl(firstImage(item.images));
            thumb.className = `detail-thumb thumb ${detailThumbClass}`;
            thumb.style.backgroundImage = imageUrl
                ? `linear-gradient(135deg, rgba(6,7,17,.08), rgba(6,7,17,.18)), url('${imageUrl}')`
                : '';
            thumb.style.backgroundSize = imageUrl ? 'cover' : '';
            thumb.style.backgroundPosition = imageUrl ? 'center' : '';
        }
        if (category) category.textContent = item.categoryName || '校园闲置';
        if (title) title.textContent = item.title || '商品详情';
        if (desc) desc.textContent = item.description || '暂无描述';
        if (price) price.textContent = moneyText(item.price);
        if (messageContent) messageContent.value = '';
        modal?.classList.add('open');
        modal?.setAttribute('aria-hidden', 'false');
    };

    document.addEventListener('click', async event => {
        const card = event.target.closest('.item-card[data-item-id], .swap-card[data-item-id]');
        if (!card) return;
        try {
            const item = await apiRequest(`/items/${card.dataset.itemId}`);
            open(item);
        } catch (error) {
            showToast(error.message);
        }
    });

    closeBtn?.addEventListener('click', close);
    modal?.addEventListener('click', event => {
        if (event.target === modal) close();
    });

    sendMessageBtn?.addEventListener('click', async () => {
        if (!activeDetailItem || !requireLogin()) return;
        const content = (messageContent?.value || '').trim();
        if (!content) {
            showToast('请先输入留言内容');
            return;
        }
        try {
            await apiRequest('/messages', {
                method: 'POST',
                body: JSON.stringify({ itemId: activeDetailItem.id, content })
            });
            showToast('留言已发送给卖家');
            if (messageContent) messageContent.value = '';
            refreshBusinessCenter();
        } catch (error) {
            showToast(error.message);
        }
    });

    createTradeBtn?.addEventListener('click', async () => {
        if (!activeDetailItem || !requireLogin()) return;
        try {
            await apiRequest('/trades', {
                method: 'POST',
                body: JSON.stringify({ itemId: activeDetailItem.id })
            });
            showToast('交易已发起，等待卖家确认');
            close();
            refreshBusinessCenter();
            loadMarketItems().catch(() => {});
        } catch (error) {
            showToast(error.message);
        }
    });
}

function isAdminUser() {
    return getCurrentUser()?.role === 'ADMIN';
}

function adminDateRange() {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 29);
    return {
        start: formatDate(start),
        end: formatDate(end)
    };
}

async function refreshAdminDashboard() {
    const userCount = document.querySelector('#adminUserCount');
    const itemCount = document.querySelector('#adminItemCount');
    const completedTradeCount = document.querySelector('#adminCompletedTradeCount');
    const hotCategory = document.querySelector('#adminHotCategory');
    const hotCategoryList = document.querySelector('#hotCategoryList');
    const tradeReportList = document.querySelector('#tradeReportList');

    if (!isAdminUser()) {
        if (userCount) userCount.textContent = '--';
        if (itemCount) itemCount.textContent = '--';
        if (completedTradeCount) completedTradeCount.textContent = '--';
        if (hotCategory) hotCategory.textContent = '--';
        if (hotCategoryList) hotCategoryList.innerHTML = '<p class="empty-text">请使用 admin / 123456 登录后查看热门分类。</p>';
        if (tradeReportList) tradeReportList.innerHTML = '<p class="empty-text">请使用管理员账号登录后查看交易报表。</p>';
        return;
    }

    const { start, end } = adminDateRange();

    try {
        const [stats, hotCategories, report] = await Promise.all([
            apiRequest('/admin/stats'),
            apiRequest('/admin/hot-categories'),
            apiRequest(`/admin/trade-report?start=${start}&end=${end}`)
        ]);

        if (userCount) userCount.textContent = formatNumber(stats.userCount);
        if (itemCount) itemCount.textContent = formatNumber(stats.itemCount);
        if (completedTradeCount) completedTradeCount.textContent = formatNumber(stats.completedTradeCount);
        if (hotCategory) hotCategory.textContent = hotCategories[0]?.categoryName || '--';

        if (hotCategoryList) {
            hotCategoryList.innerHTML = hotCategories.length ? hotCategories.slice(0, 6).map((item, index) => `
                <div class="rank-row">
                    <em>${index + 1}</em>
                    <strong>${escapeHtml(item.categoryName || '未分类')}</strong>
                    <span>${formatNumber(item.itemCount)} 件</span>
                </div>
            `).join('') : '<p class="empty-text">暂无分类数据。</p>';
        }

        if (tradeReportList) {
            tradeReportList.innerHTML = report.length ? report.slice(0, 10).map(row => `
                <div class="report-row">
                    <span>${escapeHtml(row.tradeDate || '-')}</span>
                    <strong>${formatNumber(row.tradeCount)} 笔交易</strong>
                </div>
            `).join('') : '<p class="empty-text">近 30 天暂无交易数据。</p>';
        }
    } catch (error) {
        showToast(error.message);
    }
}

function initAdminDashboard() {
    document.querySelector('#adminRefreshBtn')?.addEventListener('click', refreshAdminDashboard);
    document.querySelector('#exportReportBtn')?.addEventListener('click', async () => {
        if (!requireLogin()) return;
        if (!isAdminUser()) {
            showToast('只有管理员可以导出报表');
            return;
        }

        const { start, end } = adminDateRange();
        try {
            const response = await fetch(`${API_BASE}/admin/trade-report/export?start=${start}&end=${end}`, {
                headers: { Authorization: `Bearer ${getToken()}` }
            });
            if (!response.ok) throw new Error('导出失败，请稍后重试');

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `trade-report-${start}-${end}.xlsx`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            showToast('交易报表已开始下载');
        } catch (error) {
            showToast(error.message);
        }
    });

    refreshAdminDashboard();
}

function initAuth() {
    const openBtn = document.querySelector('#authOpenBtn');
    const modal = document.querySelector('#authModal');
    const closeBtn = document.querySelector('#authCloseBtn');
    const form = document.querySelector('#authForm');
    const modeBtn = document.querySelector('#authModeBtn');
    const title = document.querySelector('#authTitle');
    const hint = document.querySelector('#authHint');
    const submitBtn = form?.querySelector('button[type="submit"]');
    let mode = 'login';

    const open = () => {
        modal?.classList.add('open');
        modal?.setAttribute('aria-hidden', 'false');
    };
    const close = () => {
        modal?.classList.remove('open');
        modal?.setAttribute('aria-hidden', 'true');
    };
    window.openAuthModal = open;

    const setMode = nextMode => {
        mode = nextMode;
        modal?.classList.toggle('register-mode', mode === 'register');
        if (title) title.textContent = mode === 'register' ? '创建校园账号' : '登录校园账号';
        if (submitBtn) submitBtn.textContent = mode === 'register' ? '注册' : '登录';
        if (modeBtn) modeBtn.textContent = mode === 'register' ? '切换登录' : '切换注册';
        if (hint) hint.textContent = mode === 'register'
            ? '用户名 4-20 位，只能包含字母、数字和下划线。'
            : '演示管理员：admin / 123456。也可以注册学生账号。';
    };

    openBtn?.addEventListener('click', () => {
        if (getToken()) {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
            updateAuthButton();
            refreshBusinessCenter();
            refreshAdminDashboard();
            showToast('已退出登录');
            return;
        }
        open();
    });
    closeBtn?.addEventListener('click', close);
    modal?.addEventListener('click', event => {
        if (event.target === modal) close();
    });
    modeBtn?.addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));

    form?.addEventListener('submit', async event => {
        event.preventDefault();
        const formData = new FormData(form);
        const payload = {
            username: String(formData.get('username') || '').trim(),
            password: String(formData.get('password') || '').trim()
        };
        if (mode === 'register') {
            payload.nickname = String(formData.get('nickname') || '').trim() || payload.username;
        }

        try {
            if (mode === 'register') {
                await apiRequest('/auth/register', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });
                showToast('注册成功，正在为你登录');
            }

            const login = await apiRequest('/auth/login', {
                method: 'POST',
                body: JSON.stringify(payload)
            });
            setCurrentUser(login.token, login.user);
            close();
            form.reset();
            showToast(`欢迎回来，${login.user?.nickname || login.user?.username}`);
            window.setTimeout(() => {
                window.location.href = login.user?.role === 'ADMIN'
                    ? './pages/admin/index.html'
                    : './pages/student/index.html';
            }, 350);
        } catch (error) {
            showToast(error.message);
        }
    });

    setMode('login');
    updateAuthButton();
}

function initPublishForm() {
    const form = document.querySelector('#publishForm');
    const hint = document.querySelector('#publishHint');
    if (!form) return;

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!getToken()) {
            window.openAuthModal?.();
            showToast('请先登录，再发布闲置');
            return;
        }

        const formData = new FormData(form);
        const payload = {
            title: String(formData.get('title') || '').trim(),
            price: Number(formData.get('price')),
            categoryId: Number(formData.get('categoryId')),
            description: String(formData.get('description') || '').trim()
        };

        if (!payload.title || !payload.price || !payload.categoryId) {
            showToast('请填写标题、价格和分类');
            return;
        }

        try {
            await apiRequest('/items', {
                method: 'POST',
                body: JSON.stringify(payload)
            });
            form.reset();
            if (hint) hint.textContent = '发布成功！商品已经加入浏览区。';
            showToast('发布成功');
            refreshBusinessCenter();
            loadMarketItems().catch(() => {});
        } catch (error) {
            showToast(error.message);
        }
    });
}

initAuth();
initPublishForm();
initBusinessCenter();
initItemDetailModal();
initAdminDashboard();

function initSoftAurora() {
    const canvas = document.querySelector('.soft-aurora-canvas');
    if (!canvas) return;

    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true });
    if (!gl) return;

    const vertexShaderSource = `
        attribute vec2 aPosition;
        varying vec2 vUv;
        void main() {
            vUv = aPosition * 0.5 + 0.5;
            gl_Position = vec4(aPosition, 0.0, 1.0);
        }
    `;

    const fragmentShaderSource = `
        precision highp float;

        uniform float uTime;
        uniform vec2 uResolution;
        uniform vec2 uMouse;

        #define TAU 6.28318530718

        vec2 hash22(vec2 p) {
            p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
            return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
        }

        float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
                mix(dot(hash22(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0)),
                    dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
                mix(dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
                    dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
                u.y
            ) * 0.5 + 0.5;
        }

        vec3 cosineGradient(float t) {
            vec3 a = vec3(0.72, 0.44, 0.72);
            vec3 b = vec3(0.54, 0.42, 0.50);
            vec3 c = vec3(0.95, 0.72, 0.90);
            vec3 d = vec3(0.02, 0.16, 0.42);
            return a + b * cos(TAU * (c * t + d));
        }

        float auroraLayer(vec2 uv, float t, float layerOffset, float width) {
            float mouseX = uMouse.x - 0.5;
            float mouseY = uMouse.y - 0.5;
            float horizontalPull = mouseX * 0.75;
            float n1 = noise(vec2(uv.x * 2.4 + t * 0.13 + layerOffset + horizontalPull, t * 0.05 + mouseY * 0.35));
            float n2 = noise(vec2(uv.x * 7.8 - t * 0.18 + mouseX * 1.2, layerOffset + 3.2));
            float wave = sin(uv.x * 7.4 + t * 0.68 + layerOffset + mouseX * 1.8) * 0.021;
            wave += sin(uv.x * 15.5 - t * 0.38 + layerOffset - mouseX * 1.1) * 0.009;
            wave += (n1 - 0.5) * 0.062 + (n2 - 0.5) * 0.019;

            float mouseLift = mouseY * 0.052;
            float center = 0.508 + mouseLift + wave + layerOffset * 0.018;
            float distanceToBand = abs(uv.y - center);
            float core = exp(-pow(distanceToBand / width, 2.25));
            float soft = exp(-pow(distanceToBand / (width * 2.2), 2.0)) * 0.32;
            float haze = exp(-pow(distanceToBand / (width * 5.6), 2.0)) * 0.08;
            return core * 1.18 + soft + haze;
        }

        void main() {
            vec2 uv = gl_FragCoord.xy / uResolution.xy;
            uv.x *= uResolution.x / uResolution.y;
            float aspectCenter = uResolution.x / uResolution.y * 0.5;
            float xNorm = gl_FragCoord.x / uResolution.x;

            float t = uTime * 0.62;
            float mouseX = uMouse.x - 0.5;
            float band = 0.0;
            band += auroraLayer(vec2(xNorm, uv.y), t, 0.0, 0.0105) * 1.15;
            band += auroraLayer(vec2(xNorm, uv.y), t, 1.6, 0.016) * 0.43;
            band += auroraLayer(vec2(xNorm, uv.y), t, -1.2, 0.0075) * 0.32;

            float centerGlow = exp(-pow((xNorm - (0.48 + mouseX * 0.08)) / 0.16, 2.0));
            float leftPink = exp(-pow((xNorm - (0.12 + mouseX * 0.05)) / 0.16, 2.0));
            float rightPink = exp(-pow((xNorm - (0.86 + mouseX * 0.05)) / 0.16, 2.0));
            float colorFlow = xNorm + noise(vec2(xNorm * 3.0 + mouseX * 1.6, t * 0.28)) * 0.16 + t * 0.045 + mouseX * 0.14;

            vec3 color = cosineGradient(colorFlow);
            color = mix(color, vec3(0.98, 0.99, 1.0), centerGlow * 0.78);
            color = mix(color, vec3(1.0, 0.05, 0.62), (leftPink + rightPink) * 0.42);

            float fadeX = smoothstep(0.0, 0.08, xNorm) * smoothstep(1.0, 0.92, xNorm);
            float fadeY = smoothstep(0.23, 0.48, uv.y) * smoothstep(0.78, 0.52, uv.y);
            float alpha = clamp(pow(band, 1.18) * fadeX * fadeY * 0.76, 0.0, 0.9);

            vec3 finalColor = color * (band * 1.32 + centerGlow * band * 0.38);
            gl_FragColor = vec4(finalColor, alpha);
        }
    `;

    const createShader = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.warn(gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    };

    const vertexShader = createShader(gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vertexShader || !fragmentShader) return;

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn(gl.getProgramInfoLog(program));
        return;
    }

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,
        3, -1,
        -1, 3
    ]), gl.STATIC_DRAW);

    const positionLocation = gl.getAttribLocation(program, 'aPosition');
    const timeLocation = gl.getUniformLocation(program, 'uTime');
    const resolutionLocation = gl.getUniformLocation(program, 'uResolution');
    const mouseLocation = gl.getUniformLocation(program, 'uMouse');

    const mouse = { x: 0.5, y: 0.5 };
    const targetMouse = { x: 0.5, y: 0.5 };
    let rafId = null;
    let width = 0;
    let height = 0;

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function render(now) {
        mouse.x += (targetMouse.x - mouse.x) * 0.05;
        mouse.y += (targetMouse.y - mouse.y) * 0.05;

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.enableVertexAttribArray(positionLocation);
        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1f(timeLocation, now * 0.001);
        gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
        gl.uniform2f(mouseLocation, mouse.x, mouse.y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        rafId = requestAnimationFrame(render);
    }

    const handleMouseMove = event => {
        targetMouse.x = event.clientX / Math.max(width, 1);
        targetMouse.y = 1 - event.clientY / Math.max(height, 1);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove);
    rafId = requestAnimationFrame(render);

    window.addEventListener('beforeunload', () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
        window.removeEventListener('mousemove', handleMouseMove);
    });
}

initSoftAurora();

function initScrollVelocity() {
    const scrollers = Array.from(document.querySelectorAll('.velocity-scroller'));
    if (!scrollers.length) return;

    const copyCount = 6;
    let lastScrollY = window.scrollY;
    let scrollVelocity = 0;
    let lastTime = performance.now();
    let rafId = null;

    const wrap = (min, max, value) => {
        const range = max - min;
        const mod = (((value - min) % range) + range) % range;
        return mod + min;
    };

    const rows = scrollers.map(scroller => {
        const text = scroller.dataset.text || '';
        const baseVelocity = Number(scroller.closest('.velocity-parallax')?.dataset.baseVelocity || 80);
        scroller.innerHTML = '';

        for (let i = 0; i < copyCount; i++) {
            const span = document.createElement('span');
            span.textContent = text;
            scroller.appendChild(span);
        }

        return {
            scroller,
            baseVelocity,
            x: 0,
            copyWidth: scroller.firstElementChild?.offsetWidth || 1
        };
    });

    const updateWidths = () => {
        rows.forEach(row => {
            row.copyWidth = row.scroller.firstElementChild?.offsetWidth || 1;
        });
    };

    const handleScroll = () => {
        const currentScrollY = window.scrollY;
        scrollVelocity = currentScrollY - lastScrollY;
        lastScrollY = currentScrollY;
    };

    const animate = time => {
        const delta = Math.min((time - lastTime) / 1000, 0.05);
        lastTime = time;

        const velocityFactor = Math.max(-5, Math.min(5, scrollVelocity / 18));
        scrollVelocity *= 0.9;

        rows.forEach(row => {
            let direction = row.baseVelocity < 0 ? -1 : 1;
            if (velocityFactor < 0) direction *= -1;

            let moveBy = direction * Math.abs(row.baseVelocity) * delta;
            moveBy += direction * moveBy * Math.abs(velocityFactor);

            row.x = wrap(-row.copyWidth, 0, row.x + moveBy);
            row.scroller.style.transform = `translateX(${row.x}px)`;
        });

        rafId = requestAnimationFrame(animate);
    };

    updateWidths();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', updateWidths);
    rafId = requestAnimationFrame(animate);

    window.addEventListener('beforeunload', () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('scroll', handleScroll);
        window.removeEventListener('resize', updateWidths);
    });
}

initScrollVelocity();

function initScrollReveal() {
    const selectors = [
        '.hero-copy h1',
        '.hero-copy .subtitle',
        '.section-title p',
        '.section-title h2',
        '.panel .eyebrow',
        '.panel h2',
        '.item-card h3',
        '.item-card p',
        '.item-card b'
    ];

    const targets = Array.from(document.querySelectorAll(selectors.join(',')))
        .filter(element => !element.dataset.scrollRevealReady);

    if (!targets.length) return;

    const segmentText = text => {
        const segments = [];
        let buffer = '';

        const flush = () => {
            if (buffer) {
                segments.push(buffer);
                buffer = '';
            }
        };

        Array.from(text).forEach(char => {
            if (/\s/.test(char)) {
                flush();
                segments.push(char);
                return;
            }

            if (/[\u4e00-\u9fa5]/.test(char)) {
                flush();
                segments.push(char);
                return;
            }

            buffer += char;
        });

        flush();
        return segments;
    };

    const revealItems = targets.map(target => {
        const text = target.textContent || '';
        const compact = target.matches('.section-title h2, .section-title p, .panel h2, .panel .eyebrow');
        target.textContent = '';
        target.classList.add('scroll-reveal');
        target.dataset.scrollRevealReady = 'true';

        const words = [];
        const segments = compact ? [text] : segmentText(text);
        segments.forEach(segment => {
            if (/^\s+$/.test(segment)) {
                target.appendChild(document.createTextNode(segment));
                return;
            }

            const span = document.createElement('span');
            span.className = 'word';
            span.textContent = segment;
            target.appendChild(span);
            words.push(span);
        });

        return { target, words, compact };
    });

    const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
    let ticking = false;

    const update = () => {
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;

        revealItems.forEach(({ target, words, compact }) => {
            const rect = target.getBoundingClientRect();
            let sectionProgress = clamp((viewportHeight * 0.92 - rect.top) / (viewportHeight * 0.34), 0, 1);
            if (rect.top < viewportHeight * 0.58 && rect.bottom > 0) {
                sectionProgress = Math.max(sectionProgress, compact ? 1 : 0.9);
            }

            words.forEach((word, index) => {
                const stagger = compact ? 0 : Math.min(index * 0.026, 0.24);
                const progress = clamp((sectionProgress - stagger) / (compact ? 0.38 : 0.56), 0, 1);
                const eased = progress < 0.5
                    ? 4 * progress * progress * progress
                    : 1 - Math.pow(-2 * progress + 2, 3) / 2;

                word.style.setProperty('--reveal-opacity', String(0.06 + eased * 0.94));
                word.style.setProperty('--reveal-blur', `${(1 - eased) * 8}px`);
                word.style.setProperty('--reveal-rotate', `${(1 - eased) * 6}deg`);
                word.style.setProperty('--reveal-y', `${(1 - eased) * 22}px`);
            });
        });

        ticking = false;
    };

    const requestUpdate = () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
}

initScrollReveal();

function initMarketCardNav() {
    const nav = document.querySelector('.card-nav');
    if (!nav) return;

    const toggle = nav.querySelector('.hamburger-menu');
    const cta = nav.querySelector('.card-nav-cta');
    const content = nav.querySelector('.card-nav-content');
    const searchInput = nav.querySelector('.market-search-input');
    const categoryButtons = Array.from(nav.querySelectorAll('[data-category]'));
    let activeCategory = 'all';

    const categoryNames = {
        all: '全部分类',
        books: '学习资料',
        digital: '数码设备',
        life: '校园生活'
    };

    const setOpen = open => {
        nav.classList.toggle('open', open);
        toggle?.setAttribute('aria-expanded', String(open));
        toggle?.setAttribute('aria-label', open ? '关闭分类菜单' : '打开分类菜单');
        content?.setAttribute('aria-hidden', String(!open));
    };

    const filterItems = category => {
        activeCategory = category;
        const keyword = (searchInput?.value || '').trim().toLowerCase();
        const itemCards = Array.from(document.querySelectorAll('.item-card[data-category]'));

        itemCards.forEach(card => {
            const matchesCategory = activeCategory === 'all' || card.dataset.category === activeCategory;
            const text = card.textContent.toLowerCase();
            const matchesKeyword = !keyword || text.includes(keyword);
            const visible = matchesCategory && matchesKeyword;
            card.classList.toggle('is-hidden', !visible);
            if (visible) {
                card.classList.remove('reveal');
                void card.offsetWidth;
                card.classList.add('reveal');
            }
        });

        if (cta) cta.textContent = categoryNames[activeCategory] || '全部分类';
        document.dispatchEvent(new CustomEvent('market:filtered', {
            detail: { category: activeCategory, keyword }
        }));
        scheduleMarketLoad({ category: activeCategory, keyword });
    };

    toggle?.addEventListener('click', () => {
        setOpen(!nav.classList.contains('open'));
    });

    toggle?.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        setOpen(!nav.classList.contains('open'));
    });

    categoryButtons.forEach(button => {
        button.addEventListener('click', () => {
            filterItems(button.dataset.category || 'all');
            setOpen(false);
        });
    });

    searchInput?.addEventListener('input', () => {
        filterItems(activeCategory);
    });

    document.addEventListener('click', event => {
        if (!nav.contains(event.target)) setOpen(false);
    });

    scheduleMarketLoad({ category: activeCategory, keyword: '' });
}

initMarketCardNav();

function initCircularGallery() {
    const gallery = document.querySelector('.circular-gallery');
    if (!gallery) return;

    const readCards = () => Array.from(gallery.querySelectorAll('.item-card'));

    const scroll = {
        current: 0,
        target: 0,
        last: 0,
        ease: 0.075
    };

    let isDragging = false;
    let startX = 0;
    let startTarget = 0;
    let rafId = null;

    const wrap = (min, max, value) => {
        const range = max - min;
        if (range <= 0) return min;
        const mod = (((value - min) % range) + range) % range;
        return mod + min;
    };

    const visibleCards = () => readCards().filter(card => !card.classList.contains('is-hidden'));

    const positionCards = () => {
        const cards = readCards();
        const activeCards = visibleCards();
        const total = activeCards.length;
        const galleryWidth = gallery.clientWidth || 1;
        const spacing = 1;
        const radiusX = galleryWidth * 0.72;
        const radiusY = Math.min(250, Math.max(180, galleryWidth * 0.17));
        const angleStep = Math.PI / 8.6;
        const centerOffset = (total - 1) / 2;

        cards.forEach(card => {
            if (card.classList.contains('is-hidden')) {
                card.style.opacity = '0';
                card.style.pointerEvents = 'none';
                return;
            }
            card.style.pointerEvents = 'auto';
        });

        if (!total) return;

        activeCards.forEach((card, index) => {
            const loopedIndex = wrap(-total / 2, total / 2, index - centerOffset - scroll.current / 300);
            const angle = loopedIndex * angleStep;
            const x = Math.sin(angle) * radiusX;
            const arcY = (1 - Math.cos(angle)) * radiusY - 48;
            const depth = Math.min(Math.abs(loopedIndex) / Math.max(total / 2, 1), 1);
            const rotate = Math.max(-42, Math.min(42, loopedIndex * 12.5));
            const rotateY = Math.max(-16, Math.min(16, loopedIndex * -5));
            const scale = Math.max(0.82, 1 - depth * 0.06);
            const opacity = Math.max(0.7, 1 - depth * 0.14);

            card.style.transform = [
                'translate(-50%, -50%)',
                `translate3d(${x}px, ${arcY}px, ${-depth * 90}px)`,
                `rotateY(${rotateY}deg)`,
                `rotateZ(${rotate}deg)`,
                `scale(${scale})`
            ].join(' ');
            card.style.opacity = opacity.toFixed(3);
            card.style.filter = 'none';
            card.style.zIndex = String(Math.round(1000 - depth * 100));
        });
    };

    const animate = () => {
        scroll.current += (scroll.target - scroll.current) * scroll.ease;
        if (Math.abs(scroll.current - scroll.target) < 0.01) {
            scroll.current = scroll.target;
        }

        positionCards();
        scroll.last = scroll.current;
        rafId = requestAnimationFrame(animate);
    };

    const moveTarget = value => {
        scroll.target += value;
    };

    gallery.addEventListener('wheel', event => {
        event.preventDefault();
        moveTarget((event.deltaY + event.deltaX) * 0.95);
    }, { passive: false });

    gallery.addEventListener('pointerdown', event => {
        isDragging = true;
        startX = event.clientX;
        startTarget = scroll.target;
        gallery.classList.add('is-dragging');
        gallery.setPointerCapture?.(event.pointerId);
    });

    gallery.addEventListener('pointermove', event => {
        if (!isDragging) return;
        scroll.target = startTarget - (event.clientX - startX) * 1.25;
    });

    const stopDragging = event => {
        if (!isDragging) return;
        isDragging = false;
        gallery.classList.remove('is-dragging');
        gallery.releasePointerCapture?.(event.pointerId);
    };

    gallery.addEventListener('pointerup', stopDragging);
    gallery.addEventListener('pointercancel', stopDragging);
    gallery.addEventListener('pointerleave', stopDragging);

    gallery.addEventListener('keydown', event => {
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            moveTarget(300);
        }
        if (event.key === 'ArrowLeft') {
            event.preventDefault();
            moveTarget(-300);
        }
    });

    document.addEventListener('market:filtered', () => {
        scroll.current = 0;
        scroll.target = 0;
        requestAnimationFrame(positionCards);
    });
    document.addEventListener('market:items-updated', () => {
        scroll.current = 0;
        scroll.target = 0;
        requestAnimationFrame(positionCards);
    });

    window.addEventListener('resize', positionCards);
    positionCards();
    rafId = requestAnimationFrame(animate);

    window.addEventListener('beforeunload', () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', positionCards);
    });
}

initCircularGallery();

const cards = document.querySelectorAll('.item-card, .metric, .panel');
const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('reveal');
            observer.unobserve(entry.target);
        }
    });
}, { threshold: 0.12 });

cards.forEach(card => observer.observe(card));

const swapContainer = document.querySelector('.card-swap-container');

function initCardSwap() {
    if (!swapContainer || !window.gsap) return;

    const cardDistance = 60;
    const verticalDistance = 70;
    const delay = 5000;
    const skewAmount = 6;
    const config = {
        ease: 'elastic.out(0.6,0.9)',
        durDrop: 2,
        durMove: 2,
        durReturn: 2,
        promoteOverlap: 0.9,
        returnDelay: 0.05
    };

    const cards = Array.from(swapContainer.querySelectorAll('.swap-card'));
    const order = cards.map((_, index) => index);
    let activeTimeline = null;
    let intervalId = null;

    const makeSlot = (i, distX, distY, total) => ({
        x: i * distX,
        y: -i * distY,
        z: -i * distX * 1.5,
        zIndex: total - i
    });

    const placeNow = (el, slot, skew) => {
        window.gsap.set(el, {
            x: slot.x,
            y: slot.y,
            z: slot.z,
            xPercent: -50,
            yPercent: -50,
            skewY: skew,
            transformOrigin: 'center center',
            zIndex: slot.zIndex,
            force3D: true
        });
    };

    cards.forEach((card, index) => {
        placeNow(card, makeSlot(index, cardDistance, verticalDistance, cards.length), skewAmount);
    });

    function swap() {
        if (order.length < 2) return;

        const [front, ...rest] = order;
        const frontCard = cards[front];
        const timeline = window.gsap.timeline();
        activeTimeline = timeline;

        timeline.to(frontCard, {
            y: '+=500',
            duration: config.durDrop,
            ease: config.ease
        });

        timeline.addLabel('promote', `-=${config.durDrop * config.promoteOverlap}`);
        rest.forEach((idx, index) => {
            const slot = makeSlot(index, cardDistance, verticalDistance, cards.length);
            timeline.set(cards[idx], { zIndex: slot.zIndex }, 'promote');
            timeline.to(cards[idx], {
                x: slot.x,
                y: slot.y,
                z: slot.z,
                duration: config.durMove,
                ease: config.ease
            }, `promote+=${index * 0.15}`);
        });

        const backSlot = makeSlot(cards.length - 1, cardDistance, verticalDistance, cards.length);
        timeline.addLabel('return', `promote+=${config.durMove * config.returnDelay}`);
        timeline.call(() => {
            window.gsap.set(frontCard, { zIndex: backSlot.zIndex });
        }, undefined, 'return');
        timeline.to(frontCard, {
            x: backSlot.x,
            y: backSlot.y,
            z: backSlot.z,
            duration: config.durReturn,
            ease: config.ease
        }, 'return');

        timeline.call(() => {
            order.splice(0, order.length, ...rest, front);
        });
    }

    swap();
    intervalId = window.setInterval(swap, delay);

    swapContainer.addEventListener('mouseenter', () => {
        activeTimeline?.pause();
        window.clearInterval(intervalId);
    });
    swapContainer.addEventListener('mouseleave', () => {
        activeTimeline?.play();
        intervalId = window.setInterval(swap, delay);
    });
    swapContainer.addEventListener('click', swap);
}

initCardSwap();
