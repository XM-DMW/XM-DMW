/* ============================================================
   XM-DMW · My Portfolio — 交互脚本
   鼠标视差 / 粒子 / 光标 / 打字机 / 滚动出现 / 3D 倾斜 / 小签 / 文件夹弹窗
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
  window.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
    if (!reduced) setParallax(e.clientX, e.clientY);
  }, { passive: true });
  root.addEventListener('pointerleave', () => {
    root.style.setProperty('--mx', '0');
    root.style.setProperty('--my', '0');
    pointer.active = false;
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
      ring.classList.toggle('grow', !!(t && t.closest && t.closest('a, button, .desk, .sign, .work, .ad')));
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

  /* ---------- 今日小签：点击抽签 ---------- */
  const signs = Array.from(document.querySelectorAll('.sign'));
  const signStatus = document.getElementById('signStatus');
  signs.forEach((s) => {
    s.addEventListener('click', () => {
      const was = s.classList.contains('is-picked');
      signs.forEach((x) => x.classList.remove('is-picked'));
      if (was) {
        if (signStatus) signStatus.textContent = '点一张小签试试 ✦';
      } else {
        s.classList.add('is-picked');
        if (signStatus) signStatus.innerHTML = '今日签：<b>' + s.dataset.sign + '</b> ✦';
      }
    });
  });

  /* ---------- 文件夹 → 弹窗 ---------- */
  const desk = document.getElementById('desk');
  const dialog = document.getElementById('collection');
  const colClose = document.getElementById('colClose');
  if (desk && dialog) {
    const open = () => {
      if (dialog.open) return;
      if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    };
    desk.addEventListener('click', open);
    desk.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
    if (colClose) colClose.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  }
})();
