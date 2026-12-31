/* 项目详情页共享脚本：字体加载 / 主题切换 / 两个交互小演示 */
(() => {
  'use strict';
  const root = document.documentElement;

  /* ---------- 字体（与主页同一份 base64 字体包） ---------- */
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  (async function loadFonts() {
    try {
      const res = await fetch('../assets/fonts/fonts-b64.json');
      if (!res.ok) return;
      const map = await res.json();
      const list = [
        ['DM Sans', map['dm-sans.woff2'], { weight: '100 1000', style: 'normal' }],
        ['Caveat', map['caveat-700-subset.ttf'], { weight: '700', style: 'normal' }]
      ];
      for (const [family, b64, desc] of list) {
        if (!b64) continue;
        const face = new FontFace(family, b64ToBytes(b64), desc);
        await face.load();
        document.fonts.add(face);
      }
    } catch (e) { /* 退回系统字体 */ }
  })();

  /* ---------- 主题切换 ---------- */
  const themeBtn = document.getElementById('themeToggle');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  function paintTheme() {
    const dark = root.dataset.theme === 'dark';
    if (metaTheme) metaTheme.setAttribute('content', dark ? '#121316' : '#faf9f6');
    if (themeBtn) themeBtn.setAttribute('aria-pressed', String(dark));
  }
  paintTheme();
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('xmd-theme', root.dataset.theme); } catch (e) {}
      paintTheme();
    });
  }

  /* ============================================================
     星云校园卡 · 余额演示（纯前端模拟）
     ============================================================ */
  const balEl = document.getElementById('cardBalance');
  const logEl = document.getElementById('cardLog');
  if (balEl) {
    let balance = 100;
    const fmt = (v) => '¥ ' + v.toFixed(2);
    const render = () => { balEl.textContent = fmt(balance); };
    const addLog = (html) => {
      if (!logEl) return;
      const li = document.createElement('li');
      li.innerHTML = html;
      logEl.prepend(li);
      while (logEl.children.length > 8) logEl.removeChild(logEl.lastChild);
    };
    render();
    document.getElementById('topupBtn')?.addEventListener('click', () => {
      balance += 20; render(); addLog('充值 <b>+¥20.00</b> · 余额 ' + fmt(balance));
    });
    document.getElementById('payBtn')?.addEventListener('click', () => {
      if (balance >= 12) { balance -= 12; render(); addLog('消费 <b>−¥12.00</b> · 余额 ' + fmt(balance)); }
      else addLog('余额不足，充值后再试 · 余额 ' + fmt(balance));
    });
    document.getElementById('resetBtn')?.addEventListener('click', () => {
      balance = 100; render(); addLog('已重置演示卡片 · 余额 ' + fmt(balance));
    });
  }

  /* ============================================================
     TTTLs 战前优化 · 界面模拟演示（不会动你的电脑）
     ============================================================ */
  const gbFps = document.getElementById('gbFps');
  if (gbFps) {
    const gbCpu = document.getElementById('gbCpu');
    const gbMem = document.getElementById('gbMem');
    const gbGpu = document.getElementById('gbGpu');
    const gbStatus = document.getElementById('gbStatus');
    const gbRing = document.querySelector('.gb-ring');
    const setPct = (p) => { if (gbRing) gbRing.style.setProperty('--pct', String(p)); };
    const setStatus = (t) => { if (gbStatus) gbStatus.textContent = t; };
    const stats = (cpu, mem, gpu) => {
      if (gbCpu) gbCpu.textContent = cpu + '%';
      if (gbMem) gbMem.textContent = mem + '%';
      if (gbGpu) gbGpu.textContent = gpu + '%';
    };
    setPct(72);

    document.getElementById('gbDry')?.addEventListener('click', () => {
      gbFps.textContent = String(417 + Math.floor(Math.random() * 10 - 5));
      stats(3, 35, 2); setPct(72);
      setStatus('预演完成：扫描到 51 个可清理进程，工作集上限约 2.9 GB（只读扫描，不结束进程）。');
    });
    document.getElementById('gbClear')?.addEventListener('click', () => {
      gbFps.textContent = '425';
      stats(2, 31, 0); setPct(80);
      setStatus('清场完成 · 关闭 2 项 · 可用 10.93 → 10.94 GB · 已切到高性能电源（演示）。');
    });
    document.getElementById('gbLaunch')?.addEventListener('click', () => {
      setStatus('启动器已就绪 —— 点一下「启动游戏」即可进入（演示）。');
    });
    document.getElementById('gbRestore')?.addEventListener('click', () => {
      gbFps.textContent = '417'; stats(4, 35, 2); setPct(72);
      setStatus('已还原到优化前的电源方案（演示）。');
    });
  }
})();
