/* ============================================================
   XM-DMW · My Portfolio — 交互脚本（v2）
   字体加载 / 主题 / 视差 / 粒子 / 光标 / 打字机 / 小恶魔眼睛 / 翻开小签 / 文件夹分类弹窗
   ============================================================ */
(() => {
  'use strict';

  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 字体：从仓库的 fonts-b64.json 动态注册（仓库没有二进制字体文件） ---------- */
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  (async function loadFonts() {
    try {
      const res = await fetch('assets/fonts/fonts-b64.json');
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
    } catch (e) { /* 字体加载失败时退回系统字体 */ }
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

  /* ---------- 滚动进度 & 顶栏状态 ---------- */
  const head = document.getElementById('siteHead');
  const progress = document.getElementById('scrollProgress');
  function onScroll() {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    const p = max > 0 ? (h.scrollTop / max) * 100 : 0;
    if (progress) progress.style.width = p + '%';
    if (head) head.classList.toggle('scrolled', h.scrollTop > 24);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- 指针状态 + 全局视差变量 --mx/--my ---------- */
  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, active: false };
  function setParallax(x, y) {
    const nx = Math.max(-1, Math.min(1, (x / window.innerWidth) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, (y / window.innerHeight) * 2 - 1));
    root.style.setProperty('--mx', nx.toFixed(3));
    root.style.setProperty('--my', ny.toFixed(3));
  }

  /* ---------- 小恶魔眼睛：盯着鼠标 ---------- */
  const stickerEl = document.getElementById('sticker');
  const pupils = document.querySelectorAll('#sticker .pupil');

  window.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
    if (!reduced) setParallax(e.clientX, e.clientY);

    if (stickerEl && pupils.length) {
      const r = stickerEl.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 280);
      const ox = (dx / d) * 3.6 * k, oy = (dy / d) * 2.8 * k;
      pupils.forEach((p) => p.setAttribute('transform', 'translate(' + ox.toFixed(2) + ' ' + oy.toFixed(2) + ')'));
    }
  }, { passive: true });
  root.addEventListener('pointerleave', () => {
    root.style.setProperty('--mx', '0');
    root.style.setProperty('--my', '0');
    pointer.active = false;
    if (pupils.length) pupils.forEach((p) => p.setAttribute('transform', 'translate(0 0)'));
  });

  /* ---------- 磁吸光标 ---------- */
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const dot = document.getElementById('cursorDot');
  const ring = document.getElementById('cursorRing');
  if (fine && !reduced && dot && ring) {
    let rx = pointer.x, ry = pointer.y, tx = rx, ty = ry;
    window.addEventListener('pointermove', (e) => {
      dot.style.opacity = '1'; ring.style.opacity = '1';
      dot.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      tx = e.clientX; ty = e.clientY;
    }, { passive: true });
    (function loop() {
      rx += (tx - rx) * 0.2; ry += (ty - ry) * 0.2;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      requestAnimationFrame(loop);
    })();
    document.addEventListener('pointerover', (e) => {
      const t = e.target;
      ring.classList.toggle('grow', !!(t && t.closest && t.closest('a, button, .desk, .work, .ad')));
    });
  }

  /* ---------- 打字机字幕 ---------- */
  const typed = document.getElementById('typed');
  const words = [
    '在写代码，也在好好长大。',
    '把想法做成能跑的东西。',
    'Hello！我是 XM-DMW。',
    '今天也要早点睡。'
  ];
  if (typed) {
    if (reduced) {
      typed.textContent = words[0];
    } else {
      let wi = 0, ci = 0, deleting = false;
      (function tick() {
        const w = words[wi];
        if (!deleting) {
          typed.textContent = w.slice(0, ++ci);
          if (ci >= w.length) { deleting = true; setTimeout(tick, 1900); return; }
          setTimeout(tick, 75);
        } else {
          typed.textContent = w.slice(0, --ci);
          if (ci <= 0) { deleting = false; wi = (wi + 1) % words.length; setTimeout(tick, 380); return; }
          setTimeout(tick, 34);
        }
      })();
    }
  }

  /* ---------- Hero 背景粒子（跟随鼠标轻微扰动） ---------- */
  const canvas = document.getElementById('fx');
  const hero = document.getElementById('home');
  if (canvas && hero && canvas.getContext) {
    const ctx = canvas.getContext('2d');
    const COLORS = ['40,91,255', '255,218,55', '255,133,88', '126,162,255'];
    let W = 0, H = 0, DPR = 1, parts = [], visible = true;

    function drawFrame() {
      ctx.clearRect(0, 0, W, H);
      const rb = hero.getBoundingClientRect();
      const px = pointer.x - rb.left, py = pointer.y - rb.top;
      for (const p of parts) {
        if (!reduced) {
          p.x += p.vx; p.y += p.vy;
          if (p.x < -12) p.x = W + 12; if (p.x > W + 12) p.x = -12;
          if (p.y < -12) p.y = H + 12; if (p.y > H + 12) p.y = -12;
          if (pointer.active) {
            const dx = p.x - px, dy = p.y - py, d2 = dx * dx + dy * dy;
            if (d2 < 130 * 130) {
              const d = Math.sqrt(d2) || 1;
              const f = (1 - d / 130) * 0.9;
              p.x += (dx / d) * f * 2.4;
              p.y += (dy / d) * f * 2.4;
            }
          }
          p.a += 0.02;
        }
        const tw = (Math.sin(p.a) + 1) / 2;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + p.c + ',' + (reduced ? 0.3 : (0.14 + tw * 0.5)).toFixed(3) + ')';
        ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fill();
      }
    }
    function resize() {
      const r = hero.getBoundingClientRect();
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const n = Math.round(Math.min(64, Math.max(18, (W * H) / 24000)));
      parts = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        r: Math.random() * 1.9 + 0.8,
        vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
        a: Math.random() * 6.283,
        c: COLORS[(Math.random() * COLORS.length) | 0]
      }));
      drawFrame();
    }
    if (window.ResizeObserver) new ResizeObserver(resize).observe(hero); else window.addEventListener('resize', resize);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => { visible = es[0] ? es[0].isIntersecting : true; }, { threshold: 0 }).observe(hero);
    }
    resize();
    if (!reduced) {
      (function loop() {
        if (visible) drawFrame();
        requestAnimationFrame(loop);
      })();
    }
  }

  /* ---------- 滚动出现 ---------- */
  const revealEls = Array.from(document.querySelectorAll('.reveal'));
  if (!('IntersectionObserver' in window) || reduced) {
    revealEls.forEach((el) => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach((el) => io.observe(el));
  }

  /* ---------- 3D 倾斜卡片 ---------- */
  document.querySelectorAll('.tilt').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (reduced) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--ry', (px * 12).toFixed(2) + 'deg');
      el.style.setProperty('--rx', (-py * 12).toFixed(2) + 'deg');
    });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  });

  /* ============================================================
     今日小签 —— 翻开卡片（节气 + 正能量鸡汤 + 励志小反问），可换一批
     每一批固定三张、各一张：01 节气（蓝）/ 02 鸡汤（黄）/ 03 反问（橙）
     ============================================================ */
  const SIGN_POOL = [
    { type: '节气', main: '立春', quote: '一年之计在于春，先把今天过好。' },
    { type: '节气', main: '惊蛰', quote: '春雷一响，想做的事就该冒头了。' },
    { type: '节气', main: '谷雨', quote: '雨生百谷，慢慢来，比较快。' },
    { type: '节气', main: '夏至', quote: '白昼最长的一天，把热爱也拉长一点。' },
    { type: '节气', main: '白露', quote: '露从今夜白，好事从今天开始。' },
    { type: '节气', main: '霜降', quote: '叶子落了没关系，树还在长。' },
    { type: '鸡汤', main: '慢慢来', quote: '慢慢来，比较快。' },
    { type: '鸡汤', main: '别急', quote: '别急，你想要的，正在路上。' },
    { type: '鸡汤', main: '今天', quote: '先把今天过好，明天会自己来。' },
    { type: '鸡汤', main: '开始', quote: '你不需要很厉害才开始，但你需要开始才会很厉害。' },
    { type: '鸡汤', main: '算数', quote: '认真做的事，都算数。' },
    { type: '鸡汤', main: '行动', quote: '停止内耗，去行动。' },
    { type: '鸡汤', main: '好运', quote: '所有的幸运，都是努力埋下的伏笔。' },
    { type: '鸡汤', main: '发光', quote: '不用着急发光，先让自己发亮。' },
    { type: '反问', main: '眼保健操', quote: '你还记得眼保健操怎么做嘛？现在，来一节？' },
    { type: '反问', main: '夸自己', quote: '今天，你夸过自己一次吗？' },
    { type: '反问', main: '深呼吸', quote: '忙到现在，要不要先深呼吸三次？' },
    { type: '反问', main: '看天空', quote: '今天，你抬头看过天空吗？' },
    { type: '反问', main: '打电话', quote: '上次给家里打电话，是什么时候？' },
    { type: '反问', main: '喝够水', quote: '今天，你喝够水了吗？' },
    { type: '反问', main: '早一点睡', quote: '今晚，能不能早一点睡？' },
    { type: '反问', main: '站起来', quote: '坐了一整天，要不要站起来走两步？' }
  ];
  const SIGN_TYPES = ['节气', '鸡汤', '反问'];

  const deckEl = document.getElementById('signDeck');
  const dialogDeck = document.getElementById('dialogSigns');
  const signStatus = document.getElementById('signStatus');
  const shuffleBtn = document.getElementById('shuffleSigns');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function pickOne(type) {
    const pool = SIGN_POOL.filter((item) => item.type === type);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  /* 固定 3 张：一张节气、一张正能量鸡汤、一张励志小反问（各自随机抽一条） */
  function pickDeck() { return SIGN_TYPES.map(pickOne); }

  function makeCard(item, idx) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'flip-card t' + (idx % 3);
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', item.type + '小签：' + item.main + '，点击翻开');
    const len = item.main.length;
    const size = len <= 2 ? '' : (len === 3 ? ' len3' : (len === 4 ? ' len4' : ' len5'));
    btn.innerHTML =
      '<span class="flip-inner">' +
      '<span class="flip-face flip-front">' +
      '<span class="fc-top"><span>今日小签 · ' + esc(item.type) + '</span><span class="fc-num">0' + (idx + 1) + '</span></span>' +
      '<span class="fc-main' + size + '">' + esc(item.main) + '</span>' +
      '<span class="fc-sub">点击翻开 ↻</span>' +
      '</span>' +
      '<span class="flip-face flip-back">' +
      '<span class="fc-top"><span>' + esc(item.type) + ' · ' + esc(item.main) + '</span><span>✦</span></span>' +
      '<span class="fc-quote-wrap"><span class="fc-quote">' + esc(item.quote) + '</span></span>' +
      '<span class="fc-sign">— XM-DMW</span>' +
      '</span>' +
      '</span>';
    btn.addEventListener('click', () => {
      const on = btn.classList.toggle('is-flipped');
      btn.setAttribute('aria-pressed', String(on));
      if (signStatus) {
        signStatus.innerHTML = on
          ? '今日签：<b>' + esc(item.type) + ' · ' + esc(item.main) + '</b> ✦'
          : '共 3 张 · 点一张翻开 ✦';
      }
    });
    return btn;
  }

  function renderDeck() {
    const deck = pickDeck();
    [deckEl, dialogDeck].forEach((container) => {
      if (!container) return;
      container.innerHTML = '';
      deck.forEach((item, i) => container.appendChild(makeCard(item, i)));
    });
    if (signStatus) signStatus.textContent = '共 3 张 · 点一张翻开 ✦';
  }
  if (deckEl || dialogDeck) renderDeck();
  if (shuffleBtn) shuffleBtn.addEventListener('click', () => {
    renderDeck();
    if (signStatus) signStatus.textContent = '换了一批 · 点一张翻开 ✦';
  });

  /* ============================================================
     文件夹 → 按类目弹窗（左：项目 / 中：小签 / 右：校园跑）
     ============================================================ */
  const CATS = {
    signs: ['今日小签', 'Daily Signs'],
    works: ['我的项目', 'Selected Works'],
    ad: ['校园跑业务', 'Side Quest']
  };
  const dialog = document.getElementById('collection');
  const colTitle = document.getElementById('colTitle');
  const colClose = document.getElementById('colClose');
  const desk = document.getElementById('desk');
  const panels = Array.from(document.querySelectorAll('.col-panel'));

  function openCat(cat) {
    if (!dialog) return;
    const meta = CATS[cat] || CATS.works;
    if (colTitle) colTitle.innerHTML = meta[0] + ' <sub>' + meta[1] + '</sub>';
    panels.forEach((p) => p.classList.toggle('active', p.dataset.panel === cat));
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  document.querySelectorAll('.sheet[data-cat]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openCat(btn.dataset.cat);
    });
  });

  /* 文件夹卡片：一次连贯的「从口袋抽出 → 越过口袋置顶 → 落回悬停位」。
     WAAPI 单个动画播完：translate 用 Hermite 采样出的「过冲—回落」曲线（中途不停顿），
     scale 单独单调到 1.12；卡片底边越过口袋上沿（.folder-front 顶边）时才加 .is-out 置顶。 */
  if (desk && window.matchMedia('(hover: hover)').matches) {
    const DUR = 600, BACK = 420, TP = 0.40;
    const lipY = () => { const r = desk.getBoundingClientRect(); return r.top + r.height * 0.42; };
    /* 归一化位移曲线（一次连贯运动，顶部只瞬间折返、不停顿）：
       t∈[0,TP]  从 0 冲到 ratio（pow 1.5 减速，抽出口袋）；
       t∈[TP,1]  从 ratio 落回 1（pow 1.5 从快落到缓停），ratio = |--rise| / 15。 */
    function pullTranslateKeyframes(ratio) {
      const N = 40, kf = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N; let p;
        if (t <= TP) { const u = t / TP; p = ratio * (1 - Math.pow(1 - u, 1.5)); }
        else { const s = (t - TP) / (1 - TP); p = 1 + (ratio - 1) * Math.pow(1 - s, 1.5); }
        kf.push({ offset: +t.toFixed(4), translate: '0px ' + (-15 * p).toFixed(3) + '%' });
      }
      return kf;
    }
    desk.querySelectorAll('.sheet').forEach((sheet) => {
      const lift = sheet.querySelector('.sheet-lift');
      if (!lift || typeof lift.animate !== 'function') return;
      let transAnim = null, scaleAnim = null, raf = 0;
      const stopRaf = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
      const readNow = () => {
        const cs = getComputedStyle(lift);
        return {
          t: cs.translate && cs.translate !== 'none' ? cs.translate : '0px 0px',
          s: cs.scale && cs.scale !== 'none' ? cs.scale : '1'
        };
      };
      const cancelAnims = () => {
        if (transAnim) { transAnim.cancel(); transAnim = null; }
        if (scaleAnim) { scaleAnim.cancel(); scaleAnim = null; }
      };
      sheet.addEventListener('pointerenter', () => {
        const now = readNow();
        stopRaf(); cancelAnims();
        sheet.classList.remove('is-out');
        if (reduced) { sheet.classList.add('is-out'); return; }
        const risePct = Math.abs(parseFloat(getComputedStyle(sheet).getPropertyValue('--rise')) || 30);
        const ratio = Math.max(1.3, risePct / 15);
        transAnim = lift.animate(pullTranslateKeyframes(ratio), { duration: DUR, fill: 'forwards' });
        scaleAnim = lift.animate([{ scale: now.s }, { scale: '1.12' }], { duration: DUR, fill: 'forwards', easing: 'cubic-bezier(.3, .7, .3, 1)' });
        let out = false;
        const tick = () => {
          if (!out && lift.getBoundingClientRect().bottom <= lipY() + 2) { out = true; sheet.classList.add('is-out'); }
          if (transAnim && transAnim.playState === 'running') raf = requestAnimationFrame(tick); else raf = 0;
        };
        raf = requestAnimationFrame(tick);
        transAnim.finished.then(() => {
          stopRaf();
          if (!out) { out = true; sheet.classList.add('is-out'); }
        }).catch(() => {});
      });
      sheet.addEventListener('pointerleave', () => {
        const now = readNow();
        stopRaf(); cancelAnims();
        sheet.classList.remove('is-out');
        if (reduced) return;
        const back = lift.animate(
          [{ translate: now.t, scale: now.s }, { translate: '0px 0px', scale: '1' }],
          { duration: BACK, easing: 'cubic-bezier(.3, .62, .36, 1)' }
        );
        back.finished.catch(() => {});
      });
    });
  }

  if (desk) {
    desk.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.sheet')) return;
      openCat('works');
    });
  }
  if (colClose && dialog) colClose.addEventListener('click', () => dialog.close());
  if (dialog) dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  /* ---------- 离线兜底：GitHub Pages 偶发连接失败时用缓存打开 ---------- */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
