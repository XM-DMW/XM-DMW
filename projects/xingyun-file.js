/* ============================================================
   星云校园卡 · 在线体验（重写版）
   依赖 xingyun-core.js（解析 / 计算 / 回写 data.dat 与 liushui.json）。
   打开即载入示例数据，所有操作只改内存；连上真实文件后才会写回。
   不发起任何网络请求。
   ============================================================ */
(() => {
  'use strict';

  const C = window.XingYunCore;
  if (!C) return;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (cents) => '¥ ' + C.yuan(cents);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dirSupported = typeof window.showDirectoryPicker === 'function';
  const fileSupported = typeof window.showOpenFilePicker === 'function';

  const ICONS = {
    bowl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16a8 8 0 0 1-16 0Z"/><path d="M9 8c0-1.5 1-1.5 1-3M13 8c0-1.5 1-1.5 1-3"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>',
    cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M9 6c0-1.2 1-1.5 1-3M12.5 6c0-1.2 1-1.5 1-3"/></svg>',
    bus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="13" rx="3"/><path d="M4 11h16M8 20v-3M16 20v-3"/><circle cx="8" cy="14" r=".9" fill="currentColor"/><circle cx="16" cy="14" r=".9" fill="currentColor"/></svg>',
    print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8V4h10v4M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="6" rx="1"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3 5 13h6l-1 8 8-10h-6l1-8Z"/></svg>'
  };
  const MERCHANTS = [
    { name: '学苑食堂', cat: '餐饮', tint: '#ff9f43', icon: ICONS.bowl },
    { name: '云选超市', cat: '超市', tint: '#4f86ff', icon: ICONS.bag },
    { name: '云选咖啡', cat: '餐饮', tint: '#b0784f', icon: ICONS.cup },
    { name: '校园巴士', cat: '交通', tint: '#2bb673', icon: ICONS.bus },
    { name: '图书馆打印', cat: '图书文印', tint: '#7a6bff', icon: ICONS.print },
    { name: '宿舍水电', cat: '生活缴费', tint: '#f2b705', icon: ICONS.bolt }
  ];

  const state = {
    users: [], cards: [], ledger: [], nextId: 1,
    rawData: null, rawLedgerText: '',
    dataLoaded: false, ledgerLoaded: false,
    dataHandle: null, ledgerHandle: null, dirHandle: null,
    fileNameData: '', fileNameLedger: '',
    isSample: true,
    baseline: null, changes: [], undoStack: [], dirty: false,
    selectedCard: '', tab: 'recharge', merchant: MERCHANTS[0].name,
    ledgerFilter: 'all', ledgerAll: false, ledgerLimit: 20,
    busy: false, freshIds: new Set(), justSwitched: false
  };

  const ui = {};
  [
    'xyCard', 'xyCardStatus', 'xyCardNo', 'xyCardName', 'xyCardBal', 'xyWallet', 'xyStats', 'xyTabs',
    'xyPaneRecharge', 'xyPaneSpend', 'xyPaneLost', 'xyAmtChipsRecharge', 'xyAmtChipsSpend',
    'xyRechargeInput', 'xyRechargeMethod', 'xyRechargeBtn', 'xyMerchants', 'xySpendInput', 'xySpendBtn',
    'xyLostText', 'xyLostBtn', 'xyMsg', 'xyLedgerList', 'xyLedgerFilters', 'xyScopeBtn', 'xyLedgerCount', 'xyMore', 'xyLedgerEmpty',
    'xyDirtyCount', 'xyChangesEmpty', 'xyChanges', 'xyUndoBtn', 'xyResetBtn',
    'xySaveHint', 'xySaveBtn', 'xyDownloadBtn', 'xySampleBtn', 'xySourceNote',
    'xyDock', 'xyDockCount', 'xyDockUndo', 'xyDockSave',
    'xyConnectBtn', 'xyConnectBtn2', 'xyPickDir', 'xyPickData', 'xyPickLedger', 'xyInputData', 'xyInputLedger',
    'xyDrop', 'xyFileData', 'xyFileLedger', 'xyFileMsg', 'xyRechargeBtn', 'xySpendBtn', 'xyLostBtn'
  ].forEach((id) => { ui[id] = document.getElementById(id); });
  ui.connect = document.getElementById('xy-connect');
  ui.console = document.getElementById('xy-console');

  /* ---------- 小工具 ---------- */
  const ledgerAsc = (a, b) => a.ShiJian.localeCompare(b.ShiJian) || a.LiuShuiHao - b.LiuShuiHao;
  const ledgerDesc = (a, b) => b.ShiJian.localeCompare(a.ShiJian) || b.LiuShuiHao - a.LiuShuiHao;
  const currentDate = () => C.dateKey(new Date());
  const nowMinute = () => { const d = new Date(); return C.dateKey(d) + ' ' + C.timeKey(d); };
  const hasWriteHandles = () => !!(state.dataHandle && state.ledgerHandle);
  const sourceMode = () => (state.isSample ? 'sample' : (hasWriteHandles() ? 'fs' : 'input'));
  const userMap = () => new Map(state.users.map((u) => [u.id, u]));
  const selectedCard = () => state.cards.find((c) => c.cardNo === state.selectedCard) || null;
  const userForCard = (card) => (card ? state.users.find((u) => u.id === card.userId) || null : null);

  let toastTimer = 0;
  function toast(text, kind) {
    if (!ui.xyMsg) return;
    ui.xyMsg.textContent = text || '';
    ui.xyMsg.className = 'xy-msg' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    if (text && kind !== 'error') toastTimer = setTimeout(() => { if (ui.xyMsg.textContent === text) ui.xyMsg.textContent = ''; }, 4500);
  }
  function setFileMsg(text, kind) {
    if (!ui.xyFileMsg) return;
    ui.xyFileMsg.textContent = text || '';
    ui.xyFileMsg.className = 'xy-filemsg' + (kind ? ' ' + kind : '');
  }

  /* ---------- 快照 / 撤销 ---------- */
  function snapCore() {
    return {
      cards: state.cards.map((c) => ({ ...c })),
      ledger: state.ledger.map((r) => ({ ...r })),
      nextId: state.nextId,
      changes: state.changes.slice()
    };
  }
  function applySnap(snap) {
    state.cards = snap.cards.map((c) => ({ ...c }));
    state.ledger = snap.ledger.map((r) => ({ ...r }));
    state.nextId = snap.nextId;
    state.changes = snap.changes.slice();
    state.dirty = state.changes.length > 0;
  }
  function snapshotBaseline() {
    state.baseline = {
      cards: state.cards.map((c) => ({ ...c })),
      ledger: state.ledger.map((r) => ({ ...r })),
      nextId: state.nextId
    };
    state.changes = [];
    state.undoStack = [];
    state.dirty = false;
    state.freshIds.clear();
  }
  function pushUndo() {
    state.undoStack.push(snapCore());
    if (state.undoStack.length > 40) state.undoStack.shift();
  }
  function addChange(text) { state.changes.push(text); state.dirty = true; }

  /* ---------- 金额滚动 ---------- */
  function tweenMoney(el, from, to, dur) {
    if (reduced || !isFinite(from) || from === to) { el.textContent = money(to); return; }
    const start = performance.now();
    const total = dur || 480;
    function step(now) {
      const p = Math.min(1, (now - start) / total);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = money(Math.round(from + (to - from) * e));
      if (p < 1) requestAnimationFrame(step); else el.textContent = money(to);
    }
    requestAnimationFrame(step);
  }

  function flashCard() {
    if (reduced || !ui.xyCard || !ui.xyCard.animate) return;
    try {
      ui.xyCard.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    } catch (e) {}
  }
  function swapCardAnim() {
    if (reduced || !ui.xyCard || !ui.xyCard.animate) return;
    try {
      ui.xyCard.animate([
        { opacity: 1, transform: 'none', offset: 0 },
        { opacity: 0, transform: 'translateY(8px) scale(.985)', offset: 0.42 },
        { opacity: 0, transform: 'translateY(-8px) scale(.985)', offset: 0.5 },
        { opacity: 1, transform: 'none', offset: 1 }
      ], { duration: 520, easing: 'cubic-bezier(.3,.7,.2,1)' });
    } catch (e) {}
  }

  /* ---------- 渲染 ---------- */
  function renderWallet() {
    if (!ui.xyWallet) return;
    const users = userMap();
    ui.xyWallet.innerHTML = state.cards.map((c) => {
      const u = users.get(c.userId);
      const on = c.cardNo === state.selectedCard;
      return '<button type="button" class="xy-wallet-chip' + (on ? ' on' : '') + '" data-card="' + esc(c.cardNo) + '" aria-pressed="' + on + '">' +
        '<i>' + esc((u && u.name ? u.name : '?').slice(0, 1)) + '</i><span>' + esc(u ? u.name : '未知用户') + '</span>' +
        (c.status === 2 ? '<em>挂失</em>' : '') + '</button>';
    }).join('');
  }

  function renderMainCard() {
    if (!ui.xyCard) return;
    const card = selectedCard();
    const user = userForCard(card);
    if (!card) {
      ui.xyCard.classList.add('is-empty');
      ui.xyCard.classList.remove('is-lost');
      ui.xyCardStatus.textContent = '未选卡';
      ui.xyCardNo.textContent = '— — — —';
      ui.xyCardName.textContent = '—';
      ui.xyCardBal.textContent = '¥ 0.00';
      ui.xyCardBal.removeAttribute('data-cents');
      return;
    }
    ui.xyCard.classList.remove('is-empty');
    ui.xyCard.classList.toggle('is-lost', card.status === 2);
    ui.xyCardStatus.textContent = C.STATUS_NAMES[card.status] || '—';
    ui.xyCardNo.textContent = String(card.cardNo).replace(/(.{4})/g, '$1 ').trim();
    ui.xyCardName.textContent = user ? user.name : '未知用户';
    const prevRaw = ui.xyCardBal.dataset.cents;
    const prev = prevRaw == null ? NaN : Number(prevRaw);
    if (state.justSwitched || !isFinite(prev) || prev === card.balance) {
      ui.xyCardBal.textContent = money(card.balance);
    } else {
      tweenMoney(ui.xyCardBal, prev, card.balance);
    }
    ui.xyCardBal.dataset.cents = String(card.balance);
    state.justSwitched = false;
  }

  function renderStats() {
    if (!ui.xyStats) return;
    const card = selectedCard();
    if (!card) { ui.xyStats.innerHTML = ''; return; }
    const today = currentDate();
    const mine = state.ledger.filter((r) => r.KaHao === card.cardNo);
    const todayRows = mine.filter((r) => r.ShiJian.startsWith(today));
    const spend = todayRows.filter((r) => r.LeiXing === 'XiaoFei');
    const income = todayRows.filter((r) => r.LeiXing === 'ChongZhi');
    const sum = (arr) => arr.reduce((s, r) => s + r.JinEFen, 0);
    ui.xyStats.innerHTML =
      '<div class="xy-stat"><small>今日消费</small><b>' + money(sum(spend)) + '</b><span>' + spend.length + ' 笔</span></div>' +
      '<div class="xy-stat"><small>今日充值</small><b>' + money(sum(income)) + '</b><span>' + income.length + ' 笔</span></div>' +
      '<div class="xy-stat"><small>本卡流水</small><b>' + (state.ledgerLoaded ? mine.length + ' 笔' : '—') + '</b><span>充值 + 消费</span></div>';
  }

  function renderTabs() {
    $$('button', ui.xyTabs).forEach((btn) => {
      const on = btn.dataset.tab === state.tab;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-selected', String(on));
    });
    ui.xyPaneRecharge.hidden = state.tab !== 'recharge';
    ui.xyPaneSpend.hidden = state.tab !== 'spend';
    ui.xyPaneLost.hidden = state.tab !== 'lost';
    $$('.xy-merchant', ui.xyMerchants).forEach((b) => b.classList.toggle('on', b.dataset.merchant === state.merchant));
  }

  function renderOps() {
    renderTabs();
    const card = selectedCard();
    const lost = !!card && card.status === 2;
    ui.xyLostText.textContent = lost
      ? '这张卡当前是「已挂失」状态，不能充值或消费。解挂后可以继续使用，余额不受影响。'
      : '挂失后这张卡将不能充值和消费，余额会被冻结；之后可以随时解挂恢复。';
    ui.xyLostBtn.textContent = lost ? '恢复使用（解挂）' : '设为挂失';
    const canOp = !!card && state.ledgerLoaded && !state.busy;
    ui.xyRechargeBtn.disabled = !canOp || lost;
    ui.xySpendBtn.disabled = !canOp || lost;
    ui.xyLostBtn.disabled = !canOp;
  }

  function renderChanges() {
    const n = state.changes.length;
    ui.xyDirtyCount.textContent = n ? '● ' + n + ' 项改动待保存' : '没有未保存的改动';
    ui.xyDirtyCount.classList.toggle('on', n > 0);
    ui.xyDock.hidden = !n;
    ui.xyDockCount.textContent = '● ' + n + ' 项改动待保存';
    ui.xyChangesEmpty.hidden = n > 0;
    ui.xyChanges.innerHTML = state.changes.slice().reverse().map((t) => '<li><i></i><span>' + esc(t) + '</span></li>').join('');
    ui.xyUndoBtn.disabled = !state.undoStack.length || state.busy;
    ui.xyResetBtn.disabled = !state.dirty || state.busy;
    ui.xyDockUndo.disabled = !state.undoStack.length || state.busy;
    document.body.classList.toggle('has-dock', n > 0);
  }

  function renderLedger() {
    if (!ui.xyLedgerList) return;
    const all = state.ledgerAll;
    ui.xyScopeBtn.textContent = all ? '只看当前卡' : '看全部账户';
    ui.xyScopeBtn.classList.toggle('on', all);
    ui.xyScopeBtn.setAttribute('aria-pressed', String(all));
    if (!state.ledgerLoaded) {
      ui.xyLedgerCount.textContent = '尚未连接 liushui.json';
      ui.xyLedgerList.innerHTML = '';
      ui.xyLedgerEmpty.hidden = false;
      ui.xyLedgerEmpty.textContent = '连接 liushui.json 后，这里会显示每一笔充值和消费。';
      ui.xyMore.hidden = true;
      return;
    }
    const users = userMap();
    const cardNo = state.selectedCard;
    const filtered = state.ledger.filter((r) => {
      if (!all && r.KaHao !== cardNo) return false;
      if (state.ledgerFilter !== 'all' && r.LeiXing !== state.ledgerFilter) return false;
      return true;
    }).sort(ledgerDesc);
    const visible = filtered.slice(0, state.ledgerLimit);
    ui.xyLedgerCount.textContent = '共 ' + state.ledger.length + ' 笔 · ' + (all ? '全部账户' : '当前卡') + (state.ledgerFilter !== 'all' ? ' · 已筛选' : '');
    ui.xyLedgerEmpty.hidden = visible.length > 0;
    ui.xyLedgerEmpty.textContent = state.ledger.length
      ? '没有符合条件的流水，换个筛选试试。'
      : '还没有流水。办理第一笔充值或消费后，记录会出现在这里。';
    ui.xyMore.hidden = filtered.length <= state.ledgerLimit;
    ui.xyLedgerList.innerHTML = visible.map((row) => {
      const plus = row.LeiXing === 'ChongZhi';
      const u = users.get(row.YongHuBianHao);
      const fresh = state.freshIds.has(row.LiuShuiHao);
      const who = u ? u.name : '未知用户';
      return '<li class="xy-row' + (fresh ? ' fresh' : '') + '">' +
        '<span class="xy-row-ico ' + (plus ? 'plus' : 'minus') + '" aria-hidden="true">' + (plus ? '＋' : '−') + '</span>' +
        '<div class="xy-row-main"><b>' + esc(row.ShangHu || (plus ? '充值' : '消费')) + '</b>' +
        '<span>' + esc(row.ShiJian.slice(5)) + (all ? ' · ' + esc(who) : '') + (fresh ? ' · 待保存' : '') + '</span></div>' +
        '<div class="xy-row-amt"><b class="' + (plus ? 'plus' : 'minus') + '">' + (plus ? '+' : '−') + '¥' + C.yuan(row.JinEFen) + '</b>' +
        '<span>余额 ¥' + C.yuan(row.YuEFen) + '</span></div></li>';
    }).join('');
    state.freshIds.clear();
  }

  function renderSourceNote() {
    if (!ui.xySourceNote) return;
    if (state.isSample) {
      ui.xySourceNote.textContent = '示例数据 · ' + state.users.length + ' 位用户 / ' + state.cards.length + ' 张卡 / ' + state.ledger.length + ' 笔流水 · 改动只存在内存里，不碰任何真实文件。';
    } else if (state.dataLoaded && state.ledgerLoaded) {
      ui.xySourceNote.textContent = sourceMode() === 'fs'
        ? '已连接真实文件' + (state.dirHandle ? '「' + state.dirHandle.name + '」' : '') + ' · 保存时会写回原文件。'
        : '已读入真实文件（只读连接）· 保存时会改为下载修改后的副本。';
    } else if (state.dataLoaded || state.ledgerLoaded) {
      ui.xySourceNote.textContent = '真实文件已读入一部分：' + (state.dataLoaded ? '还差 liushui.json 才能办理业务。' : '还差 data.dat 才能显示卡片。');
    } else {
      ui.xySourceNote.textContent = '还没有可用的数据，载入示例或连接真实文件吧。';
    }
  }

  function renderFileChips() {
    const fill = (el, loaded, name, meta) => {
      if (!el) return;
      el.classList.toggle('ok', !!loaded);
      const b = el.querySelector('b');
      const s = el.querySelector('span');
      if (b) b.textContent = name;
      if (s) s.textContent = meta;
    };
    if (state.isSample) {
      fill(ui.xyFileData, true, '示例 data.dat', '示例数据 · 不碰真实文件');
      fill(ui.xyFileLedger, true, '示例 liushui.json', '示例数据 · 不碰真实文件');
      return;
    }
    const note = sourceMode() === 'fs' ? '可直接写回原文件' : '只读连接 · 保存时下载副本';
    fill(ui.xyFileData, state.dataLoaded, state.fileNameData || 'data.dat', state.dataLoaded ? note : '尚未连接');
    fill(ui.xyFileLedger, state.ledgerLoaded, state.fileNameLedger || 'liushui.json', state.ledgerLoaded ? note : '尚未连接');
  }

  function updateActions() {
    const canWrite = hasWriteHandles();
    const saveDisabled = !state.dirty || state.busy || !state.dataLoaded || !state.ledgerLoaded;
    if (ui.xySaveBtn) {
      ui.xySaveBtn.hidden = !canWrite;
      ui.xySaveBtn.disabled = saveDisabled;
      ui.xySaveBtn.textContent = state.busy ? '正在处理…' : '保存到我的文件';
    }
    if (ui.xyDockSave) {
      ui.xyDockSave.disabled = saveDisabled;
      ui.xyDockSave.textContent = state.busy ? '处理中…' : (canWrite ? '保存' : '下载副本');
    }
    if (ui.xyDownloadBtn) ui.xyDownloadBtn.disabled = state.busy || !state.dataLoaded;
    if (ui.xySaveHint) {
      ui.xySaveHint.textContent = canWrite
        ? '已连接真实文件：保存会把两个文件写回原处（写回前先关闭本机服务）。也可以再下载一份副本。'
        : (state.isSample
          ? '示例数据只存在这个页面的内存里；下载副本不会改动你的任何文件。'
          : '当前是只读连接：保存会改为下载修改后的副本，用它替换原文件即可。');
    }
  }

  function renderAll() {
    renderWallet();
    renderMainCard();
    renderStats();
    renderOps();
    renderChanges();
    renderLedger();
    renderSourceNote();
    renderFileChips();
    updateActions();
    if (!state.ledgerLoaded) toast('请先在下方连接 liushui.json，才能办理并记录流水。', 'info');
  }

  /* ---------- 载入示例 ---------- */
  function clearSlots() {
    state.users = []; state.cards = []; state.ledger = []; state.nextId = 1;
    state.rawData = null; state.rawLedgerText = '';
    state.dataLoaded = false; state.ledgerLoaded = false;
    state.dataHandle = null; state.ledgerHandle = null; state.dirHandle = null;
    state.fileNameData = ''; state.fileNameLedger = '';
    state.isSample = false; state.baseline = null;
    state.changes = []; state.undoStack = []; state.dirty = false;
    state.selectedCard = ''; state.freshIds.clear();
    state.ledgerFilter = 'all'; state.ledgerAll = false; state.ledgerLimit = 20;
  }

  function confirmSwitch() {
    if (!state.dirty) return true;
    return window.confirm('当前有 ' + state.changes.length + ' 项未保存的改动，继续会丢弃它们（不会影响真实文件）。');
  }

  function loadSample(silent) {
    if (!silent && !confirmSwitch()) return;
    clearSlots();
    const sample = C.buildSampleData(new Date());
    state.users = sample.users;
    state.cards = sample.cards;
    state.ledger = sample.list;
    state.nextId = sample.nextId;
    state.rawData = new Uint8Array(sample.rawData);
    state.rawLedgerText = C.serializeLedger(sample.nextId, sample.list);
    state.dataLoaded = true; state.ledgerLoaded = true; state.isSample = true;
    state.fileNameData = '示例 data.dat'; state.fileNameLedger = '示例 liushui.json';
    state.selectedCard = state.cards[0] ? state.cards[0].cardNo : '';
    state.tab = 'recharge'; state.justSwitched = true;
    state.merchant = MERCHANTS[0].name;
    ui.xyRechargeInput.value = '50';
    ui.xySpendInput.value = '10';
    $$('.xy-amt-chips button').forEach((b) => b.classList.toggle('on', b.dataset.amt === (b.parentElement === ui.xyAmtChipsRecharge ? '50' : '10')));
    snapshotBaseline();
    renderAll();
    setFileMsg('已载入示例数据（' + sample.users.length + ' 位用户 / ' + sample.cards.length + ' 张卡 / ' + sample.list.length + ' 笔流水，含今天）。修改只留在内存里，可下载副本。', 'ok');
    if (!silent) toast('回到示例数据啦，点一张卡开始体验。', 'ok');
  }

  /* ---------- 业务操作 ---------- */
  function parseAmount(raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(text)) throw new Error('金额格式不正确：请输入最多两位小数的金额，例如 12.50。');
    const parts = text.split('.');
    const cents = Number(parts[0]) * 100 + Number((parts[1] || '').padEnd(2, '0'));
    if (!Number.isInteger(cents) || cents <= 0) throw new Error('金额必须大于 0.00 元。');
    if (cents > C.MAX_AMOUNT) throw new Error('单笔金额不能超过 10000.00 元。');
    return cents;
  }
  function clearChipSel(wrap) { $$('button', wrap).forEach((x) => x.classList.remove('on')); }

  function doRecharge() {
    if (state.busy) return;
    const card = selectedCard(), user = userForCard(card);
    if (!card || !user) { toast('请先选一张校园卡。', 'error'); return; }
    if (!state.ledgerLoaded) { toast('请先连接 liushui.json，才能记流水。', 'error'); return; }
    let cents;
    try { cents = parseAmount(ui.xyRechargeInput.value); } catch (err) { toast(err.message, 'error'); return; }
    if (card.status === 2) { toast('这张卡已挂失，先解挂再充值。', 'error'); return; }
    if (card.balance + cents > C.MAX_BALANCE) { toast('充值后余额会超过上限 10000.00 元。', 'error'); return; }
    pushUndo();
    const method = ui.xyRechargeMethod.value || '微信支付';
    card.balance += cents;
    const entry = {
      LiuShuiHao: state.nextId++, KaHao: card.cardNo, YongHuBianHao: card.userId, LeiXing: 'ChongZhi',
      JinEFen: cents, ShangHu: method, FenLei: '充值', ShiJian: nowMinute(), YuEFen: card.balance
    };
    state.ledger.push(entry);
    state.ledger.sort(ledgerAsc);
    state.freshIds.add(entry.LiuShuiHao);
    addChange('充值 · ' + user.name + ' · +' + money(cents) + '（' + method + '）');
    ui.xyRechargeInput.value = '';
    clearChipSel(ui.xyAmtChipsRecharge);
    renderAll();
    flashCard();
    toast('充值到账 +' + money(cents) + '，已记进流水（待保存）。', 'ok');
  }

  function doSpend() {
    if (state.busy) return;
    const card = selectedCard(), user = userForCard(card);
    if (!card || !user) { toast('请先选一张校园卡。', 'error'); return; }
    if (!state.ledgerLoaded) { toast('请先连接 liushui.json，才能记流水。', 'error'); return; }
    if (card.status === 2) { toast('这张卡已挂失，不能消费。', 'error'); return; }
    let cents;
    try { cents = parseAmount(ui.xySpendInput.value); } catch (err) { toast(err.message, 'error'); return; }
    if (cents > card.balance) { toast('余额不足：当前 ' + money(card.balance) + '，本次需要 ' + money(cents) + '。', 'error'); return; }
    const m = MERCHANTS.find((x) => x.name === state.merchant) || MERCHANTS[0];
    pushUndo();
    card.balance -= cents;
    const entry = {
      LiuShuiHao: state.nextId++, KaHao: card.cardNo, YongHuBianHao: card.userId, LeiXing: 'XiaoFei',
      JinEFen: cents, ShangHu: m.name, FenLei: m.cat, ShiJian: nowMinute(), YuEFen: card.balance
    };
    state.ledger.push(entry);
    state.ledger.sort(ledgerAsc);
    state.freshIds.add(entry.LiuShuiHao);
    addChange('消费 · ' + user.name + ' · −' + money(cents) + '（' + m.name + ' / ' + m.cat + '）');
    ui.xySpendInput.value = '';
    clearChipSel(ui.xyAmtChipsSpend);
    renderAll();
    flashCard();
    toast('已记录消费 −' + money(cents) + '，在「' + m.name + '」。', 'ok');
  }

  function doLost() {
    if (state.busy) return;
    const card = selectedCard(), user = userForCard(card);
    if (!card || !user) { toast('请先选一张校园卡。', 'error'); return; }
    if (!state.ledgerLoaded) { toast('请先连接 liushui.json，才能办理业务。', 'error'); return; }
    pushUndo();
    const next = card.status === 2 ? 1 : 2;
    card.status = next;
    addChange((next === 2 ? '挂失' : '解挂') + ' · ' + user.name + ' · ' + card.cardNo);
    renderAll();
    flashCard();
    toast(next === 2 ? '已把 ' + user.name + ' 的卡设为挂失（待保存）。' : '已恢复 ' + user.name + ' 的卡（待保存）。', 'ok');
  }

  function undoOne() {
    if (state.busy || !state.undoStack.length) return;
    const snap = state.undoStack.pop();
    applySnap(snap);
    state.justSwitched = true;
    renderAll();
    toast('已撤销上一步。', 'info');
  }

  function discardAll() {
    if (state.busy || !state.dirty || !state.baseline) return;
    applySnap({ cards: state.baseline.cards, ledger: state.baseline.ledger, nextId: state.baseline.nextId, changes: [] });
    state.undoStack = [];
    state.dirty = false;
    state.justSwitched = true;
    renderAll();
    toast('已还原到载入时的数据。', 'info');
  }

  /* ---------- 选择与切换 ---------- */
  function selectCard(cardNo) {
    if (state.selectedCard === cardNo) return;
    if (!state.cards.some((c) => c.cardNo === cardNo)) return;
    state.selectedCard = cardNo;
    state.justSwitched = true;
    state.ledgerLimit = 20;
    swapCardAnim();
    renderAll();
  }
  function selectTab(tab) {
    if (state.tab === tab) return;
    state.tab = tab;
    renderOps();
  }

  /* ---------- 真实文件：读取 ---------- */
  function afterRealLoad(message) {
    state.isSample = false;
    state.ledgerFilter = 'all'; state.ledgerAll = false; state.ledgerLimit = 20;
    if (!state.selectedCard || !state.cards.some((c) => c.cardNo === state.selectedCard)) {
      state.selectedCard = state.cards[0] ? state.cards[0].cardNo : '';
    }
    state.justSwitched = true;
    snapshotBaseline();
    renderAll();
    setFileMsg(message, 'ok');
    if (ui.console) { try { ui.console.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }
  }

  async function openDirectory() {
    if (!dirSupported) { toast('当前浏览器不支持选文件夹，请用「单独选文件」或拖入两个文件。', 'error'); return; }
    let dir, dh, lh, df, lf;
    try {
      dir = await window.showDirectoryPicker({ id: 'xingyun-web', mode: 'readwrite' });
      dh = await dir.getFileHandle('data.dat');
      lh = await dir.getFileHandle('liushui.json');
      df = await dh.getFile();
      lf = await lh.getFile();
    } catch (err) {
      if (err && err.name === 'AbortError') { setFileMsg('已取消选择。', ''); return; }
      setFileMsg('没有读到 data.dat 和 liushui.json：请选择「演示系统/Web界面版」这个文件夹。' + (err && err.message ? '（' + err.message + '）' : ''), 'error');
      return;
    }
    let dataBuf, dataParsed, ledgerText, ledgerParsed;
    try {
      dataBuf = await df.arrayBuffer();
      dataParsed = C.parseData(dataBuf);
      ledgerText = await lf.text();
      ledgerParsed = C.parseLedger(ledgerText);
    } catch (err) { setFileMsg('文件夹里的文件读不了：' + (err.message || err), 'error'); return; }
    if (!confirmSwitch()) { setFileMsg('已取消载入，未保存的改动还在。', ''); return; }
    clearSlots();
    state.users = dataParsed.users; state.cards = dataParsed.cards;
    state.rawData = new Uint8Array(dataBuf); state.dataLoaded = true;
    state.fileNameData = df.name; state.dataHandle = dh;
    state.ledger = ledgerParsed.list; state.nextId = ledgerParsed.nextId;
    state.rawLedgerText = ledgerText; state.ledgerLoaded = true;
    state.fileNameLedger = lf.name; state.ledgerHandle = lh; state.dirHandle = dir;
    afterRealLoad('已连接文件夹「' + dir.name + '」：data.dat（' + dataParsed.users.length + ' 位用户 / ' + dataParsed.cards.length + ' 张卡）与 liushui.json（' + ledgerParsed.list.length + ' 笔流水）都已读入，可直接写回。');
  }

  async function loadSingle(kind, file, handle) {
    let parsed, buffer = null, text = '';
    try {
      if (kind === 'data') { buffer = await file.arrayBuffer(); parsed = C.parseData(buffer); }
      else { text = await file.text(); parsed = C.parseLedger(text); }
    } catch (err) { setFileMsg(err.message || String(err), 'error'); return false; }
    if (!confirmSwitch()) { setFileMsg('已取消载入，未保存的改动还在。', ''); return false; }
    if (state.isSample) clearSlots();
    if (kind === 'data') {
      if (state.dataLoaded) {
        /* 换了一份 data.dat：旧流水可能不配套，一起清掉，避免错配。 */
        state.ledger = []; state.ledgerLoaded = false; state.ledgerHandle = null; state.rawLedgerText = ''; state.fileNameLedger = '';
      }
      state.users = parsed.users; state.cards = parsed.cards;
      state.rawData = new Uint8Array(buffer); state.dataLoaded = true;
      state.fileNameData = file.name || 'data.dat';
      state.dataHandle = handle || null; state.dirHandle = null;
      if (!state.cards.some((c) => c.cardNo === state.selectedCard)) state.selectedCard = state.cards[0] ? state.cards[0].cardNo : '';
      snapshotBaseline();
      renderAll();
      if (state.ledgerLoaded) {
        setFileMsg('已读入 data.dat（' + parsed.users.length + ' 位用户 / ' + parsed.cards.length + ' 张卡）。两份文件都已连接，可以开始办理业务。', 'ok');
      } else {
        setFileMsg('已读入 data.dat（' + parsed.users.length + ' 位用户 / ' + parsed.cards.length + ' 张卡）。再连接 liushui.json 就能办理业务。', '');
      }
    } else {
      state.ledger = parsed.list; state.nextId = parsed.nextId;
      state.rawLedgerText = text; state.ledgerLoaded = true;
      state.fileNameLedger = file.name || 'liushui.json';
      state.ledgerHandle = handle || null; state.dirHandle = null;
      snapshotBaseline();
      renderAll();
      if (state.dataLoaded) {
        setFileMsg('已读入 liushui.json（' + parsed.list.length + ' 笔流水）。两份文件都已连接，可以开始办理业务。', 'ok');
      } else {
        setFileMsg('已读入 liushui.json（' + parsed.list.length + ' 笔流水）。再连接 data.dat 就能显示卡片。', '');
      }
    }
    return true;
  }

  async function openSingle(kind) {
    if (!fileSupported) { (kind === 'data' ? ui.xyInputData : ui.xyInputLedger).click(); return; }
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
      setFileMsg('没能打开文件：' + (err && err.message ? err.message : err), 'error');
    }
  }

  async function handleInputChange(kind) {
    const input = kind === 'data' ? ui.xyInputData : ui.xyInputLedger;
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
    if (!dataFile && !ledgerFile) { setFileMsg('没有找到 data.dat 或 liushui.json，请把这两个文件一起拖进来。', 'error'); return; }
    if (dataFile && ledgerFile) {
      let dataBuf, dataParsed, ledgerText, ledgerParsed;
      try {
        dataBuf = await dataFile.arrayBuffer(); dataParsed = C.parseData(dataBuf);
        ledgerText = await ledgerFile.text(); ledgerParsed = C.parseLedger(ledgerText);
      } catch (err) { setFileMsg(err.message || String(err), 'error'); return; }
      if (!confirmSwitch()) return;
      clearSlots();
      state.users = dataParsed.users; state.cards = dataParsed.cards;
      state.rawData = new Uint8Array(dataBuf); state.dataLoaded = true; state.fileNameData = dataFile.name;
      state.ledger = ledgerParsed.list; state.nextId = ledgerParsed.nextId;
      state.rawLedgerText = ledgerText; state.ledgerLoaded = true; state.fileNameLedger = ledgerFile.name;
      afterRealLoad('已读入两个文件（拖拽方式 · 只读）：可查看和修改，保存时会下载修改后的副本。');
      return;
    }
    if (dataFile) await loadSingle('data', dataFile, null);
    if (ledgerFile) await loadSingle('ledger', ledgerFile, null);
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
    if (!state.dataLoaded) { setFileMsg('还没有可下载的 data.dat。', 'error'); return; }
    let bytes, text;
    try {
      bytes = C.patchDataBytes(state.rawData, state.cards);
      text = state.ledgerLoaded ? C.serializeLedger(state.nextId, state.ledger) : '';
    } catch (err) { setFileMsg('生成副本失败：' + (err.message || err), 'error'); return; }
    downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), 'data.dat');
    if (state.ledgerLoaded) setTimeout(() => downloadBlob(new Blob([text], { type: 'application/json' }), 'liushui.json'), 350);
    toast('已开始下载 data.dat' + (state.ledgerLoaded ? ' 与 liushui.json' : '') + ' 副本。如浏览器拦截了第二个文件，再点一次即可。', 'ok');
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
    try { await writer.write(data); await writer.close(); }
    catch (err) { try { await writer.abort(); } catch (e) {} throw err; }
  }

  async function saveFiles() {
    if (state.busy) return;
    if (!state.dirty) { toast('没有需要保存的修改。', 'info'); return; }
    if (!state.dataLoaded || !state.ledgerLoaded) { setFileMsg('需要同时连接 data.dat 与 liushui.json 才能保存。', 'error'); return; }
    if (!hasWriteHandles()) {
      downloadCopies();
      setFileMsg('当前没有可写回的文件句柄，已改为下载副本；请用下载的文件替换原文件（先关掉本地服务）。', 'info');
      return;
    }
    if (!window.confirm('将把修改写回 data.dat 和 liushui.json。\n\n写回前请确认本地服务已经关闭，避免服务内存里的旧数据覆盖本次修改。继续吗？')) return;

    let newBytes, newText;
    try {
      newBytes = C.patchDataBytes(state.rawData, state.cards);
      newText = C.serializeLedger(state.nextId, state.ledger);
      C.parseData(newBytes);
      C.parseLedger(newText);
    } catch (err) { setFileMsg('保存前校验失败：' + (err.message || err), 'error'); return; }

    state.busy = true;
    updateActions();
    renderOps();
    setFileMsg('正在写回 data.dat 与 liushui.json……', '');
    const prevBytes = state.rawData ? state.rawData.slice() : null;
    const prevLedgerText = state.rawLedgerText || '';
    let wroteData = false, wroteLedger = false, rollbackFailed = false;
    try {
      await ensureWritePermission(state.dataHandle);
      await ensureWritePermission(state.ledgerHandle);
      await writeHandle(state.dataHandle, newBytes); wroteData = true;
      await writeHandle(state.ledgerHandle, newText); wroteLedger = true;

      state.rawData = new Uint8Array(newBytes);
      state.rawLedgerText = newText;
      state.busy = false;
      snapshotBaseline();
      renderAll();
      setFileMsg('已写回 data.dat 与 liushui.json。请重新运行 QiDong.bat 查看；如果本地服务还开着，它内存里的旧数据可能覆盖本次修改。', 'ok');
      toast('保存成功，两个文件都已更新。', 'ok');
    } catch (err) {
      if (wroteLedger && prevLedgerText) { try { await writeHandle(state.ledgerHandle, prevLedgerText); } catch (e) { rollbackFailed = true; } }
      if (wroteData && prevBytes) { try { await writeHandle(state.dataHandle, prevBytes); } catch (e) { rollbackFailed = true; } }
      state.busy = false;
      renderAll();
      setFileMsg('写入失败：' + (err && err.message ? err.message : err) + (rollbackFailed ? '。自动回滚没有完全成功，请立刻用「下载修改后的文件」手动恢复原文件。' : '。已尝试恢复原文件；页面里的修改仍在，可以重试或下载副本。'), 'error');
    }
  }

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    ui.xyWallet.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-card]');
      if (btn) selectCard(btn.dataset.card);
    });
    ui.xyTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tab]');
      if (btn) selectTab(btn.dataset.tab);
    });

    [['xyAmtChipsRecharge', 'xyRechargeInput'], ['xyAmtChipsSpend', 'xySpendInput']].forEach(([chipsId, inputId]) => {
      const wrap = ui[chipsId], input = ui[inputId];
      wrap.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-amt]');
        if (!btn) return;
        $$('button', wrap).forEach((x) => x.classList.toggle('on', x === btn));
        input.value = btn.dataset.amt;
      });
      input.addEventListener('input', () => clearChipSel(wrap));
    });

    ui.xyMerchants.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-merchant]');
      if (!btn) return;
      state.merchant = btn.dataset.merchant;
      $$('.xy-merchant', ui.xyMerchants).forEach((x) => x.classList.toggle('on', x === btn));
    });

    ui.xyRechargeBtn.addEventListener('click', doRecharge);
    ui.xySpendBtn.addEventListener('click', doSpend);
    ui.xyLostBtn.addEventListener('click', doLost);

    ui.xyLedgerFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      state.ledgerFilter = btn.dataset.filter;
      $$('button', ui.xyLedgerFilters).forEach((x) => x.classList.toggle('on', x === btn));
      state.ledgerLimit = 20;
      renderLedger();
    });
    ui.xyScopeBtn.addEventListener('click', () => {
      state.ledgerAll = !state.ledgerAll;
      state.ledgerLimit = 20;
      renderLedger();
    });
    ui.xyMore.addEventListener('click', () => { state.ledgerLimit += 20; renderLedger(); });

    ui.xyUndoBtn.addEventListener('click', undoOne);
    ui.xyDockUndo.addEventListener('click', undoOne);
    ui.xyResetBtn.addEventListener('click', discardAll);
    ui.xySampleBtn.addEventListener('click', () => loadSample(false));
    ui.xyDownloadBtn.addEventListener('click', downloadCopies);
    ui.xySaveBtn.addEventListener('click', saveFiles);
    ui.xyDockSave.addEventListener('click', saveFiles);

    [ui.xyConnectBtn, ui.xyConnectBtn2].forEach((b) => { if (b) b.addEventListener('click', () => { try { ui.connect.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }); });

    if (!dirSupported && ui.xyPickDir) ui.xyPickDir.hidden = true;
    if (dirSupported) ui.xyPickDir.addEventListener('click', openDirectory);
    ui.xyPickData.addEventListener('click', () => openSingle('data'));
    ui.xyPickLedger.addEventListener('click', () => openSingle('ledger'));
    ui.xyInputData.addEventListener('change', () => handleInputChange('data'));
    ui.xyInputLedger.addEventListener('change', () => handleInputChange('ledger'));

    let dragDepth = 0;
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((type) => {
      ui.xyDrop.addEventListener(type, (e) => {
        e.preventDefault(); e.stopPropagation();
        if (type === 'dragenter') { dragDepth++; ui.xyDrop.classList.add('drag'); }
        if (type === 'dragover') { e.dataTransfer.dropEffect = 'copy'; ui.xyDrop.classList.add('drag'); }
        if (type === 'dragleave') { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) ui.xyDrop.classList.remove('drag'); }
        if (type === 'drop') { dragDepth = 0; ui.xyDrop.classList.remove('drag'); handleDrop(e.dataTransfer ? e.dataTransfer.files : []); }
      });
    });
    window.addEventListener('dragover', (e) => { e.preventDefault(); });
    window.addEventListener('drop', (e) => { e.preventDefault(); });

    window.addEventListener('beforeunload', (e) => {
      if (!state.dirty) return;
      e.preventDefault();
      e.returnValue = '';
    });
  }

  function renderMerchants() {
    ui.xyMerchants.innerHTML = MERCHANTS.map((m) =>
      '<button type="button" class="xy-merchant' + (m.name === state.merchant ? ' on' : '') + '" data-merchant="' + esc(m.name) + '" data-cat="' + esc(m.cat) + '">' +
      '<i style="--tint:' + m.tint + '">' + m.icon + '</i><b>' + esc(m.name) + '</b><small>' + esc(m.cat) + '</small></button>'
    ).join('');
  }

  /* ---------- 启动 ---------- */
  renderMerchants();
  bindEvents();
  loadSample(true);

  /* 供本地测试读取；不触发任何网络或文件操作。 */
  window.XingYunWorkbench = { state, core: C };
})();
