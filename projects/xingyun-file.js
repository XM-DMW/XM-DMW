/* 星云校园卡 · 真实文件工作台交互
 * 依赖 xingyun-core.js（解析/回写 data.dat 与 liushui.json）。所有文件读写都发生在浏览器本地。
 */
(() => {
  'use strict';

  const C = window.XingYunCore;
  if (!C) return;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (cents) => '¥ ' + C.yuan(cents);
  const fmtBytes = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  };

  const dirSupported = typeof window.showDirectoryPicker === 'function';
  const fileSupported = typeof window.showOpenFilePicker === 'function';

  const state = {
    users: [], cards: [], ledger: [], nextId: 1,
    rawData: null, rawLedgerText: '',
    dataLoaded: false, ledgerLoaded: false,
    dataHandle: null, ledgerHandle: null, dirHandle: null,
    fileNameData: '', fileNameLedger: '', dataSize: 0, ledgerSize: 0,
    isSample: false,
    baseline: null,
    dirty: false, changes: [], pendingIds: new Set(),
    selectedCard: '',
    op: 'recharge',
    userFilter: 'all', userSearch: '',
    ledgerFilter: 'all', ledgerSearch: '', ledgerLimit: 40,
    busy: false
  };

  const ui = {};
  [
    'heroOpenDir', 'heroSample', 'supportNote', 'pickDirBtn', 'pickDataBtn', 'pickLedgerBtn',
    'dataInput', 'ledgerInput', 'dropzone', 'connect', 'fileChips', 'chipData', 'chipLedger',
    'changeFilesBtn', 'loadMsg', 'workspace', 'wsSub', 'dirtyBadge', 'discardBtn', 'downloadBtn',
    'saveBtn', 'stats', 'dateBanner', 'userSearch', 'userFilters', 'cardsBody', 'cardsCount',
    'opsEmpty', 'opsBody', 'miniCard', 'opTabs', 'opForm', 'spendMerchant', 'spendMeta', 'lostText',
    'rechargeAmount', 'rechargeMethod', 'spendAmount', 'applyBtn', 'opMsg', 'pendingBox',
    'changeCount', 'pendingList', 'clearPendingBtn', 'ledgerSearch', 'ledgerType', 'ledgerCount',
    'ledgerBody', 'ledgerEmpty', 'moreLedger', 'saveDock', 'dockDiscardBtn', 'dockSaveBtn'
  ].forEach((id) => { ui[id] = document.getElementById(id); });
  ui.opsPanel = $('.wb-ops');

  const ledgerSort = (a, b) => a.ShiJian.localeCompare(b.ShiJian) || a.LiuShuiHao - b.LiuShuiHao;
  const hasWriteHandles = () => !!(state.dataHandle && state.ledgerHandle);
  const currentDate = () => C.dateKey(new Date());
  const nowMinute = () => {
    const d = new Date();
    return C.dateKey(d) + ' ' + C.timeKey(d);
  };
  const sourceMode = () => (state.isSample ? 'sample' : (hasWriteHandles() ? 'fs' : 'input'));

  function setMsg(el, text, cls) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'wb-msg' + (cls ? ' ' + cls : '');
  }
  const setLoadMsg = (text, cls) => setMsg(ui.loadMsg, text, cls);
  const setOpMsg = (text, cls) => setMsg(ui.opMsg, text, cls);

  function snapshotBaseline() {
    state.baseline = {
      cards: state.cards.map((c) => ({ ...c })),
      ledger: state.ledger.map((e) => ({ ...e })),
      nextId: state.nextId
    };
    state.changes = [];
    state.pendingIds.clear();
    state.dirty = false;
  }

  function restoreBaseline() {
    if (!state.baseline) return;
    state.cards = state.baseline.cards.map((c) => ({ ...c }));
    state.ledger = state.baseline.ledger.map((e) => ({ ...e }));
    state.nextId = state.baseline.nextId;
    state.changes = [];
    state.pendingIds.clear();
    state.dirty = false;
  }

  function clearWorkspaceState() {
    state.users = []; state.cards = []; state.ledger = []; state.nextId = 1;
    state.rawData = null; state.rawLedgerText = '';
    state.dataLoaded = false; state.ledgerLoaded = false;
    state.dataHandle = null; state.ledgerHandle = null; state.dirHandle = null;
    state.fileNameData = ''; state.fileNameLedger = ''; state.dataSize = 0; state.ledgerSize = 0;
    state.isSample = false; state.baseline = null;
    state.dirty = false; state.changes = []; state.pendingIds.clear();
    state.selectedCard = ''; state.ledgerLimit = 40;
    state.userFilter = 'all'; state.userSearch = '';
    state.ledgerFilter = 'all'; state.ledgerSearch = '';
    state.op = 'recharge';
    if (ui.userSearch) ui.userSearch.value = '';
    if (ui.ledgerSearch) ui.ledgerSearch.value = '';
    if (ui.ledgerType) ui.ledgerType.value = 'all';
    if (ui.userFilters) {
      $$('button', ui.userFilters).forEach((btn) => { btn.classList.toggle('on', btn.dataset.filter === 'all'); });
    }
    if (ui.rechargeAmount) ui.rechargeAmount.value = '';
    if (ui.spendAmount) ui.spendAmount.value = '';
    setOpMsg('', '');
  }

  function confirmDiscard() {
    if (!state.dirty) return true;
    return window.confirm('当前有 ' + state.changes.length + ' 项未保存的修改，继续会丢弃它们。确定继续吗？');
  }

  function openWorkspace() {
    if (!ui.workspace) return;
    if (!state.dataLoaded) {
      ui.workspace.hidden = true;
      ui.changeFilesBtn.hidden = true;
      return;
    }
    ui.workspace.hidden = false;
    ui.changeFilesBtn.hidden = false;
  }

  function afterLoad(message) {
    state.dirty = false;
    state.changes = [];
    state.pendingIds.clear();
    state.ledgerLimit = 40;
    snapshotBaseline();
    renderAll();
    setLoadMsg(message, 'ok');
    if (state.dataLoaded) {
      requestAnimationFrame(() => {
        try { ui.workspace.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
      });
    }
  }

  /* ---------- 载入 data.dat / liushui.json ---------- */
  function assignData(parsed, buffer, fileName, handle, size) {
    state.users = parsed.users;
    state.cards = parsed.cards;
    state.rawData = new Uint8Array(buffer);
    state.dataLoaded = true;
    state.fileNameData = fileName || 'data.dat';
    state.dataSize = size || state.rawData.length;
    state.dataHandle = handle || null;
    state.isSample = false;
    state.selectedCard = '';
  }

  function assignLedger(parsed, text, fileName, handle, size) {
    state.ledger = parsed.list;
    state.nextId = parsed.nextId;
    state.rawLedgerText = text;
    state.ledgerLoaded = true;
    state.fileNameLedger = fileName || 'liushui.json';
    state.ledgerSize = size || text.length;
    state.ledgerHandle = handle || null;
    state.isSample = false;
  }

  async function loadSingle(kind, file, handle, announce = true) {
    if (state.dirty) {
      if (!confirmDiscard()) return false;
      restoreBaseline();
    }
    let parsed;
    let buffer = null;
    let text = '';
    try {
      if (kind === 'data') {
        buffer = await file.arrayBuffer();
        parsed = C.parseData(buffer);
      } else {
        text = await file.text();
        parsed = C.parseLedger(text);
      }
    } catch (err) {
      setLoadMsg(err.message || String(err), 'error');
      return false;
    }

    const wasDataLoaded = state.dataLoaded;
    if (!handle) {
      /* 拖拽或 <input type=file> 没有可写句柄：保留读取能力，保存改为下载副本。 */
      state.dirHandle = null;
      state.dataHandle = null;
      state.ledgerHandle = null;
    } else {
      /* 单个文件重新选择后，不再声称连接着原来的文件夹。 */
      state.dirHandle = null;
    }

    if (kind === 'data') {
      if (wasDataLoaded) {
        /* 换了一份 data.dat 时旧流水可能已经不配套，避免错配。 */
        state.ledgerLoaded = false;
        state.ledger = [];
        state.nextId = 1;
        state.ledgerHandle = null;
        state.rawLedgerText = '';
        state.fileNameLedger = '';
        state.ledgerSize = 0;
      }
      assignData(parsed, buffer, file.name, handle, file.size);
      state.rawLedgerText = state.ledgerLoaded ? state.rawLedgerText : '';
      const message = state.ledgerLoaded
        ? '已读入 data.dat。两份文件都已连接，可以开始办理业务。'
        : '已读入 data.dat（' + parsed.users.length + ' 个用户 / ' + parsed.cards.length + ' 张卡）。再连接 liushui.json 就能办理业务。';
      afterLoad(message);
    } else {
      assignLedger(parsed, text, file.name, handle, file.size);
      const message = state.dataLoaded
        ? '已读入 liushui.json（' + parsed.list.length + ' 笔流水）。两份文件都已连接。'
        : '已读入 liushui.json（' + parsed.list.length + ' 笔流水）。再连接 data.dat 就能开始。';
      afterLoad(message);
    }
    if (announce) setLoadMsg(state.dataLoaded && state.ledgerLoaded ? '已连接 data.dat 与 liushui.json · 可在下方工作台操作。' : (kind === 'data' ? '还差 liushui.json，继续连接即可。' : '还差 data.dat，继续连接即可。'), state.dataLoaded && state.ledgerLoaded ? 'ok' : '');
    return true;
  }

  async function openDirectory() {
    if (!dirSupported) { ui.dataInput.click(); return; }
    setLoadMsg('等待选择文件夹……', '');
    let dir, dataHandle, ledgerHandle, dataFile, ledgerFile;
    try {
      dir = await window.showDirectoryPicker({ id: 'xingyun-web', mode: 'readwrite' });
      dataHandle = await dir.getFileHandle('data.dat');
      ledgerHandle = await dir.getFileHandle('liushui.json');
      dataFile = await dataHandle.getFile();
      ledgerFile = await ledgerHandle.getFile();
    } catch (err) {
      if (err && err.name === 'AbortError') { setLoadMsg('已取消选择。', ''); return; }
      setLoadMsg('没有读到 data.dat 和 liushui.json：请选择「演示系统/Web界面版」这个文件夹。' + (err && err.message ? '（' + err.message + '）' : ''), 'error');
      return;
    }
    let dataBuffer, dataParsed, ledgerText, ledgerParsed;
    try {
      dataBuffer = await dataFile.arrayBuffer();
      dataParsed = C.parseData(dataBuffer);
      ledgerText = await ledgerFile.text();
      ledgerParsed = C.parseLedger(ledgerText);
    } catch (err) {
      setLoadMsg('文件夹里的文件读不了：' + (err.message || err), 'error');
      return;
    }
    if (state.dirty && !confirmDiscard()) { setLoadMsg('已取消载入，未保存的修改还在。', ''); return; }
    clearWorkspaceState();
    assignData(dataParsed, dataBuffer, dataFile.name, dataHandle, dataFile.size);
    assignLedger(ledgerParsed, ledgerText, ledgerFile.name, ledgerHandle, ledgerFile.size);
    state.dirHandle = dir;
    afterLoad('已连接文件夹「' + dir.name + '」：data.dat（' + dataParsed.users.length + ' 个用户 / ' + dataParsed.cards.length + ' 张卡）与 liushui.json（' + ledgerParsed.list.length + ' 笔流水）都已读入，可直接写回。');
  }

  async function openSingle(kind) {
    if (!fileSupported) {
      (kind === 'data' ? ui.dataInput : ui.ledgerInput).click();
      return;
    }
    try {
      const types = kind === 'data'
        ? [{ description: '校园卡数据 data.dat', accept: { 'application/octet-stream': ['.dat'] } }]
        : [{ description: '校园卡流水 liushui.json', accept: { 'application/json': ['.json'] } }];
      const picked = await window.showOpenFilePicker({ id: 'xingyun-' + kind, multiple: false, excludeAcceptAllOption: false, types });
      const handle = picked && picked[0];
      if (!handle) return;
      const file = await handle.getFile();
      await loadSingle(kind, file, handle);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      setLoadMsg('没能打开文件：' + (err && err.message ? err.message : err), 'error');
    }
  }

  async function handleInputChange(kind) {
    const input = kind === 'data' ? ui.dataInput : ui.ledgerInput;
    const file = input.files && input.files[0];
    if (!file) return;
    await loadSingle(kind, file, null);
    input.value = '';
  }

  async function handleDrop(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const dataFile = files.find((f) => /^data\.dat$/i.test(f.name)) || files.find((f) => /\.dat$/i.test(f.name));
    const ledgerFile = files.find((f) => /^liushui\.json$/i.test(f.name)) || files.find((f) => /\.json$/i.test(f.name));
    if (!dataFile && !ledgerFile) { setLoadMsg('没有找到 data.dat 或 liushui.json，请把这两个文件一起拖进来。', 'error'); return; }
    if (dataFile && ledgerFile) {
      let dataBuffer, dataParsed, ledgerText, ledgerParsed;
      try {
        dataBuffer = await dataFile.arrayBuffer();
        dataParsed = C.parseData(dataBuffer);
        ledgerText = await ledgerFile.text();
        ledgerParsed = C.parseLedger(ledgerText);
      } catch (err) { setLoadMsg(err.message || String(err), 'error'); return; }
      if (state.dirty && !confirmDiscard()) return;
      clearWorkspaceState();
      assignData(dataParsed, dataBuffer, dataFile.name, null, dataFile.size);
      assignLedger(ledgerParsed, ledgerText, ledgerFile.name, null, ledgerFile.size);
      afterLoad('已读入两个文件（拖拽方式 · 只读）：可查看和修改，保存时下载副本。');
      return;
    }
    if (dataFile) await loadSingle('data', dataFile, null);
    if (ledgerFile) await loadSingle('ledger', ledgerFile, null);
  }

  function loadSample() {
    if (state.dirty && !confirmDiscard()) return;
    clearWorkspaceState();
    const sample = C.buildSampleData(new Date());
    assignData({ users: sample.users, cards: sample.cards }, sample.rawData.buffer, '示例 data.dat', null, sample.rawData.length);
    const text = C.serializeLedger(sample.nextId, sample.list);
    assignLedger({ list: sample.list, nextId: sample.nextId }, text, '示例 liushui.json', null, text.length);
    state.isSample = true;
    afterLoad('已载入示例数据：8 个用户、6 张卡、' + sample.list.length + ' 笔流水（含今天）。修改只留在内存里，不会碰你的文件；可下载副本。');
  }

  /* ---------- 兑换 / 统计 / 表格 ---------- */
  function renderChips() {
    const chip = (el, loaded, name, meta) => {
      if (!el) return;
      el.classList.toggle('ok', !!loaded);
      const b = el.querySelector('b');
      const s = el.querySelector('span');
      if (b) b.textContent = name;
      if (s) s.textContent = meta;
    };
    if (state.isSample) {
      chip(ui.chipData, true, '示例 data.dat', '未连接真实文件 · ' + (fmtBytes(state.dataSize) || ''));
      chip(ui.chipLedger, true, '示例 liushui.json', '未连接真实文件 · ' + fmtBytes(state.ledgerSize));
      ui.changeFilesBtn.hidden = false;
      return;
    }
    const mode = sourceMode();
    const note = mode === 'fs' ? '可直接写回' : '只读 · 保存时下载副本';
    chip(ui.chipData, state.dataLoaded, state.fileNameData || 'data.dat', state.dataLoaded ? note + (state.dataSize ? ' · ' + fmtBytes(state.dataSize) : '') : '尚未连接');
    chip(ui.chipLedger, state.ledgerLoaded, state.fileNameLedger || 'liushui.json', state.ledgerLoaded ? note + (state.ledgerSize ? ' · ' + fmtBytes(state.ledgerSize) : '') : '尚未连接');
    ui.changeFilesBtn.hidden = !(state.dataLoaded || state.ledgerLoaded);
  }

  function renderStats() {
    if (!state.dataLoaded) { if (ui.stats) ui.stats.innerHTML = ''; return; }
    const cards = state.cards;
    const total = cards.reduce((sum, c) => sum + c.balance, 0);
    const normal = cards.filter((c) => c.status === 1).length;
    const lost = cards.filter((c) => c.status === 2).length;
    const studentCount = state.users.filter((u) => u.role === 3).length;
    const staffCount = state.users.length - studentCount;
    let latestDate = '';
    for (const row of state.ledger) {
      const d = row.ShiJian.slice(0, 10);
      if (d > latestDate) latestDate = d;
    }
    const latestRows = latestDate ? state.ledger.filter((r) => r.ShiJian.startsWith(latestDate)) : [];
    const latestSpend = latestRows.filter((r) => r.LeiXing === 'XiaoFei').reduce((sum, r) => sum + r.JinEFen, 0);
    const latestSpendCount = latestRows.filter((r) => r.LeiXing === 'XiaoFei').length;
    const todayRows = state.ledger.filter((r) => r.ShiJian.startsWith(currentDate()));
    const firstDate = state.ledger.length ? state.ledger[0].ShiJian.slice(0, 10) : '';
    const stats = [
      ['用户总数', String(state.users.length), studentCount + ' 名学生 · ' + staffCount + ' 名管理/业务'],
      ['校园卡', cards.length + ' 张', normal + ' 正常 · ' + lost + ' 挂失'],
      ['卡内资金', money(total), '所有校园卡余额合计'],
      ['流水', state.ledgerLoaded ? state.ledger.length + ' 笔' : '—', state.ledgerLoaded ? (firstDate ? firstDate + ' — ' + latestDate : '还没有记录') : 'liushui.json 未连接'],
      ['最近数据日', latestDate ? latestDate.slice(5) : '—', latestDate ? latestDate.slice(0, 4) + ' 年 · ' + latestRows.length + ' 笔' : '还没有流水'],
      ['该日消费', latestDate ? money(latestSpend) : '—', latestDate ? latestSpendCount + ' 笔 · 今日共 ' + todayRows.length + ' 笔' : '还没有消费']
    ];
    ui.stats.innerHTML = stats.map(([label, value, sub]) => '<div class="wb-stat"><small>' + esc(label) + '</small><b>' + esc(value) + '</b><span>' + esc(sub) + '</span></div>').join('');
  }

  function daysBetween(later, earlier) {
    const a = Date.UTC(Number(later.slice(0, 4)), Number(later.slice(5, 7)) - 1, Number(later.slice(8, 10)));
    const b = Date.UTC(Number(earlier.slice(0, 4)), Number(earlier.slice(5, 7)) - 1, Number(earlier.slice(8, 10)));
    return Math.max(0, Math.round((a - b) / 86400000));
  }

  function renderDateBanner() {
    if (!ui.dateBanner) return;
    ui.dateBanner.className = 'wb-banner';
    if (!state.dataLoaded) { ui.dateBanner.innerHTML = ''; ui.dateBanner.hidden = true; return; }
    ui.dateBanner.hidden = false;
    if (!state.ledgerLoaded) {
      ui.dateBanner.classList.add('warn');
      ui.dateBanner.innerHTML = '<span class="wb-banner-icon">◷</span><div><b>liushui.json 还没连接。</b> 余额和卡状态可以先看；要办理充值、消费并记录流水，还需要把流水文件一起接上。 <button type="button" class="wb-banner-btn" data-action="pick-ledger">连接 liushui.json →</button></div>';
      return;
    }
    if (!state.ledger.length) {
      ui.dateBanner.classList.add('warn');
      ui.dateBanner.innerHTML = '<span class="wb-banner-icon">◷</span><div><b>流水文件里还没有记录。</b> 可以办理第一笔业务，新流水会记入今天。</div>';
      return;
    }
    let latestDate = '';
    for (const row of state.ledger) {
      const d = row.ShiJian.slice(0, 10);
      if (d > latestDate) latestDate = d;
    }
    const today = currentDate();
    if (latestDate < today) {
      ui.dateBanner.classList.add('warn');
      ui.dateBanner.innerHTML = '<span class="wb-banner-icon">◷</span><div><b>数据最新到 ' + esc(latestDate) + '，今天是 ' + esc(today) + '，相距 ' + daysBetween(today, latestDate) + ' 天。</b> 旧数据里“今天”当然是空的，这不是读取失败。现在办理的业务会记到今天，保存后写回文件。</div>';
    } else if (latestDate > today) {
      ui.dateBanner.classList.add('warn');
      ui.dateBanner.innerHTML = '<span class="wb-banner-icon">◷</span><div><b>流水里出现了未来日期 ' + esc(latestDate) + '。</b> 本页会照常展示，但请检查数据或系统时钟。</div>';
    } else {
      ui.dateBanner.classList.add('ok');
      ui.dateBanner.innerHTML = '<span class="wb-banner-icon">✓</span><div><b>数据已更新到今天（' + esc(today) + '）。</b> 今天共有 ' + state.ledger.filter((r) => r.ShiJian.startsWith(today)).length + ' 笔流水。</div>';
    }
  }

  function renderCards() {
    if (!state.dataLoaded) { if (ui.cardsBody) ui.cardsBody.innerHTML = ''; return; }
    const userById = new Map(state.users.map((u) => [u.id, u]));
    const cardByUser = new Map(state.cards.map((c) => [c.userId, c]));
    const q = state.userSearch.trim().toLowerCase();
    const rows = state.users.filter((u) => {
      const card = cardByUser.get(u.id);
      if (state.userFilter === 'student' && u.role !== 3) return false;
      if (state.userFilter === 'normal' && !(card && card.status === 1)) return false;
      if (state.userFilter === 'lost' && !(card && card.status === 2)) return false;
      if (state.userFilter === 'nocard' && card) return false;
      if (!q) return true;
      return [u.name, u.account, card ? card.cardNo : ''].some((v) => String(v).toLowerCase().includes(q));
    }).sort((a, b) => ({ 3: 0, 2: 1, 1: 2 }[a.role] ?? 9) - ({ 3: 0, 2: 1, 1: 2 }[b.role] ?? 9) || a.id - b.id);

    ui.cardsCount.textContent = '显示 ' + rows.length + ' / ' + state.users.length + ' 个用户 · ' + state.cards.length + ' 张校园卡';
    if (!rows.length) {
      ui.cardsBody.innerHTML = '<tr><td colspan="6"><p class="wb-empty">没有匹配的用户，换个筛选或搜索词试试。</p></td></tr>';
      return;
    }
    ui.cardsBody.innerHTML = rows.map((u) => {
      const card = cardByUser.get(u.id);
      const selected = card && state.selectedCard === card.cardNo;
      const roleCls = u.role === 3 ? 'student' : 'staff';
      return '<tr class="' + (selected ? 'selected' : '') + '">' +
        '<td><div class="wb-user"><b>' + esc(u.name) + '</b><span>' + esc(u.account) + '</span></div></td>' +
        '<td><span class="wb-role ' + roleCls + '">' + esc(C.ROLE_NAMES[u.role] || '未知') + '</span></td>' +
        '<td>' + (card ? '<span class="wb-cardno">' + esc(card.cardNo) + '</span>' : '<span class="wb-status none">未开卡</span>') + '</td>' +
        '<td>' + (card ? '<span class="wb-balance">' + money(card.balance) + '</span>' : '—') + '</td>' +
        '<td>' + (card ? '<span class="wb-status ' + (card.status === 2 ? 'lost' : 'ok') + '">' + esc(C.STATUS_NAMES[card.status]) + '</span>' : '—') + '</td>' +
        '<td>' + (card ? '<button type="button" class="wb-pick" data-card="' + esc(card.cardNo) + '">办理</button>' : '') + '</td>' +
        '</tr>';
    }).join('');
  }

  function selectedCard() {
    return state.cards.find((c) => c.cardNo === state.selectedCard) || null;
  }
  function userForCard(card) {
    return card ? state.users.find((u) => u.id === card.userId) || null : null;
  }

  function updateSpendMeta() {
    if (!ui.spendMerchant || !ui.spendMeta) return;
    const option = ui.spendMerchant.options[ui.spendMerchant.selectedIndex];
    ui.spendMeta.textContent = '分类：' + (option && option.dataset.cat ? option.dataset.cat : '其他');
  }

  function renderOps() {
    if (!ui.opsBody) return;
    const card = selectedCard();
    const user = userForCard(card);
    if (!card || !user) {
      ui.opsEmpty.hidden = false;
      ui.opsBody.hidden = true;
      return;
    }
    ui.opsEmpty.hidden = true;
    ui.opsBody.hidden = false;

    const lost = card.status === 2;
    ui.miniCard.innerHTML =
      '<div class="wb-mini-top"><span>星云校园卡</span><span>' + (lost ? 'LOST' : 'ACTIVE') + '</span></div>' +
      '<div class="wb-mini-name"><b>' + esc(user.name) + '</b><span>' + esc(card.cardNo) + '</span></div>' +
      '<div class="wb-mini-bottom"><div class="wb-mini-balance"><small>校园卡余额（元）</small>' + money(card.balance) + '</div>' +
      '<span class="wb-mini-status' + (lost ? ' lost' : '') + '">' + esc(C.STATUS_NAMES[card.status]) + '</span></div>';

    $$('#opTabs button').forEach((btn) => {
      const on = btn.dataset.op === state.op;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-selected', String(on));
    });
    $$('.wb-op-pane', ui.opForm).forEach((pane) => { pane.hidden = pane.dataset.pane !== state.op; });
    ui.lostText.textContent = lost
      ? '这张卡当前是「已挂失」状态。恢复后可以继续充值和消费。'
      : '挂失后，这张卡将不能充值和消费；之后可以再来解挂。';

    if (state.op === 'lost') {
      ui.applyBtn.textContent = lost ? '恢复使用（加入待保存修改）' : '设为挂失（加入待保存修改）';
      ui.applyBtn.disabled = !state.ledgerLoaded;
    } else {
      ui.applyBtn.textContent = state.op === 'recharge' ? '加入待保存修改' : '记录这次消费（加入待保存修改）';
      ui.applyBtn.disabled = !state.ledgerLoaded || lost;
    }
    if (!state.ledgerLoaded) {
      setOpMsg('请先连接 liushui.json，才能办理并记录流水。', 'info');
    } else if (lost && state.op !== 'lost') {
      setOpMsg('这张卡已挂失，不能充值或消费；可以在「挂失 / 解挂」里恢复。', 'info');
    } else if (ui.opMsg && ui.opMsg.dataset.sticky !== '1') {
      setOpMsg('', '');
    }
  }

  function renderPending() {
    if (!ui.pendingBox) return;
    ui.pendingBox.hidden = !state.changes.length;
    if (ui.changeCount) ui.changeCount.textContent = String(state.changes.length);
    if (ui.pendingList) {
      ui.pendingList.innerHTML = state.changes.slice().reverse().map((change) => '<li><i></i><span>' + esc(change.text) + '</span></li>').join('');
    }
  }

  function renderLedger() {
    if (!ui.ledgerBody) return;
    if (!state.ledgerLoaded) {
      ui.ledgerCount.textContent = '尚未连接 liushui.json';
      ui.ledgerBody.innerHTML = '';
      ui.ledgerEmpty.hidden = false;
      ui.ledgerEmpty.textContent = '连接 liushui.json 后，这里会显示每一笔充值和消费。';
      ui.moreLedger.hidden = true;
      return;
    }
    const userById = new Map(state.users.map((u) => [u.id, u]));
    const q = state.ledgerSearch.trim().toLowerCase();
    const filtered = state.ledger.slice().sort((a, b) => b.ShiJian.localeCompare(a.ShiJian) || b.LiuShuiHao - a.LiuShuiHao).filter((row) => {
      if (state.ledgerFilter !== 'all' && row.LeiXing !== state.ledgerFilter) return false;
      if (!q) return true;
      const user = userById.get(row.YongHuBianHao);
      return [user ? user.name : '', user ? user.account : '', row.KaHao, row.ShangHu, row.FenLei].some((v) => String(v).toLowerCase().includes(q));
    });
    ui.ledgerCount.textContent = '共 ' + state.ledger.length + ' 笔' + (filtered.length !== state.ledger.length ? ' · 当前筛选 ' + filtered.length + ' 笔' : '');
    ui.ledgerEmpty.hidden = filtered.length > 0;
    ui.ledgerEmpty.textContent = state.ledger.length ? '没有符合筛选条件的流水，换个关键词或类型试试。' : '还没有流水。办理第一笔充值或消费后，记录会出现在这里。';
    const visible = filtered.slice(0, state.ledgerLimit);
    ui.moreLedger.hidden = filtered.length <= state.ledgerLimit;
    ui.ledgerBody.innerHTML = visible.map((row) => {
      const user = userById.get(row.YongHuBianHao);
      const plus = row.LeiXing === 'ChongZhi';
      const pending = state.pendingIds.has(row.LiuShuiHao);
      return '<tr class="' + (pending ? 'is-new' : '') + '">' +
        '<td>' + esc(row.ShiJian) + '</td>' +
        '<td><div class="wb-user wb-ledger-user"><b>' + esc(user ? user.name : '未知用户') + '</b><span>' + esc(row.KaHao) + '</span></div></td>' +
        '<td><span class="wb-type ' + (plus ? 'recharge' : 'spend') + '">' + (plus ? '充值' : '消费') + '</span>' + (pending ? '<span class="wb-new">待保存</span>' : '') + '</td>' +
        '<td><span class="' + (plus ? 'amt-plus' : 'amt-minus') + '">' + (plus ? '+' : '−') + '¥' + C.yuan(row.JinEFen) + '</span></td>' +
        '<td>' + money(row.YuEFen) + '</td>' +
        '<td>' + esc(row.ShangHu || '—') + (row.FenLei ? ' · ' + esc(row.FenLei) : '') + '</td>' +
        '</tr>';
    }).join('');
  }

  function renderWorkspaceSub() {
    if (!ui.wsSub) return;
    if (state.isSample) {
      ui.wsSub.textContent = '正在查看示例数据 · 修改只在内存里，不会碰你的文件；可下载副本。';
      return;
    }
    if (!state.ledgerLoaded) {
      ui.wsSub.textContent = 'data.dat 已读入。再连接 liushui.json 就能办理业务。';
      return;
    }
    if (sourceMode() === 'fs') {
      ui.wsSub.textContent = state.dirHandle
        ? '已连接文件夹「' + state.dirHandle.name + '」 · 可直接写回两个文件。'
        : '已连接 data.dat 与 liushui.json · 可直接写回两个文件。';
    } else {
      ui.wsSub.textContent = '文件已读入 · 当前方式只读，保存时会下载修改后的副本。';
    }
  }

  function updateButtons() {
    const dirty = state.dirty;
    const canWrite = hasWriteHandles();
    const saveDisabled = !state.dataLoaded || !state.ledgerLoaded || !dirty || state.busy;
    if (ui.saveBtn) {
      ui.saveBtn.disabled = saveDisabled;
      ui.saveBtn.textContent = state.busy ? '正在写入…' : (canWrite ? '保存到我的文件' : '下载修改后的文件');
    }
    if (ui.dockSaveBtn) {
      ui.dockSaveBtn.disabled = saveDisabled;
      ui.dockSaveBtn.textContent = state.busy ? '正在写入…' : (canWrite ? '保存到我的文件' : '下载修改后的文件');
    }
    if (ui.discardBtn) ui.discardBtn.disabled = !dirty || state.busy;
    if (ui.dockDiscardBtn) ui.dockDiscardBtn.disabled = !dirty || state.busy;
    if (ui.downloadBtn) ui.downloadBtn.disabled = !state.dataLoaded || state.busy;
    if (ui.dirtyBadge) ui.dirtyBadge.hidden = !dirty;
    if (ui.saveDock) ui.saveDock.hidden = !dirty;
    document.body.classList.toggle('has-dock', dirty);
  }

  function renderAll() {
    openWorkspace();
    renderChips();
    if (!state.dataLoaded) {
      if (ui.stats) ui.stats.innerHTML = '';
      if (ui.dateBanner) ui.dateBanner.hidden = true;
      updateButtons();
      return;
    }
    renderWorkspaceSub();
    renderStats();
    renderDateBanner();
    renderCards();
    renderOps();
    renderPending();
    renderLedger();
    updateButtons();
  }

  /* ---------- 业务操作（先改内存，保存时才写盘） ---------- */
  function parseAmount(raw, label) {
    const text = String(raw == null ? '' : raw).trim();
    if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(text)) throw new Error('金额格式不正确：请输入最多两位小数的金额。');
    const parts = text.split('.');
    const cents = Number(parts[0]) * 100 + Number((parts[1] || '').padEnd(2, '0'));
    if (!Number.isInteger(cents) || cents <= 0) throw new Error('金额必须大于 0.00 元。');
    if (cents > C.MAX_AMOUNT) throw new Error('单笔金额不能超过 10000.00 元。');
    return cents;
  }

  function addChange(text) {
    state.changes.push({ text });
    state.dirty = true;
  }

  function applyOperation() {
    if (state.busy) return;
    if (!state.ledgerLoaded) { setOpMsg('请先连接 liushui.json。', 'error'); return; }
    const card = selectedCard();
    const user = userForCard(card);
    if (!card || !user) { setOpMsg('请先在左边选一张校园卡。', 'error'); return; }

    try {
      if (state.op === 'lost') {
        const next = card.status === 2 ? 1 : 2;
        card.status = next;
        addChange((next === 2 ? '挂失' : '解挂') + ' · ' + user.name + ' · ' + card.cardNo);
        renderAll();
        setOpMsg((next === 2 ? '已把 ' + user.name + ' 的卡设为挂失（待保存）。' : '已恢复 ' + user.name + ' 的卡（待保存）。'), 'ok');
        return;
      }

      if (card.status === 2) throw new Error('这张卡已挂失，不能' + (state.op === 'recharge' ? '充值' : '消费') + '。请先在「挂失 / 解挂」里恢复。');
      const cents = state.op === 'recharge'
        ? parseAmount(ui.rechargeAmount.value, '充值金额')
        : parseAmount(ui.spendAmount.value, '消费金额');

      let entry;
      if (state.op === 'recharge') {
        if (card.balance + cents > C.MAX_BALANCE) throw new Error('充值后余额会超过上限 10000.00 元。');
        const method = ui.rechargeMethod.value || '微信支付';
        card.balance += cents;
        entry = {
          LiuShuiHao: state.nextId++, KaHao: card.cardNo, YongHuBianHao: card.userId, LeiXing: 'ChongZhi',
          JinEFen: cents, ShangHu: method, FenLei: '充值', ShiJian: nowMinute(), YuEFen: card.balance
        };
        state.pendingIds.add(entry.LiuShuiHao);
        state.ledger.push(entry);
        state.ledger.sort(ledgerSort);
        addChange('充值 · ' + user.name + ' · +' + money(cents) + '（' + method + '）');
        ui.rechargeAmount.value = '';
      } else {
        if (cents > card.balance) throw new Error('余额不足：当前 ' + money(card.balance) + '，本次需要 ' + money(cents) + '。');
        const option = ui.spendMerchant.options[ui.spendMerchant.selectedIndex];
        const merchant = ui.spendMerchant.value || '校园商户';
        const category = option && option.dataset.cat ? option.dataset.cat : '其他';
        card.balance -= cents;
        entry = {
          LiuShuiHao: state.nextId++, KaHao: card.cardNo, YongHuBianHao: card.userId, LeiXing: 'XiaoFei',
          JinEFen: cents, ShangHu: merchant, FenLei: category, ShiJian: nowMinute(), YuEFen: card.balance
        };
        state.pendingIds.add(entry.LiuShuiHao);
        state.ledger.push(entry);
        state.ledger.sort(ledgerSort);
        addChange('消费 · ' + user.name + ' · −' + money(cents) + '（' + merchant + ' / ' + category + '）');
        ui.spendAmount.value = '';
      }
      renderAll();
      setOpMsg('已加入待保存修改，点「保存到我的文件」后才会写盘。', 'ok');
    } catch (err) {
      setOpMsg(err.message || String(err), 'error');
    }
  }

  function discardChanges() {
    if (state.busy || !state.dirty) return;
    if (!window.confirm('撤销 ' + state.changes.length + ' 项未保存的修改，恢复到上次载入时的数据？')) return;
    restoreBaseline();
    state.ledgerLimit = 40;
    renderAll();
    setOpMsg('已撤销所有未保存的修改。', 'info');
  }

  /* ---------- 下载与写回 ---------- */
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function downloadCopies() {
    if (state.busy) return;
    if (!state.dataLoaded) { setLoadMsg('还没有可下载的 data.dat。', 'error'); return; }
    let bytes, text;
    try {
      bytes = C.patchDataBytes(state.rawData, state.cards);
      text = state.ledgerLoaded ? C.serializeLedger(state.nextId, state.ledger) : '';
    } catch (err) { setLoadMsg('生成副本失败：' + (err.message || err), 'error'); return; }
    downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), 'data.dat');
    if (state.ledgerLoaded) setTimeout(() => downloadBlob(new Blob([text], { type: 'application/json' }), 'liushui.json'), 350);
    setLoadMsg('已开始下载 data.dat' + (state.ledgerLoaded ? ' 与 liushui.json' : '') + ' 副本。如浏览器拦截了第二个文件，请再点一次「下载副本」。', 'ok');
  }

  async function ensureWritePermission(handle) {
    if (!handle) throw new Error('缺少可写回的文件句柄。');
    if (typeof handle.queryPermission === 'function') {
      let permission = await handle.queryPermission({ mode: 'readwrite' });
      if (permission !== 'granted' && typeof handle.requestPermission === 'function') {
        permission = await handle.requestPermission({ mode: 'readwrite' });
      }
      if (permission !== 'granted') throw new Error('没有拿到写入权限，请重新选择文件并允许编辑。');
    }
  }

  async function writeHandle(handle, data) {
    const writer = await handle.createWritable();
    try {
      await writer.write(data);
      await writer.close();
    } catch (err) {
      try { await writer.abort(); } catch (e) {}
      throw err;
    }
  }

  async function saveFiles() {
    if (state.busy) return;
    if (!state.dirty) { setOpMsg('没有需要保存的修改。', 'info'); return; }
    if (!state.dataLoaded || !state.ledgerLoaded) { setLoadMsg('需要同时连接 data.dat 与 liushui.json 才能保存。', 'error'); return; }
    if (!hasWriteHandles()) {
      downloadCopies();
      setLoadMsg('当前没有可写回的文件句柄，已改为下载副本；请用下载的文件替换原文件（先关掉本地服务）。', 'info');
      return;
    }
    if (!window.confirm('将把修改写回 data.dat 和 liushui.json。\n\n写回前请确认本地服务已经关闭，避免服务内存里的旧数据覆盖本次修改。继续吗？')) return;

    let newBytes, newText;
    try {
      newBytes = C.patchDataBytes(state.rawData, state.cards);
      newText = C.serializeLedger(state.nextId, state.ledger);
      C.parseData(newBytes); // 写前自检
      C.parseLedger(newText);
    } catch (err) {
      setLoadMsg('保存前校验失败：' + (err.message || err), 'error');
      return;
    }

    state.busy = true;
    updateButtons();
    setLoadMsg('正在写回 data.dat 与 liushui.json……', '');
    const prevBytes = state.rawData ? state.rawData.slice() : null;
    const prevLedgerText = state.rawLedgerText || '';
    let wroteData = false;
    let wroteLedger = false;
    let rollbackFailed = false;
    try {
      await ensureWritePermission(state.dataHandle);
      await ensureWritePermission(state.ledgerHandle);
      await writeHandle(state.dataHandle, newBytes);
      wroteData = true;
      await writeHandle(state.ledgerHandle, newText);
      wroteLedger = true;

      state.rawData = new Uint8Array(newBytes);
      state.rawLedgerText = newText;
      state.dataSize = newBytes.length;
      state.ledgerSize = newText.length;
      state.busy = false;
      snapshotBaseline();
      renderAll();
      setLoadMsg('已写回 data.dat 与 liushui.json。请重新运行 QiDong.bat 查看；如果本地服务还开着，它内存里的旧数据可能覆盖本次修改。', 'ok');
      setOpMsg('保存成功，两个文件都已更新。', 'ok');
    } catch (err) {
      if (wroteLedger && prevLedgerText) {
        try { await writeHandle(state.ledgerHandle, prevLedgerText); } catch (e) { rollbackFailed = true; }
      }
      if (wroteData && prevBytes) {
        try { await writeHandle(state.dataHandle, prevBytes); } catch (e) { rollbackFailed = true; }
      }
      state.busy = false;
      renderAll();
      setLoadMsg('写入失败：' + (err && err.message ? err.message : err) + (rollbackFailed ? '。自动回滚没有完全成功，请立刻用「下载副本」手动恢复原文件。' : '。已尝试恢复原文件；页面里的修改仍在，可以重试或下载副本。'), 'error');
    }
  }

  /* ---------- 选择与筛选 ---------- */
  function selectCard(cardNo) {
    state.selectedCard = cardNo;
    setOpMsg('', '');
    renderCards();
    renderOps();
    if (window.matchMedia('(max-width: 980px)').matches) {
      try { ui.opsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
    }
  }

  function selectOp(op) {
    state.op = op;
    setOpMsg('', '');
    renderOps();
  }

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    if (dirSupported) {
      ui.heroOpenDir.addEventListener('click', openDirectory);
      ui.pickDirBtn.addEventListener('click', openDirectory);
    } else {
      ui.pickDirBtn.hidden = true;
      ui.heroOpenDir.textContent = '选择我的 data.dat →';
      ui.heroOpenDir.addEventListener('click', () => ui.dataInput.click());
      ui.supportNote.textContent = '当前浏览器不支持直接写回原文件：会以「读取 + 下载副本」的方式工作。推荐用 Chrome / Edge 桌面版打开本页。';
    }
    if (dirSupported) {
      ui.supportNote.textContent = 'Chrome / Edge 桌面版选择文件夹后可直接写回原文件；其它浏览器会改为下载副本。写回前请先关闭本地服务，保存后重新运行 QiDong.bat。';
    }
    ui.heroSample.addEventListener('click', loadSample);
    ui.pickDataBtn.addEventListener('click', () => openSingle('data'));
    ui.pickLedgerBtn.addEventListener('click', () => openSingle('ledger'));
    ui.dataInput.addEventListener('change', () => handleInputChange('data'));
    ui.ledgerInput.addEventListener('change', () => handleInputChange('ledger'));
    ui.changeFilesBtn.addEventListener('click', () => {
      try { ui.connect.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
    });

    let dragDepth = 0;
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((type) => {
      ui.dropzone.addEventListener(type, (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (type === 'dragenter') { dragDepth++; ui.dropzone.classList.add('drag'); }
        if (type === 'dragover') { e.dataTransfer.dropEffect = 'copy'; ui.dropzone.classList.add('drag'); }
        if (type === 'dragleave') { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) ui.dropzone.classList.remove('drag'); }
        if (type === 'drop') { dragDepth = 0; ui.dropzone.classList.remove('drag'); handleDrop(e.dataTransfer ? e.dataTransfer.files : []); }
      });
    });
    window.addEventListener('dragover', (e) => { e.preventDefault(); });
    window.addEventListener('drop', (e) => { e.preventDefault(); });

    ui.userSearch.addEventListener('input', () => { state.userSearch = ui.userSearch.value; renderCards(); });
    ui.userFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      state.userFilter = btn.dataset.filter;
      $$('button', ui.userFilters).forEach((b) => b.classList.toggle('on', b === btn));
      renderCards();
    });
    ui.cardsBody.addEventListener('click', (e) => {
      const btn = e.target.closest('.wb-pick');
      if (btn) selectCard(btn.dataset.card);
    });
    ui.opTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-op]');
      if (btn) selectOp(btn.dataset.op);
    });
    ui.spendMerchant.addEventListener('change', updateSpendMeta);
    ui.opForm.addEventListener('submit', (e) => { e.preventDefault(); applyOperation(); });
    ui.clearPendingBtn.addEventListener('click', discardChanges);
    ui.dateBanner.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="pick-ledger"]');
      if (btn) openSingle('ledger');
    });
    ui.ledgerSearch.addEventListener('input', () => { state.ledgerSearch = ui.ledgerSearch.value; state.ledgerLimit = 40; renderLedger(); });
    ui.ledgerType.addEventListener('change', () => { state.ledgerFilter = ui.ledgerType.value; state.ledgerLimit = 40; renderLedger(); });
    ui.moreLedger.addEventListener('click', () => { state.ledgerLimit += 40; renderLedger(); });
    ui.saveBtn.addEventListener('click', saveFiles);
    ui.dockSaveBtn.addEventListener('click', saveFiles);
    ui.downloadBtn.addEventListener('click', downloadCopies);
    ui.discardBtn.addEventListener('click', discardChanges);
    ui.dockDiscardBtn.addEventListener('click', discardChanges);

    window.addEventListener('beforeunload', (e) => {
      if (!state.dirty) return;
      e.preventDefault();
      e.returnValue = '';
    });
  }

  bindEvents();
  updateSpendMeta();
  renderAll();

  /* 供本地测试/调试读取，不会触发网络或文件操作。 */
  window.XingYunWorkbench = {
    state,
    core: C,
    /* 仅本地测试用：把已经拿到的 FileSystemFileHandle 接到工作台，验证写回逻辑。 */
    _attachTestHandles(dataHandle, ledgerHandle) {
      state.dataHandle = dataHandle;
      state.ledgerHandle = ledgerHandle;
      state.dirHandle = null;
      renderAll();
    }
  };
})();
