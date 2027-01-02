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
    const gbHardware = gbEl('gbHardware'), gbPrediction = gbEl('gbPrediction'), gbBaseline = gbEl('gbBaseline');
    const gbButtons = ['gbClear', 'gbDry', 'gbLaunch', 'gbRestore'].map(gbEl).filter(Boolean);
    /* 演示动画（进度条 / 读数补间）是内容本身，默认保留；否则系统“减弱动态效果”会把交互演示变成静态跳变。 */
    const reducedGb = false;

    /* 本机配置识别与估算：只在浏览器本地计算，不上传任何配置信息 */
    function gbGpuProfile(renderer, vendor) {
      const raw = ((renderer || '') + ' ' + (vendor || '')).trim();
      const s = raw.toLowerCase();
      const laptop = /laptop|mobile|max-q|max q|notebook/.test(s);
      const lap = laptop ? 0.88 : 1;
      if (!raw) return { label: '显卡信息未公开', base: 120, known: false };
      if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(s)) return { label: '软件渲染（硬件加速未开启）', base: 45, known: true };
      let m = s.match(/apple\s*m(\d)\s*(max|pro|ultra)?/i);
      if (m) {
        const gen = Number(m[1]), tier = (m[2] || '').toLowerCase();
        let base = gen >= 4 ? 150 : (gen === 3 ? 140 : 130);
        if (tier === 'pro') base += 30; else if (tier === 'max') base += 55; else if (tier === 'ultra') base += 80;
        return { label: 'Apple M' + m[1] + (tier ? ' ' + tier.charAt(0).toUpperCase() + tier.slice(1) : ''), base, known: true };
      }
      if (/apple\s*gpu/.test(s)) return { label: 'Apple GPU', base: 130, known: true };
      m = s.match(/rtx\s*(\d{4})(?:\s*(ti|super))?/i);
      if (m) {
        const num = Number(m[1]), suf = m[2] ? ' ' + (m[2].toLowerCase() === 'ti' ? 'Ti' : 'Super') : '';
        const map = { '5090': 680, '5080': 620, '5070 ti': 600, '5070': 560, '5060 ti': 540, '5060': 500, '5050': 380, '4090': 650, '4080': 580, '4070 ti': 550, '4070': 520, '4060 ti': 490, '4060': 460, '3090': 540, '3080': 520, '3070 ti': 500, '3070': 470, '3060 ti': 430, '3060': 390, '3050': 270, '2080 ti': 410, '2080': 390, '2070': 350, '2060': 300 };
        const base = map[(num + suf).toLowerCase()] || map[String(num)] || (num >= 5000 ? 480 : num >= 4000 ? 440 : num >= 3000 ? 360 : 300);
        return { label: 'RTX ' + num + suf + (laptop ? ' Laptop' : ''), base: Math.round(base * lap), known: true };
      }
      m = s.match(/gtx\s*(\d{3,4})(?:\s*(ti|super))?/i);
      if (m) {
        const num = Number(m[1]), suf = m[2] ? ' ' + (m[2].toLowerCase() === 'ti' ? 'Ti' : 'Super') : '';
        const map = { '1080 ti': 300, '1080': 260, '1070 ti': 240, '1070': 220, '1060': 180, '1050 ti': 115, '1050': 95, '1660 ti': 235, '1660 super': 240, '1660': 210, '1650 super': 190, '1650': 160, '980 ti': 170, '980': 150, '970': 125, '960': 95 };
        const base = map[(num + suf).toLowerCase()] || (num >= 1600 ? 180 : num >= 1000 ? 150 : 100);
        return { label: 'GTX ' + num + suf + (laptop ? ' Laptop' : ''), base: Math.round(base * lap), known: true };
      }
      m = s.match(/rx\s*(\d{3,4})(?:\s*(xtx|xt))?/i);
      if (m) {
        const num = Number(m[1]), suf = m[2] ? ' ' + m[2].toUpperCase() : '';
        const map = { '9070 xt': 520, '9070': 470, '9060 xt': 370, '9060': 330, '7900 xtx': 600, '7900 xt': 560, '7900': 530, '7800 xt': 480, '7800': 460, '7700 xt': 430, '7700': 410, '7600 xt': 390, '7600': 350, '6950 xt': 520, '6900 xt': 500, '6900': 470, '6800 xt': 480, '6800': 450, '6750 xt': 420, '6700 xt': 400, '6700': 380, '6650 xt': 360, '6600 xt': 340, '6600': 315, '6500 xt': 250, '5700 xt': 320, '5700': 290, '5600 xt': 250, '5500 xt': 220, '580': 180, '590': 190, '570': 150, '560': 125, '550': 105, '480': 140 };
        const base = map[(num + suf).toLowerCase()] || (num >= 9000 ? 450 : num >= 7000 ? 420 : num >= 6000 ? 320 : num >= 5000 ? 240 : 150);
        return { label: 'RX ' + num + suf + (laptop ? ' Mobile' : ''), base: Math.round(base * lap), known: true };
      }
      if (/radeon.*vega|vega\s*\d/.test(s)) {
        const vm = s.match(/vega\s*(\d+)/);
        return { label: vm ? 'Radeon Vega ' + vm[1] : 'Radeon 核显', base: 85, known: true };
      }
      if (/radeon.*graphics|amd radeon/.test(s)) return { label: 'Radeon 核显', base: 85, known: true };
      m = s.match(/adreno\s*\(?tm\)?\s*(\d{3})?/i);
      if (m) return { label: m[1] ? 'Adreno ' + m[1] : 'Adreno GPU', base: 95, known: true };
      m = s.match(/mali[-\s]*([a-z]\d+)?/i);
      if (m) return { label: 'Mali ' + (m[1] ? m[1].toUpperCase() : 'GPU'), base: 85, known: true };
      m = s.match(/arc\s*([ab])(\d{3})/i);
      if (m) {
        const n = Number(m[2]);
        const base = m[1].toLowerCase() === 'b' ? (n >= 580 ? 320 : n >= 570 ? 290 : 240) : (n >= 770 ? 340 : n >= 750 ? 310 : n >= 580 ? 230 : n >= 380 ? 200 : 220);
        return { label: 'Arc ' + m[1].toUpperCase() + n, base, known: true };
      }
      if (/iris\s*(?:\(r\)\s*)?xe/.test(s)) return { label: 'Iris Xe 核显', base: 100, known: true };
      m = s.match(/uhd\s*graphics\s*(\d{3})?/i);
      if (m) {
        const n = m[1] ? Number(m[1]) : 0;
        return { label: m[1] ? 'UHD ' + m[1] : 'UHD 核显', base: n >= 730 ? 60 : 45, known: true };
      }
      m = s.match(/hd\s*graphics\s*(\d{3})?/i);
      if (m) return { label: m[1] ? 'HD ' + m[1] : 'HD 核显', base: 38, known: true };
      if (/intel.*(graphics|gpu)|gen\s*9/.test(s)) return { label: 'Intel 核显', base: 60, known: true };
      if (/nvidia|geforce/.test(s)) return { label: 'NVIDIA 显卡', base: 260, known: true };
      if (/amd|radeon/.test(s)) return { label: 'AMD 显卡', base: 180, known: true };
      if (/intel/.test(s)) return { label: 'Intel 显卡', base: 70, known: true };
      return { label: '显卡信息未公开', base: 120, known: false };
    }
    function gbCpuFactor(cores) {
      if (!cores) return 0.92;
      if (cores <= 2) return 0.55;
      if (cores <= 4) return 0.82;
      if (cores <= 6) return 0.93;
      if (cores <= 8) return 1.0;
      if (cores <= 12) return 1.04;
      return 1.07;
    }
    function gbMemoryFactor(memory) {
      if (!memory) return 0.94;
      if (memory >= 8) return 1.0;
      if (memory >= 4) return 0.88;
      if (memory >= 2) return 0.72;
      return 0.55;
    }
    function gbPlatform() {
      const p = String((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
      const ua = String(navigator.userAgent || '');
      const all = p + ' ' + ua;
      if (/windows|win32|win64/i.test(all)) return 'Windows';
      if (/android/i.test(all)) return 'Android';
      if (/iphone|ipad|ipod|ios/i.test(all)) return 'iOS';
      if (/macintosh|mac os x|macintel|macppc/i.test(all)) return 'macOS';
      if (/linux|x11/i.test(all)) return 'Linux';
      return '';
    }
    function gbOsFactor(platform) {
      if (platform === 'Windows') return 1.0;
      if (platform === 'macOS') return 0.85;
      if (platform === 'Linux') return 0.92;
      if (platform === 'Android' || platform === 'iOS') return 0.32;
      return 0.95;
    }
    function gbBuildProfile() {
      const cores = Math.max(0, Number(navigator.hardwareConcurrency) || 0);
      const memory = Math.max(0, Number(navigator.deviceMemory) || 0);
      const platform = gbPlatform();
      let gpu = { label: '显卡信息未公开', base: 120, known: false };
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16; canvas.height = 16;
        const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
        if (gl) {
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const renderer = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
          const vendor = String((ext && gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) || gl.getParameter(gl.VENDOR) || '');
          gpu = gbGpuProfile(renderer, vendor);
          const lose = gl.getExtension('WEBGL_lose_context');
          if (lose) lose.loseContext();
        }
      } catch (e) {}
      let baseline = Math.round((gpu.base * gbCpuFactor(cores) * gbMemoryFactor(memory) * gbOsFactor(platform)) / 5) * 5;
      baseline = Math.max(40, Math.min(720, baseline));
      const initialFps = Math.max(30, Math.round((baseline * 0.78) / 5) * 5);
      let optimizedFps = Math.round((baseline * 1.08) / 5) * 5;
      if (optimizedFps < initialFps + 20) optimizedFps = initialFps + 20;
      const parts = [];
      if (cores) parts.push(cores + ' 线程'); else parts.push('核数未公开');
      if (memory) parts.push(memory === 8 ? '≥8GB 内存' : memory + 'GB 内存'); else parts.push('内存未公开');
      parts.push(gpu.label);
      const hardware = (!cores && !memory && !gpu.known) ? '硬件信息未公开 · 按通用配置估算' : parts.join(' · ');
      return { cores, memory, platform, gpu, baseline, initialFps, optimizedFps, hardware };
    }
    const gbHw = gbBuildProfile();
    const GB_INITIAL = { cpu: 52, mem: 76, gpu: 4, fps: gbHw.initialFps };
    const GB_OPTIMIZED = { cpu: 3, mem: 27, gpu: 0, fps: gbHw.optimizedFps };
    const gb = {
      ...GB_INITIAL, progress: 0, busy: false,
      before: { cpu: GB_INITIAL.cpu, mem: GB_INITIAL.mem, gpu: GB_INITIAL.gpu }
    };

    const easeOut = (t) => 1 - Math.pow(1 - t, 3);
    const clamp01 = (t) => Math.max(0, Math.min(1, t));
    const sleepGb = (ms) => new Promise((r) => setTimeout(r, reducedGb ? 0 : ms));
    const gbPct = (fps) => Math.max(0, Math.min(100, (fps / GB_OPTIMIZED.fps) * 100));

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
      const from = { cpu: gb.cpu, mem: gb.mem, gpu: gb.gpu, fps: gb.fps };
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
        '% · 内存 ' + Math.round(from.mem) + '% → ' + GB_OPTIMIZED.mem + '% · FPS ' + Math.round(from.fps) +
        ' → ' + GB_OPTIMIZED.fps + ' · 已切到高性能电源（演示）。');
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
    if (gbHardware) { gbHardware.textContent = gbHw.hardware; gbHardware.title = '只在本机浏览器中读取，不会上传'; }
    if (gbPrediction) gbPrediction.textContent = '初始 ' + gbHw.initialFps + ' → 优化后 ' + gbHw.optimizedFps + ' FPS';
    if (gbBaseline) gbBaseline.textContent = '配置基准估算 ' + gbHw.baseline + ' FPS';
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
