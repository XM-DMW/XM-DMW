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
     TTTLs 战前优化 · 界面模拟演示（不会动你的电脑）
     读数、仪表盘、进度条都是平滑动画，不再是数字瞬间跳变
     ============================================================ */
  const gbFps = document.getElementById('gbFps');
  if (gbFps) {
    const gbEl = (id) => document.getElementById(id);
    const gbPanel = gbEl('gbPanel');
    const gbCpu = gbEl('gbCpu'), gbMem = gbEl('gbMem'), gbGpu = gbEl('gbGpu');
    const gbStatus = gbEl('gbStatus'), gbChip = gbEl('gbChip');
    const gbRingFill = gbEl('gbRingFill');
    const gbBarCpu = gbEl('gbBarCpu'), gbBarMem = gbEl('gbBarMem'), gbBarGpu = gbEl('gbBarGpu');
    const gbGhostCpu = gbEl('gbGhostCpu'), gbGhostMem = gbEl('gbGhostMem'), gbGhostGpu = gbEl('gbGhostGpu');
    const gbProgress = gbEl('gbProgress'), gbProgressBar = gbEl('gbProgressBar');
    const gbProgressPct = gbEl('gbProgressPct'), gbProgressLabel = gbEl('gbProgressLabel');
    const gbSteps = gbEl('gbSteps');
    const gbButtons = ['gbClear', 'gbDry', 'gbLaunch', 'gbRestore'].map(gbEl).filter(Boolean);
    const reducedGb = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const GB_INITIAL = { cpu: 52, mem: 76, gpu: 4, fps: 417 };
    const GB_OPTIMIZED = { cpu: 3, mem: 27, gpu: 0, fps: 518 };
    const gb = {
      ...GB_INITIAL, progress: 0, busy: false,
      before: { cpu: GB_INITIAL.cpu, mem: GB_INITIAL.mem, gpu: GB_INITIAL.gpu }
    };

    const easeOut = (t) => 1 - Math.pow(1 - t, 3);
    const clamp01 = (t) => Math.max(0, Math.min(1, t));
    const sleepGb = (ms) => new Promise((r) => setTimeout(r, reducedGb ? 0 : ms));
    const gbPct = (fps) => Math.max(0, Math.min(100, fps - 345));

    function paintMeters() {
      if (gbCpu) gbCpu.textContent = Math.round(gb.cpu) + '%';
      if (gbMem) gbMem.textContent = Math.round(gb.mem) + '%';
      if (gbGpu) gbGpu.textContent = Math.round(gb.gpu) + '%';
      gbFps.textContent = String(Math.round(gb.fps));
      if (gbRingFill) gbRingFill.style.strokeDashoffset = String(100 - gbPct(gb.fps));
      if (gbBarCpu) gbBarCpu.style.width = Math.max(0, gb.cpu) + '%';
      if (gbBarMem) gbBarMem.style.width = Math.max(0, gb.mem) + '%';
      if (gbBarGpu) gbBarGpu.style.width = Math.max(0, gb.gpu) + '%';
      const ghost = (el, key) => {
        if (!el) return;
        const drop = Math.max(0, gb.before[key] - gb[key]);
        el.style.left = gb[key] + '%';
        el.style.width = drop + '%';
      };
      ghost(gbGhostCpu, 'cpu'); ghost(gbGhostMem, 'mem'); ghost(gbGhostGpu, 'gpu');
    }

    /* 通用补间：dur 毫秒内把进度 p 从 0 缓动到 1，每帧回调 fn(p) */
    function tween(dur, fn) {
      return new Promise((resolve) => {
        if (reducedGb || dur <= 0) { fn(1); resolve(); return; }
        const t0 = performance.now();
        function frame(now) {
          const p = clamp01((now - t0) / dur);
          fn(easeOut(p));
          if (p < 1) requestAnimationFrame(frame); else resolve();
        }
        requestAnimationFrame(frame);
      });
    }

    function animateMeters(target, dur) {
      const from = { cpu: gb.cpu, mem: gb.mem, gpu: gb.gpu, fps: gb.fps };
      return tween(dur, (p) => {
        gb.cpu = from.cpu + (target.cpu - from.cpu) * p;
        gb.mem = from.mem + (target.mem - from.mem) * p;
        gb.gpu = from.gpu + (target.gpu - from.gpu) * p;
        gb.fps = from.fps + (target.fps - from.fps) * p;
        paintMeters();
      });
    }

    function paintProgress() {
      if (gbProgressBar) gbProgressBar.style.width = gb.progress + '%';
      if (gbProgressPct) gbProgressPct.textContent = Math.round(gb.progress) + '%';
    }
    function progressTo(to, dur, labelFn) {
      const from = gb.progress;
      return tween(dur, (p) => {
        gb.progress = from + (to - from) * p;
        paintProgress();
        if (gbProgressLabel && labelFn) gbProgressLabel.textContent = labelFn(gb.progress);
      });
    }
    function showProgress(label) {
      if (!gbProgress) return;
      gbProgress.hidden = false;
      gb.progress = 0;
      paintProgress();
      if (gbProgressLabel) gbProgressLabel.textContent = label || '';
    }
    const setChip = (text, tone) => { if (gbChip) { gbChip.textContent = text; gbChip.className = 'gb-chip' + (tone ? ' ' + tone : ''); } };
    const setStatus = (text) => { if (gbStatus) gbStatus.textContent = text; };
    function resetSteps() { if (gbSteps) Array.from(gbSteps.children).forEach((li) => li.classList.remove('on', 'done')); }
    function setStep(name, state) {
      if (!gbSteps) return;
      const li = gbSteps.querySelector('[data-step="' + name + '"]');
      if (!li) return;
      li.classList.remove('on', 'done');
      if (state) li.classList.add(state);
    }
    function lock(on) {
      gb.busy = on;
      gbButtons.forEach((b) => { b.disabled = on; });
      if (gbPanel) gbPanel.classList.toggle('is-busy', on);
    }

    /* 预演：只读扫描 —— 仪表盘/读数轻微漂移 + 进度条走到 100% */
    async function gbDryRun() {
      if (gb.busy) return;
      lock(true);
      setChip('扫描中', 'work'); resetSteps(); setStep('scan', 'on');
      setStatus('正在扫描后台进程……（只读，不会结束任何进程）');
      showProgress('正在扫描后台进程… 0/51');
      const drift = (Math.random() - 0.5) * 2;
      const fpsTarget = gb.fps + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 3));
      await Promise.all([
        animateMeters({
          cpu: Math.max(0, Math.min(100, gb.cpu + drift)),
          mem: Math.max(0, Math.min(100, gb.mem - drift * 0.6)),
          gpu: gb.gpu, fps: fpsTarget
        }, 1200),
        progressTo(100, 1300, (p) => '正在扫描后台进程… ' + Math.round(p / 100 * 51) + '/51')
      ]);
      setStep('scan', 'done'); setChip('已预演', 'done');
      setStatus('预演完成：扫描到 51 个可清理进程，工作集上限约 2.9 GB（只读扫描，未结束任何进程）。');
      lock(false);
    }

    /* 一键清场：三步进度 → 读数平滑降到优化后的值 */
    async function gbClearRun() {
      if (gb.busy) return;
      if (gb.cpu <= GB_OPTIMIZED.cpu + 1.5 && gb.mem <= GB_OPTIMIZED.mem + 1.5 &&
          gb.gpu <= GB_OPTIMIZED.gpu + 0.5 && gb.fps >= GB_OPTIMIZED.fps - 3) {
        setStatus('当前已是演示最佳状态（模拟数据）· 无需重复清场。');
        return;
      }
      lock(true);
      setChip('清场中', 'work'); resetSteps(); setStep('scan', 'done'); setStep('kill', 'on');
      setStatus('正在整理后台进程……');
      showProgress('准备清场… 0%');
      const from = { cpu: gb.cpu, mem: gb.mem, gpu: gb.gpu };
      await progressTo(40, 700, (p) => '正在结束后台进程… ' + Math.round(p / 40 * 51) + '/51');
      setStep('kill', 'done'); setStep('power', 'on');
      setStatus('正在切换到高性能电源计划……');
      await progressTo(72, 600, () => '正在切换到高性能电源计划…');
      await progressTo(100, 420, () => '收尾：记录可回退的电源方案…');
      setStep('power', 'done');
      gb.before = { cpu: from.cpu, mem: from.mem, gpu: from.gpu };
      await animateMeters(GB_OPTIMIZED, 850);
      setChip('已优化', 'done');
      setStatus('清场完成 · 结束 51 项 · CPU ' + Math.round(from.cpu) + '% → ' + GB_OPTIMIZED.cpu +
        '% · 内存 ' + Math.round(from.mem) + '% → ' + GB_OPTIMIZED.mem + '% · 已切到高性能电源（演示）。');
      lock(false);
    }

    /* 启动游戏：唤醒启动器的进度走一遍 */
    async function gbLaunchRun() {
      if (gb.busy) return;
      lock(true);
      setChip('启动中', 'work'); resetSteps(); setStep('scan', 'done');
      setStatus('正在唤醒启动器……');
      showProgress('正在唤醒启动器… 0%');
      await progressTo(55, 600, () => '正在唤醒启动器…');
      setStep('kill', 'done'); setStep('power', 'on');
      await progressTo(100, 500, () => '启动器已就绪，正在进入游戏…');
      setStep('power', 'done');
      setChip('已启动', 'done');
      setStatus('启动器已就绪 · 游戏启动（演示）。进游戏后就能看到优化后的帧数表现。');
      lock(false);
    }

    /* 还原电源：进度条 + 读数平滑回到优化前 */
    async function gbRestoreRun() {
      if (gb.busy) return;
      lock(true);
      setChip('还原中', 'work'); resetSteps(); setStep('power', 'on');
      setStatus('正在还原优化前的电源方案……');
      showProgress('正在还原电源方案… 0%');
      await progressTo(100, 600, () => '正在还原优化前的电源方案…');
      setStep('power', 'done');
      await animateMeters(GB_INITIAL, 750);
      gb.before = { cpu: GB_INITIAL.cpu, mem: GB_INITIAL.mem, gpu: GB_INITIAL.gpu };
      setChip('已还原', 'done');
      paintMeters();
      setStatus('已还原到优化前的电源方案（演示）。');
      lock(false);
    }

    gbEl('gbDry')?.addEventListener('click', gbDryRun);
    gbEl('gbClear')?.addEventListener('click', gbClearRun);
    gbEl('gbLaunch')?.addEventListener('click', gbLaunchRun);
    gbEl('gbRestore')?.addEventListener('click', gbRestoreRun);
    paintMeters();
  }

  /* ---------- 离线兜底：GitHub Pages 偶发连接失败时用缓存打开 ---------- */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      try {
        const scope = new URL('../', window.location.href).href;
        navigator.serviceWorker.register('../sw.js', { scope }).catch(() => {});
      } catch (e) {}
    });
  }
})();
