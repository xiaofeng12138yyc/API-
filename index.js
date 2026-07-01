/* API Manager for SillyTavern
 * 管理 API 渠道与 Key，支持导入/导出（与桌面版 api_manager.exe 数据格式兼容）
 */

const EXT_ID = 'api-manager';
const DEFAULT_DATA = { apis: [], categories: ['默认'], tags: [] };

const ctx = () => SillyTavern.getContext();

/* ================= 存储 ================= */

function getStore() {
    const c = ctx();
    const root = c.extensionSettings || c.extension_settings;
    if (!root) return null;
    if (!root[EXT_ID]) root[EXT_ID] = JSON.parse(JSON.stringify(DEFAULT_DATA));
    return root[EXT_ID];
}

function saveStore() {
    try {
        const save = ctx().saveSettingsDebounced;
        if (typeof save === 'function') save();
    } catch (e) { /* ignore */ }
}

function migrateData(data) {
    if (!data) return JSON.parse(JSON.stringify(DEFAULT_DATA));
    for (const api of data.apis || []) {
        if ('key' in api && !('keys' in api)) {
            api.keys = [{ key: api.key, remark: '', category: '默认' }];
            delete api.key;
        }
        if (!api.category) api.category = '默认';
        if (!api.tags) api.tags = [];
        for (const k of api.keys || []) {
            if (!k.category) k.category = '默认';
        }
    }
    if (!data.categories) data.categories = ['默认'];
    if (!data.key_categories) data.key_categories = ['默认'];
    if (!data.tags) data.tags = [];
    return data;
}

function getData() {
    const s = getStore();
    return migrateData(s);
}

/* ================= 工具 ================= */

function maskKey(key) {
    if (!key) return '';
    if (key.length <= 8) return '*'.repeat(key.length);
    return key.slice(0, 4) + '*'.repeat(key.length - 8) + key.slice(-4);
}

function esc(s) {
    return `${s}`.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function uuid() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
}

function toast(msg, type = 'info') {
    try {
        if (typeof toastr !== 'undefined') (toastr[type] || toastr.info)(msg);
        else console.log(`[${EXT_ID}] ${msg}`);
    } catch (e) { /* ignore */ }
}

/* ================= 数据操作 ================= */

function visibleApis(data, search, mode, cat, tag) {
    const kw = search.trim().toLowerCase();
    return data.apis.map((api, i) => ({ api, i })).filter(({ api }) => {
        if (cat && cat !== '全部' && api.category !== cat) return false;
        if (tag && tag !== '全部' && !(api.tags || []).includes(tag)) return false;
        if (!kw) return true;
        if (mode === '备注') return (api.remark || '').toLowerCase().includes(kw);
        return (api.name || '').toLowerCase().includes(kw);
    });
}

function visibleKeys(api, search, mode, cat) {
    const kw = search.trim().toLowerCase();
    return (api.keys || []).map((k, i) => ({ k, i })).filter(({ k }) => {
        if (cat && cat !== '全部' && k.category !== cat) return false;
        if (!kw) return true;
        if (mode === '备注') return (k.remark || '').toLowerCase().includes(kw);
        return (k.key || '').toLowerCase().includes(kw);
    });
}

/* ================= 主面板 ================= */

let panelState = {
    data: null,
    apiIdx: -1,
    keyIdx: -1,
    showKey: false,
    models: [],
    apiSearch: '',
    apiMode: '名称',
    keySearch: '',
    keyMode: 'Key',
};

function closePanel() {
    const overlay = document.getElementById('apm-overlay');
    if (overlay) overlay.remove();
}

function renderApis(panel) {
    const data = panelState.data;
    const list = panel.querySelector('.apm-api-list');
    const cat = panel.querySelector('.apm-api-cat')?.value || '全部';
    const tag = panel.querySelector('.apm-api-tag')?.value || '全部';
    const items = visibleApis(data, panelState.apiSearch, panelState.apiMode, cat, tag);

    if (!items.length) {
        list.innerHTML = '<div style="padding:10px;color:#888;font-size:12px;">没有匹配的 API 渠道</div>';
        return;
    }

    list.innerHTML = items.map(({ api, i }) => {
        const tags = (api.tags || []).map(t => `#${esc(t)}`).join(' ');
        const active = i === panelState.apiIdx ? ' active' : '';
        return `<div class="apm-item${active}" data-idx="${i}">
            <div>${esc(api.name)}</div>
            <div class="apm-item-sub">[${esc(api.category || '默认')}] ${tags} · ${(api.keys || []).length} keys</div>
        </div>`;
    }).join('');

    list.querySelectorAll('.apm-item').forEach(el => {
        el.addEventListener('click', () => {
            panelState.apiIdx = Number(el.dataset.idx);
            panelState.keyIdx = -1;
            panelState.models = [];
            renderApis(panel);
            renderKeys(panel);
            renderDetail(panel);
        });
    });
}

function renderKeys(panel) {
    const list = panel.querySelector('.apm-key-list');
    if (panelState.apiIdx < 0) {
        list.innerHTML = '<div style="padding:10px;color:#888;font-size:12px;">请先选择 API 渠道</div>';
        return;
    }
    const api = panelState.data.apis[panelState.apiIdx];
    const cat = panel.querySelector('.apm-key-cat')?.value || '全部';
    const items = visibleKeys(api, panelState.keySearch, panelState.keyMode, cat);

    if (!items.length) {
        list.innerHTML = '<div style="padding:10px;color:#888;font-size:12px;">没有匹配的 Key</div>';
        return;
    }

    list.innerHTML = items.map(({ k, i }) => {
        const keyText = panelState.showKey ? k.key : maskKey(k.key);
        const active = i === panelState.keyIdx ? ' active' : '';
        return `<div class="apm-item${active}" data-idx="${i}">
            <div>${esc(keyText)}</div>
            <div class="apm-item-sub">[${esc(k.category || '默认')}] ${esc(k.remark || '')}</div>
        </div>`;
    }).join('');

    list.querySelectorAll('.apm-item').forEach(el => {
        el.addEventListener('click', () => {
            panelState.keyIdx = Number(el.dataset.idx);
            panelState.models = [];
            renderKeys(panel);
            renderDetail(panel);
        });
    });
}

function renderDetail(panel) {
    const box = panel.querySelector('.apm-detail-box');
    if (panelState.apiIdx < 0) {
        box.innerHTML = '<div style="color:#888;padding-top:20px;text-align:center;">请在左侧选择 API 渠道</div>';
        return;
    }
    const api = panelState.data.apis[panelState.apiIdx];
    const key = panelState.keyIdx >= 0 ? (api.keys || [])[panelState.keyIdx] : null;
    const keyText = key ? (panelState.showKey ? key.key : maskKey(key.key)) : '未选择';

    let modelsHtml = '';
    if (panelState.models.length) {
        const filtered = panelState.models.filter(m => {
            const kw = (panel.querySelector('.apm-model-search')?.value || '').toLowerCase();
            if (!kw) return true;
            return (m.id || '').toLowerCase().includes(kw) || (m.owned_by || '').toLowerCase().includes(kw);
        });
        modelsHtml = `
            <div class="apm-models">
                <div class="apm-models-title">模型列表 (${filtered.length}/${panelState.models.length})</div>
                <input type="text" class="apm-model-search" placeholder="过滤模型...">
                <div class="apm-model-list">
                    ${filtered.map(m => `<div class="apm-model-item" title="复制模型 ID">${esc(m.id)} <span style="opacity:0.6;">(${esc(m.owned_by || '')})</span></div>`).join('')}
                </div>
            </div>`;
    }

    box.innerHTML = `
        <div class="apm-detail-row">
            <div class="apm-label">API 名称</div>
            <div class="apm-value">${esc(api.name)}</div>
        </div>
        <div class="apm-detail-row">
            <div class="apm-label">分类 / 标签</div>
            <div class="apm-value">${esc(api.category || '默认')} ${(api.tags || []).map(t => `<span class="apm-tag">#${esc(t)}</span>`).join(' ')}</div>
        </div>
        <div class="apm-detail-row">
            <div class="apm-label">API URL</div>
            <div class="apm-value apm-url">${esc(api.url)}</div>
        </div>
        <div class="apm-detail-row">
            <div class="apm-label">Key</div>
            <div class="apm-value">${esc(keyText)}</div>
        </div>
        <div class="apm-detail-row">
            <div class="apm-label">Key 备注</div>
            <div class="apm-value">${esc(key ? (key.remark || '无') : '无')}</div>
        </div>
        <div class="apm-detail-row">
            <div class="apm-label">渠道备注</div>
            <div class="apm-value">${esc(api.remark || '无')}</div>
        </div>
        <div class="apm-actions" style="padding:10px 0;border:none;">
            <button class="apm-btn apm-btn-info apm-copy-url"><i class="fa-solid fa-link"></i> 复制 URL</button>
            <button class="apm-btn apm-btn-primary apm-copy-key"><i class="fa-solid fa-key"></i> 复制 Key</button>
            <button class="apm-btn apm-btn-warn apm-fetch-models"><i class="fa-solid fa-rotate"></i> 拉取模型</button>
            <button class="apm-btn apm-btn-default apm-toggle-key"><i class="fa-solid fa-eye"></i> ${panelState.showKey ? '隐藏' : '显示'} Key</button>
        </div>
        <div class="apm-status"></div>
        ${modelsHtml}
    `;

    box.querySelector('.apm-copy-url')?.addEventListener('click', () => copyUrl(panel));
    box.querySelector('.apm-copy-key')?.addEventListener('click', () => copyKey(panel));
    box.querySelector('.apm-fetch-models')?.addEventListener('click', () => fetchModels(panel));
    box.querySelector('.apm-toggle-key')?.addEventListener('click', () => {
        panelState.showKey = !panelState.showKey;
        renderKeys(panel);
        renderDetail(panel);
    });
    box.querySelector('.apm-model-search')?.addEventListener('input', () => renderDetail(panel));
    box.querySelectorAll('.apm-model-item').forEach(el => {
        el.addEventListener('click', () => {
            const id = el.textContent.split(' ')[0];
            navigator.clipboard.writeText(id).then(() => toast('模型 ID 已复制'));
        });
    });
}

/* ================= 面板构建 ================= */

function buildPanel() {
    const tmp = document.createElement('div');
    tmp.innerHTML = `
        <div id="apm-overlay" class="apm-overlay">
            <div class="apm-modal">
                <div class="apm-head">
                    <div class="apm-title"><i class="fa-solid fa-server"></i> API Manager</div>
                    <button class="apm-close"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="apm-body">
                    <div class="apm-col apm-api">
                        <div class="apm-col-title">API 渠道</div>
                        <div class="apm-toolbar">
                            <select class="apm-api-cat"></select>
                            <select class="apm-api-tag"></select>
                            <input type="text" class="apm-api-search" placeholder="搜索...">
                            <select class="apm-api-mode" style="width:65px;">
                                <option value="名称">名称</option>
                                <option value="备注">备注</option>
                            </select>
                        </div>
                        <div class="apm-list apm-api-list"></div>
                        <div class="apm-actions">
                            <button class="apm-btn apm-btn-primary apm-add-api"><i class="fa-solid fa-plus"></i> 新增</button>
                            <button class="apm-btn apm-btn-info apm-edit-api"><i class="fa-solid fa-pen"></i> 编辑</button>
                            <button class="apm-btn apm-btn-danger apm-del-api"><i class="fa-solid fa-trash"></i> 删除</button>
                            <button class="apm-btn apm-btn-warn apm-manage-cat"><i class="fa-solid fa-tags"></i> 分类标签</button>
                        </div>
                    </div>
                    <div class="apm-col apm-key">
                        <div class="apm-col-title">Keys</div>
                        <div class="apm-toolbar">
                            <select class="apm-key-cat"></select>
                            <input type="text" class="apm-key-search" placeholder="搜索...">
                            <select class="apm-key-mode" style="width:65px;">
                                <option value="Key">Key</option>
                                <option value="备注">备注</option>
                            </select>
                        </div>
                        <div class="apm-list apm-key-list"></div>
                        <div class="apm-actions">
                            <button class="apm-btn apm-btn-primary apm-add-key"><i class="fa-solid fa-plus"></i> 新增</button>
                            <button class="apm-btn apm-btn-info apm-edit-key"><i class="fa-solid fa-pen"></i> 编辑</button>
                            <button class="apm-btn apm-btn-danger apm-del-key"><i class="fa-solid fa-trash"></i> 删除</button>
                        </div>
                    </div>
                    <div class="apm-col apm-detail">
                        <div class="apm-col-title">详情 / 操作</div>
                        <div class="apm-detail-box"></div>
                    </div>
                </div>
                <div class="apm-footer">
                    <div class="apm-footer-left">
                        <button class="apm-btn apm-btn-default apm-import"><i class="fa-solid fa-file-import"></i> 导入 JSON</button>
                        <button class="apm-btn apm-btn-default apm-export"><i class="fa-solid fa-file-export"></i> 导出 JSON</button>
                    </div>
                    <div class="apm-footer-right">
                        <span style="font-size:12px;color:#888;">by xiaofeng</span>
                    </div>
                </div>
            </div>
        </div>
    `.trim();
    const overlay = tmp.firstElementChild;
    const panel = overlay.querySelector('.apm-modal');

    // 加载数据
    panelState.data = getData();

    // 关闭
    overlay.querySelector('.apm-close').addEventListener('click', closePanel);
    overlay.addEventListener('click', e => { if (e.target === overlay) closePanel(); });

    // API 工具栏
    const apiCat = overlay.querySelector('.apm-api-cat');
    apiCat.innerHTML = ['全部', ...panelState.data.categories].map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    apiCat.addEventListener('change', () => renderApis(panel));

    const apiTag = overlay.querySelector('.apm-api-tag');
    apiTag.innerHTML = ['全部', ...panelState.data.tags].map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    apiTag.addEventListener('change', () => renderApis(panel));

    overlay.querySelector('.apm-api-search').addEventListener('input', e => {
        panelState.apiSearch = e.target.value;
        renderApis(panel);
    });
    overlay.querySelector('.apm-api-mode').addEventListener('change', e => {
        panelState.apiMode = e.target.value;
        renderApis(panel);
    });

    // Key 工具栏
    const keyCat = overlay.querySelector('.apm-key-cat');
    keyCat.innerHTML = '<option value="全部">全部</option>';
    keyCat.addEventListener('change', () => renderKeys(panel));

    overlay.querySelector('.apm-key-search').addEventListener('input', e => {
        panelState.keySearch = e.target.value;
        renderKeys(panel);
    });
    overlay.querySelector('.apm-key-mode').addEventListener('change', e => {
        panelState.keyMode = e.target.value;
        renderKeys(panel);
    });

    // API 按钮
    overlay.querySelector('.apm-add-api').addEventListener('click', () => openApiDialog(panel));
    overlay.querySelector('.apm-edit-api').addEventListener('click', () => {
        if (panelState.apiIdx < 0) { toast('请先选择 API 渠道', 'warning'); return; }
        openApiDialog(panel, panelState.apiIdx);
    });
    overlay.querySelector('.apm-del-api').addEventListener('click', () => deleteApi(panel));
    overlay.querySelector('.apm-manage-cat').addEventListener('click', () => openCategoryTagDialog(panel));

    // Key 按钮
    overlay.querySelector('.apm-add-key').addEventListener('click', () => openKeyDialog(panel));
    overlay.querySelector('.apm-edit-key').addEventListener('click', () => {
        if (panelState.keyIdx < 0) { toast('请先选择 Key', 'warning'); return; }
        openKeyDialog(panel, panelState.keyIdx);
    });
    overlay.querySelector('.apm-del-key').addEventListener('click', () => deleteKey(panel));

    // 导入导出
    overlay.querySelector('.apm-import').addEventListener('click', () => importData(panel));
    overlay.querySelector('.apm-export').addEventListener('click', () => exportData());

    renderApis(panel);
    renderKeys(panel);
    renderDetail(panel);

    return overlay;
}

function openPanel() {
    if (document.getElementById('apm-overlay')) return;
    panelState = {
        data: null,
        apiIdx: -1,
        keyIdx: -1,
        showKey: false,
        models: [],
        apiSearch: '',
        apiMode: '名称',
        keySearch: '',
        keyMode: 'Key',
    };
    document.body.appendChild(buildPanel());
}

/* ================= 操作 ================= */

function copyUrl(panel) {
    const api = panelState.data.apis[panelState.apiIdx];
    if (!api?.url) return;
    navigator.clipboard.writeText(api.url).then(() => toast('API URL 已复制'));
}

function copyKey(panel) {
    const api = panelState.data.apis[panelState.apiIdx];
    const key = (api.keys || [])[panelState.keyIdx];
    if (!key?.key) { toast('请先选择 Key', 'warning'); return; }
    navigator.clipboard.writeText(key.key).then(() => toast('Key 已复制'));
}

async function fetchModels(panel) {
    const api = panelState.data.apis[panelState.apiIdx];
    const key = (api.keys || [])[panelState.keyIdx];
    if (!api?.url) { toast('API URL 为空', 'warning'); return; }
    if (!key?.key) { toast('请先选择 Key', 'warning'); return; }

    setStatus(panel, '拉取中...', '#888');
    try {
        let base = api.url.replace(/\/$/, '');
        let url = /\/v\d+$/.test(base) ? `${base}/models` : `${base}/v1/models`;
        const headers = { Authorization: `Bearer ${key.key}` };
        let resp = await fetch(url, { headers });
        if (resp.status === 404) {
            const alt = /\/models$/.test(url) ? `${base}/v1/models` : `${base}/models`;
            resp = await fetch(alt, { headers });
        }
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        const models = (data.data || []).map(m => ({ id: m.id || '', owned_by: m.owned_by || '' }));
        panelState.models = models;
        renderDetail(panel);
        setStatus(panel, `共 ${models.length} 个模型`, '#6dbfa8');
    } catch (err) {
        setStatus(panel, `拉取失败: ${err.message}`, '#e07474');
    }
}

function setStatus(panel, text, color) {
    const el = panel.querySelector('.apm-status');
    if (el) { el.textContent = text; el.style.color = color; }
}

function updateKeyCatOptions(panel) {
    const api = panelState.apiIdx >= 0 ? panelState.data.apis[panelState.apiIdx] : null;
    const cats = api ? [...new Set((api.keys || []).map(k => k.category || '默认'))] : [];
    const sel = panel.querySelector('.apm-key-cat');
    const cur = sel.value;
    sel.innerHTML = ['全部', ...cats].map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    sel.value = cats.includes(cur) ? cur : '全部';
}

/* ================= 对话框 ================= */

function openDialog(title, bodyHtml, onSave, onCancel) {
    const overlay = document.createElement('div');
    overlay.className = 'apm-dialog-overlay';
    overlay.innerHTML = `
        <div class="apm-dialog">
            <div class="apm-dialog-head">${esc(title)}</div>
            <div class="apm-dialog-body">${bodyHtml}</div>
            <div class="apm-dialog-foot">
                <button class="apm-btn apm-btn-default apm-cancel">取消</button>
                <button class="apm-btn apm-btn-primary apm-save">保存</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector('.apm-cancel').addEventListener('click', () => { if (onCancel) onCancel(); close(); });
    overlay.querySelector('.apm-save').addEventListener('click', () => { if (onSave()) close(); });
    overlay.addEventListener('click', e => { if (e.target === overlay) { if (onCancel) onCancel(); close(); } });
    return overlay;
}

function openApiDialog(panel, idx = null) {
    const data = panelState.data;
    const api = idx !== null ? data.apis[idx] : {};
    const tags = (api.tags || []).slice();

    const body = `
        <div class="apm-field"><label>名称</label><input type="text" class="apm-d-name" value="${esc(api.name || '')}"></div>
        <div class="apm-field"><label>API URL</label><input type="text" class="apm-d-url" value="${esc(api.url || '')}"></div>
        <div class="apm-field"><label>分类</label>
            <select class="apm-d-cat">${data.categories.map(c => `<option value="${esc(c)}" ${c === (api.category || '默认') ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        </div>
        <div class="apm-field">
            <label>标签</label>
            <div style="display:flex;gap:6px;">
                <input type="text" class="apm-d-tag-input" placeholder="输入标签按回车" style="flex:1;">
                <select class="apm-d-tag-select" style="width:90px;">${['', ...data.tags].map(t => `<option value="${esc(t)}">${esc(t || '选择...')}</option>`).join('')}</select>
            </div>
            <div class="apm-tag-list apm-d-tags"></div>
        </div>
        <div class="apm-field"><label>备注</label><textarea class="apm-d-remark">${esc(api.remark || '')}</textarea></div>
    `;

    const dlg = openDialog(idx !== null ? '编辑 API 渠道' : '新增 API 渠道', body, () => {
        const name = dlg.querySelector('.apm-d-name').value.trim();
        const url = dlg.querySelector('.apm-d-url').value.trim();
        const category = dlg.querySelector('.apm-d-cat').value.trim() || '默认';
        const remark = dlg.querySelector('.apm-d-remark').value.trim();
        if (!name) { toast('名称不能为空', 'warning'); return false; }
        if (!url) { toast('API URL 不能为空', 'warning'); return false; }

        if (!data.categories.includes(category)) data.categories.push(category);
        const item = { name, url, category, remark, tags: tags.slice(), keys: api.keys || [] };
        if (idx !== null) {
            data.apis[idx] = item;
        } else {
            data.apis.push(item);
            panelState.apiIdx = data.apis.length - 1;
            panelState.keyIdx = -1;
        }
        saveStore();
        refreshPanel(panel);
        return true;
    });

    const renderTags = () => {
        dlg.querySelector('.apm-d-tags').innerHTML = tags.map((t, i) => `<span class="apm-tag">${esc(t)} <span class="apm-tag-del" data-i="${i}">×</span></span>`).join('');
        dlg.querySelectorAll('.apm-tag-del').forEach(el => el.addEventListener('click', () => { tags.splice(Number(el.dataset.i), 1); renderTags(); }));
    };
    renderTags();

    const addTag = (raw) => {
        for (let t of raw.replace(/，/g, ',').replace(/ /g, ',').split(',')) {
            t = t.trim();
            if (!t || tags.includes(t)) continue;
            tags.push(t);
            if (!data.tags.includes(t)) data.tags.push(t);
        }
        renderTags();
    };

    dlg.querySelector('.apm-d-tag-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); addTag(e.target.value); e.target.value = ''; }
    });
    dlg.querySelector('.apm-d-tag-select').addEventListener('change', e => {
        if (e.target.value) { addTag(e.target.value); e.target.value = ''; }
    });
}

function openKeyDialog(panel, idx = null) {
    const data = panelState.data;
    if (panelState.apiIdx < 0) { toast('请先选择 API 渠道', 'warning'); return; }
    const api = data.apis[panelState.apiIdx];
    const keys = api.keys || [];
    const key = idx !== null ? keys[idx] : {};
    const cats = [...new Set(keys.map(k => k.category || '默认'))];

    const body = `
        <div class="apm-field"><label>API Key</label><input type="text" class="apm-d-key" value="${esc(key.key || '')}"></div>
        <div class="apm-field"><label>Key 分类</label>
            <select class="apm-d-cat">${cats.map(c => `<option value="${esc(c)}" ${c === (key.category || '默认') ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        </div>
        <div class="apm-field"><label>备注</label><textarea class="apm-d-remark">${esc(key.remark || '')}</textarea></div>
    `;

    const dlg = openDialog(idx !== null ? '编辑 Key' : '新增 Key', body, () => {
        const keyVal = dlg.querySelector('.apm-d-key').value;
        const category = dlg.querySelector('.apm-d-cat').value.trim() || '默认';
        const remark = dlg.querySelector('.apm-d-remark').value.trim();
        if (!keyVal) { toast('Key 不能为空', 'warning'); return false; }

        const item = { key: keyVal, category, remark };
        if (idx !== null) {
            keys[idx] = item;
        } else {
            keys.push(item);
            panelState.keyIdx = keys.length - 1;
        }
        saveStore();
        refreshPanel(panel);
        return true;
    });
}

function openCategoryTagDialog(panel) {
    const data = panelState.data;
    let cats = data.categories.slice();
    let tags = data.tags.slice();

    const body = `
        <div style="display:flex;gap:12px;">
            <div style="flex:1;">
                <div class="apm-field"><label>分类（双击编辑）</label>
                    <div class="apm-list apm-d-cat-list" style="max-height:150px;border:1px solid #454550;border-radius:4px;"></div>
                </div>
                <div style="display:flex;gap:6px;">
                    <input type="text" class="apm-d-new-cat" placeholder="新分类" style="flex:1;background:#1e1e24;border:1px solid #454550;color:#e0e0e0;border-radius:4px;padding:5px;">
                    <button class="apm-btn apm-btn-primary apm-add-cat">添加</button>
                </div>
            </div>
            <div style="flex:1;">
                <div class="apm-field"><label>标签（双击编辑）</label>
                    <div class="apm-list apm-d-tag-list" style="max-height:150px;border:1px solid #454550;border-radius:4px;"></div>
                </div>
                <div style="display:flex;gap:6px;">
                    <input type="text" class="apm-d-new-tag" placeholder="新标签" style="flex:1;background:#1e1e24;border:1px solid #454550;color:#e0e0e0;border-radius:4px;padding:5px;">
                    <button class="apm-btn apm-btn-primary apm-add-tag">添加</button>
                </div>
            </div>
        </div>
    `;

    const dlg = openDialog('管理分类与标签', body, () => {
        data.categories = cats.length ? cats : ['默认'];
        data.tags = tags;
        for (const api of data.apis) {
            if (!data.categories.includes(api.category)) api.category = data.categories[0];
            api.tags = (api.tags || []).filter(t => tags.includes(t));
        }
        saveStore();
        refreshPanel(panel);
        return true;
    });

    const renderCatList = () => {
        const box = dlg.querySelector('.apm-d-cat-list');
        box.innerHTML = cats.map((c, i) => `<div class="apm-item" data-i="${i}">${esc(c)}</div>`).join('');
        box.querySelectorAll('.apm-item').forEach(el => {
            el.addEventListener('dblclick', () => {
                const i = Number(el.dataset.i);
                const val = prompt('重命名分类:', cats[i]);
                if (val && val.trim() && val.trim() !== cats[i]) {
                    cats[i] = val.trim();
                    renderCatList();
                }
            });
        });
    };
    const renderTagList = () => {
        const box = dlg.querySelector('.apm-d-tag-list');
        box.innerHTML = tags.map((t, i) => `<div class="apm-item" data-i="${i}">${esc(t)}</div>`).join('');
        box.querySelectorAll('.apm-item').forEach(el => {
            el.addEventListener('dblclick', () => {
                const i = Number(el.dataset.i);
                const val = prompt('重命名标签:', tags[i]);
                if (val && val.trim() && val.trim() !== tags[i]) {
                    tags[i] = val.trim();
                    renderTagList();
                }
            });
        });
    };
    renderCatList();
    renderTagList();

    dlg.querySelector('.apm-add-cat').addEventListener('click', () => {
        const v = dlg.querySelector('.apm-d-new-cat').value.trim();
        if (v && !cats.includes(v)) { cats.push(v); renderCatList(); dlg.querySelector('.apm-d-new-cat').value = ''; }
    });
    dlg.querySelector('.apm-add-tag').addEventListener('click', () => {
        const v = dlg.querySelector('.apm-d-new-tag').value.trim();
        if (v && !tags.includes(v)) { tags.push(v); renderTagList(); dlg.querySelector('.apm-d-new-tag').value = ''; }
    });
}

function deleteApi(panel) {
    if (panelState.apiIdx < 0) { toast('请先选择 API 渠道', 'warning'); return; }
    const api = panelState.data.apis[panelState.apiIdx];
    if (!confirm(`确定删除渠道 [${api.name}] 吗？`)) return;
    panelState.data.apis.splice(panelState.apiIdx, 1);
    panelState.apiIdx = -1;
    panelState.keyIdx = -1;
    saveStore();
    refreshPanel(panel);
}

function deleteKey(panel) {
    if (panelState.keyIdx < 0) { toast('请先选择 Key', 'warning'); return; }
    const api = panelState.data.apis[panelState.apiIdx];
    const key = (api.keys || [])[panelState.keyIdx];
    if (!confirm(`确定删除这个 Key 吗？\n${maskKey(key.key)}`)) return;
    api.keys.splice(panelState.keyIdx, 1);
    panelState.keyIdx = -1;
    saveStore();
    refreshPanel(panel);
}

function refreshPanel(panel) {
    const data = panelState.data;
    const apiCat = panel.querySelector('.apm-api-cat');
    const curCat = apiCat.value;
    apiCat.innerHTML = ['全部', ...data.categories].map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    apiCat.value = data.categories.includes(curCat) ? curCat : '全部';

    const apiTag = panel.querySelector('.apm-api-tag');
    const curTag = apiTag.value;
    apiTag.innerHTML = ['全部', ...data.tags].map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    apiTag.value = data.tags.includes(curTag) ? curTag : '全部';

    updateKeyCatOptions(panel);
    renderApis(panel);
    renderKeys(panel);
    renderDetail(panel);
}

/* ================= 导入导出 ================= */

function importData(panel) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) return;
        try {
            const text = await file.text();
            const imported = JSON.parse(text);
            const newData = migrateData(imported);
            if (!newData.apis || !newData.apis.length) {
                toast('文件中没有 API 数据', 'warning'); return;
            }
            const mode = confirm('点击「确定」覆盖现有数据，点击「取消」合并到现有数据。');
            const data = panelState.data;
            if (mode) {
                data.apis = newData.apis;
                data.categories = newData.categories || ['默认'];
            } else {
                data.apis.push(...newData.apis);
                for (const c of newData.categories || []) {
                    if (!data.categories.includes(c)) data.categories.push(c);
                }
            }
            for (const t of newData.tags || []) {
                if (!data.tags.includes(t)) data.tags.push(t);
            }
            saveStore();
            panelState.apiIdx = -1;
            panelState.keyIdx = -1;
            refreshPanel(panel);
            toast(`已导入 ${newData.apis.length} 个 API 渠道`);
        } catch (e) {
            toast('导入失败: ' + e.message, 'error');
        }
    });
    input.click();
}

function exportData() {
    const data = panelState.data;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'api_manager_data.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('导出成功');
}

/* ================= 启动器 ================= */

function addLauncher() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById('apm-launcher')) return;
    const item = document.createElement('div');
    item.id = 'apm-launcher';
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.innerHTML = `<div class="fa-fw fa-solid fa-server extensionsMenuExtensionButton"></div><span>API Manager</span>`;
    item.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPanel(); });
    menu.appendChild(item);
}

function registerSlash() {
    const c = ctx();
    try {
        if (c.SlashCommandParser && c.SlashCommand && typeof c.SlashCommand.fromProps === 'function') {
            c.SlashCommandParser.addCommandObject(c.SlashCommand.fromProps({
                name: 'apimanager',
                callback: () => { openPanel(); return ''; },
                helpString: '打开 API Manager 面板',
            }));
            return;
        }
    } catch (e) { console.warn(`[${EXT_ID}] 新版斜杠命令注册失败`, e); }
    try {
        if (typeof c.registerSlashCommand === 'function') {
            c.registerSlashCommand('apimanager', () => { openPanel(); return ''; }, [], '打开 API Manager 面板', true, true);
        }
    } catch (e) { console.warn(`[${EXT_ID}] 旧版斜杠命令注册失败`, e); }
}

function init() {
    registerSlash();
    let n = 0;
    const t = setInterval(() => {
        addLauncher();
        if (document.getElementById('apm-launcher') || ++n > 60) clearInterval(t);
    }, 500);
}

jQuery(() => init());
