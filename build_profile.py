#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""XM-DMW 的 GitHub 主页生成器 —— v3：纸张蓝文件夹 Hero + 「今日小签」卡片。

设计语言（回到第一版那种感觉）：
  * 米白点阵纸 + 墨黑 + 电光蓝 + 黄贴纸；DM Sans 粗标题 + Caveat 手写批注
  * 蓝色文件夹、金属回形针、三张探头的纸、会眨眼的小恶魔贴纸、手写 "Open me!"
  * 「今日小签」：点开 📂 Open me! 抽出三张宜忌签（宜写代码 / 宜拆东西 / 宜早睡）
  * 品牌：XM-DMW；DMDMW = 小魔大魔王（小学创的第一个游戏名）
  * 悬停介绍：由 README 里的 title 属性实现（原生浏览器 tooltip）

用法：
    python build_profile.py            # 重新生成 assets/*.svg、README.md、preview.html

改内容：只改下面 CONFIG，再跑一遍即可。
素材全部由本脚本生成；字体为 OFL 开源字体：DM Sans、Caveat（子集）、Noto Serif SC（子集）。
主页素材不含任何个人身份信息（姓名/学校/学院/班级/邮箱一律不出现）。
"""
from __future__ import annotations

import argparse
import base64
import html
import json
import math
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
FONT_DIR = ASSETS / "fonts"

CONFIG = {
    "username": "XM-DMW",
    "name_hover": "嘻嘻，XM-DMW在这！XMDMW 是我小学创的第一个游戏名：小魔大魔王的缩写。",
    "motto": "Hello!",
    "phrases": [
        "在写代码，也在好好长大。",
        "把想法做成能跑的东西。",
        "Hello！我是 XM-DMW。",
        "今天也要早点睡。",
    ],
    "skills": ["Python", "C", "C++", "JavaScript", "Node.js", "PowerShell",
               "Git", "Linux", "Android", "Bash"],
    # README 里不能用相对路径的 <source srcset>（GitHub 不重写），
    # 也不要用 raw.githubusercontent.com（国内直连不通）。jsDelivr 会被 GitHub
    # camo 代理成 camo.githubusercontent.com，任何网络环境都能加载。
    "asset_base": "https://cdn.jsdelivr.net/gh/XM-DMW/XM-DMW@main/assets",
    "snake_base": "https://cdn.jsdelivr.net/gh/XM-DMW/XM-DMW@output",
}

# 第一版配色（纸白/墨黑/电光蓝/黄）—— 深色版同步适配
LIGHT = dict(
    paper="#faf9f6", ink="#191a1c", blue="#285bff", line="#dfdfdb",
    hint="#676869", yellow="#ffda37", orange="#ff8558", sheet="#ffffff",
    dot="#3b4553", dot_op=".30", shadow="#17244a", foot="#8a8b8f",
    horn="#ff8558",
    chip="#ffffff", chip_line="#dfdfdb", chip_text="#191a1c",
    typing="#285bff",
    s_bg="FAF9F6", s_title="285BFF", s_text="191A1C", s_icon="285BFF",
)
DARK = dict(
    paper="#121316", ink="#f3efe6", blue="#7ea2ff", line="#2b2d33",
    hint="#9b9da6", yellow="#ffda37", orange="#ff9a73", sheet="#1d1f24",
    dot="#aab2c5", dot_op=".18", shadow="#000000", foot="#8b8f9a",
    horn="#ff9a73",
    chip="#1d1f24", chip_line="#2b2d33", chip_text="#f3efe6",
    typing="#7ea2ff",
    s_bg="121316", s_title="7EA2FF", s_text="F3EFE6", s_icon="7EA2FF",
)

DARK_OUTLINE = "#151617"   # 小魔贴纸的深色描边（两种主题通用）
WHITE = "#ffffff"


# --------------------------------------------------------------------------- #
# 小工具
# --------------------------------------------------------------------------- #


_FONT_B64: dict | None = None


def b64_font(name: str) -> str:
    """读取字体并转 base64；二进制字体缺失时回退到 assets/fonts/fonts-b64.json。"""
    global _FONT_B64
    path = FONT_DIR / name
    if path.exists():
        return base64.b64encode(path.read_bytes()).decode("ascii")
    if _FONT_B64 is None:
        bundle = FONT_DIR / "fonts-b64.json"
        _FONT_B64 = json.loads(bundle.read_text(encoding="utf-8")) if bundle.exists() else {}
    if name in _FONT_B64:
        return _FONT_B64[name]
    raise FileNotFoundError(f"字体缺失：{path}（且 fonts-b64.json 中没有 {name}）")


def font_style(dm: str, pen: str | None = None, cn700: str | None = None,
               cn900: str | None = None) -> str:
    css = (
        "@font-face{font-family:'DM';src:url(data:font/woff2;base64," + dm
        + ") format('woff2');font-weight:100 1000;font-display:swap;}"
        ".dm{font-family:'DM','PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif;}"
    )
    if pen:
        css += (
            "@font-face{font-family:'Pen';src:url(data:font/ttf;base64," + pen
            + ") format('truetype');font-weight:700;font-display:swap;}"
            ".pen{font-family:'Pen','Segoe Script','Kaiti SC','KaiTi','STKaiti','PingFang SC',cursive;font-weight:700;}"
        )
    if cn700:
        css += ("@font-face{font-family:'SerifCN';src:url(data:font/ttf;base64," + cn700
                + ") format('truetype');font-weight:700;font-display:swap;}")
    if cn900:
        css += ("@font-face{font-family:'SerifCN';src:url(data:font/ttf;base64," + cn900
                + ") format('truetype');font-weight:900;font-display:swap;}")
    if cn700 or cn900:
        css += ".cn{font-family:'SerifCN','Noto Serif SC','Songti SC','SimSun',serif;}"
    return "<style>" + css + "</style>"


def barcode(x: float, y: float, w: float, h: float, color: str, opacity: float = 0.9) -> str:
    pattern = [2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 1, 2]
    unit = w / sum(pattern)
    out, cx = [], x
    for i, bw in enumerate(pattern):
        if i % 2 == 0:
            out.append(f'<rect x="{cx:.2f}" y="{y:.2f}" width="{bw * unit:.2f}" height="{h:.2f}" fill="{color}" opacity="{opacity}"/>')
        cx += bw * unit
    return "".join(out)


def text_w(s: str, fs: float) -> float:
    tot = 0.0
    for ch in s:
        if ch.isupper():
            tot += fs * 0.68
        elif ch.isdigit():
            tot += fs * 0.60
        elif ch in "ilI1.,:;|!'":
            tot += fs * 0.30
        elif ch in "mwMW@":
            tot += fs * 0.86
        elif ch == " ":
            tot += fs * 0.30
        else:
            tot += fs * 0.57
    return tot


# --------------------------------------------------------------------------- #
# 小魔贴纸（两只橙色小角 + 黄圆脸 + 微笑小虎牙）—— 品牌吉祥物
# --------------------------------------------------------------------------- #


def mascot(cx: float, cy: float, r: float, p: dict, outline: bool = True,
           animate: bool = False) -> str:
    """返回以 (cx, cy) 为中心的 <g>。outline=True 为白边贴纸风格。"""
    horn = p["horn"]
    yel = p["yellow"]
    w = r * 0.20
    hl = (f"M {-r * 0.60:.1f} {-r * 0.55:.1f} L {-r * 0.95:.1f} {-r * 1.10:.1f} "
          f"L {-r * 0.26:.1f} {-r * 0.86:.1f} Z")
    hr = (f"M {r * 0.60:.1f} {-r * 0.55:.1f} L {r * 0.95:.1f} {-r * 1.10:.1f} "
          f"L {r * 0.26:.1f} {-r * 0.86:.1f} Z")
    parts = []
    if outline:
        # 白色厚边（贴纸感）
        parts.append(f'<path d="{hl}" fill="{horn}" stroke="{WHITE}" stroke-width="{w:.1f}" paint-order="stroke" stroke-linejoin="round"/>')
        parts.append(f'<path d="{hr}" fill="{horn}" stroke="{WHITE}" stroke-width="{w:.1f}" paint-order="stroke" stroke-linejoin="round"/>')
        parts.append(f'<circle r="{r:.1f}" fill="{yel}" stroke="{WHITE}" stroke-width="{w:.1f}" paint-order="stroke"/>')
    # 深色细描边
    parts.append(f'<path d="{hl}" fill="{horn}" stroke="{DARK_OUTLINE}" stroke-width="2.4" stroke-linejoin="round"/>')
    parts.append(f'<path d="{hr}" fill="{horn}" stroke="{DARK_OUTLINE}" stroke-width="2.4" stroke-linejoin="round"/>')
    parts.append(f'<circle r="{r:.1f}" fill="{yel}" stroke="{DARK_OUTLINE}" stroke-width="2.4"/>')
    # 眼睛
    erx, ery = r * 0.115, r * 0.24
    anim = (f'<animate attributeName="ry" values="{ery:.1f};{ery:.1f};{r * 0.04:.1f};{ery:.1f};{ery:.1f}" '
            f'keyTimes="0;0.9;0.94;0.98;1" dur="6s" repeatCount="indefinite"/>') if animate else ""
    parts.append(f'<ellipse cx="{-r * 0.33:.1f}" cy="{-r * 0.06:.1f}" rx="{erx:.1f}" ry="{ery:.1f}" fill="#18191b">{anim}</ellipse>')
    parts.append(f'<ellipse cx="{r * 0.33:.1f}" cy="{-r * 0.06:.1f}" rx="{erx:.1f}" ry="{ery:.1f}" fill="#18191b">{anim}</ellipse>')
    # 微笑 + 小虎牙
    parts.append(
        f'<path d="M {-r * 0.38:.1f} {r * 0.28:.1f} C {-r * 0.20:.1f} {r * 0.56:.1f} {r * 0.20:.1f} {r * 0.56:.1f} {r * 0.38:.1f} {r * 0.28:.1f}" '
        f'fill="none" stroke="#18191b" stroke-width="{max(3.0, r * 0.095):.1f}" stroke-linecap="round"/>'
    )
    parts.append(
        f'<path d="M {r * 0.04:.1f} {r * 0.46:.1f} L {r * 0.18:.1f} {r * 0.46:.1f} L {r * 0.11:.1f} {r * 0.62:.1f} Z" fill="#18191b"/>'
    )
    return f'<g transform="translate({cx:.1f} {cy:.1f})">{"".join(parts)}</g>'


def devil_badge(cx: float, cy: float, size: float, p: dict) -> str:
    """蓝色圆角方徽章 + 小魔脸（用于页眉 / 头像）。"""
    half = size / 2
    return (
        f'<g transform="translate({cx:.1f} {cy:.1f})">'
        f'<rect x="{-half:.1f}" y="{-half:.1f}" width="{size:.1f}" height="{size:.1f}" rx="{size * 0.28:.1f}" fill="{p["blue"]}"/>'
        f'{mascot(0, size * 0.08, size * 0.34, p, outline=False)}'
        f'</g>'
    )


# --------------------------------------------------------------------------- #
# Hero banner —— 纸张 + 蓝色文件夹 + 小魔贴纸（第一版那种感觉）
# --------------------------------------------------------------------------- #


def build_hero(p: dict, dark: bool) -> str:
    dm = b64_font("dm-sans.woff2")
    pen = b64_font("caveat-700-subset.ttf")
    styles = font_style(dm, pen)
    bg = p["paper"]
    ink, blue, hint, yellow = p["ink"], p["blue"], p["hint"], p["yellow"]
    u = CONFIG["username"]

    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800" role="img" aria-labelledby="heroTitle heroDesc">
<title id="heroTitle">XM-DMW · My Portfolio</title>
<desc id="heroDesc">米白点阵纸背景，蓝色文件夹、金属回形针、三张作品纸、黄色小恶魔贴纸，手写体 Open me!。</desc>
<defs>
{styles}
<pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.15" fill="{p["dot"]}" opacity="{p["dot_op"]}"/></pattern>
<linearGradient id="gBack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d90fa"/><stop offset=".32" stop-color="#2f68d8"/><stop offset="1" stop-color="#134893"/></linearGradient>
<linearGradient id="gTab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#69a7ff"/><stop offset=".76" stop-color="#4d90fa"/></linearGradient>
<linearGradient id="gFront" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#84c7ff"/><stop offset=".28" stop-color="#63adff"/><stop offset=".71" stop-color="#478eff"/><stop offset="1" stop-color="#367afa"/></linearGradient>
<linearGradient id="chrome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6c747e"/><stop offset=".18" stop-color="#f8fafc"/><stop offset=".44" stop-color="#acb6c4"/><stop offset=".8" stop-color="#ffffff"/><stop offset="1" stop-color="#909ca9"/></linearGradient>
<linearGradient id="gCover" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#285bff"/><stop offset="1" stop-color="#1636a8"/></linearGradient>
<filter id="soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="sheetShadow" x="-40%" y="-30%" width="180%" height="170%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#121625" flood-opacity=".22"/></filter>
<filter id="folderShadow" x="-20%" y="-15%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="{p["shadow"]}" flood-opacity=".30"/></filter>
<filter id="stickerShadow" x="-50%" y="-60%" width="200%" height="210%"><feDropShadow dx="1" dy="2" stdDeviation="1.4" flood-color="#1a357c" flood-opacity=".38"/></filter>
</defs>

<rect width="1200" height="800" fill="{bg}"/>
<rect width="1200" height="800" fill="url(#dots)"/>

<!-- ============ header ============ -->
<g class="dm">
  <g transform="translate(66 58)">
    {devil_badge(0, 0, 42, p)}
    <text x="34" y="9" font-size="26" font-weight="850" letter-spacing=".6" fill="{ink}">XM-DMW</text>
  </g>
  <g transform="translate(1136 58)">
    <rect x="-106" y="-22" width="106" height="44" rx="22" fill="none" stroke="{ink}" stroke-width="1.4"/>
    <text x="-62" y="6" text-anchor="middle" font-size="16.5" font-weight="650" fill="{ink}">GitHub</text>
    <path d="M32 9 L44 -4 M34 -4 H44 V6" fill="none" stroke="{ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</g>

<!-- ============ headline ============ -->
<g class="dm">
  <g transform="translate(300 200) rotate(-13)">
    <text class="pen" font-size="64" fill="{blue}">My</text>
    <path d="M-6 12 Q 26 -4 60 7 M 4 21 Q 30 11 52 14" fill="none" stroke="{blue}" stroke-width="5.3" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1">
      <animate attributeName="stroke-dashoffset" values="1;0;0" keyTimes="0;0.16;1" dur="9s" repeatCount="indefinite"/>
    </path>
  </g>
  <text x="600" y="310" text-anchor="middle" font-size="150" font-weight="900" letter-spacing="-9" fill="{ink}">Portfolio</text>
  <g transform="translate(908 208)">
    <g>
      <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="30s" repeatCount="indefinite"/>
      <path d="M39 6v68M6 40h68M15 16l50 48M16 64l48-48" transform="translate(-36 -36) scale(0.9)" fill="none" stroke="{blue}" stroke-width="12" stroke-linecap="round"/>
    </g>
  </g>
  <text x="600" y="364" text-anchor="middle" font-size="21" font-weight="600" letter-spacing=".6" fill="{hint}">写代码 · 做小工具 · 偶尔拆东西</text>
</g>

<!-- ============ desk ============ -->
<g transform="translate(415 390)">
  <ellipse cx="185" cy="372" rx="176" ry="19" fill="#413d39" opacity=".30" filter="url(#soft)"/>

  <!-- folder back -->
  <rect x="7.4" y="116.8" width="355.2" height="256.4" rx="16" fill="url(#gBack)"/>
  <path d="M7.4 140 V104 Q7.4 93 18 93 H102 Q110 93 113 101 L119.5 115 Q122 121 128 121 H142 V140 Z" fill="url(#gTab)"/>

  <!-- sheet 1 : NOTES (left) -->
  <g transform="translate(104 130) rotate(-12)">
    <g>
      <animateTransform attributeName="transform" type="translate" values="0 0; 0 -5; 0 0" dur="5.6s" repeatCount="indefinite" begin="0.4s"/>
      <g filter="url(#sheetShadow)">
        <rect x="-70" y="-91" width="140" height="182" rx="6" fill="{p["sheet"]}"/>
        <rect x="-61" y="-82" width="122" height="164" rx="3" fill="none" stroke="{p["line"]}" stroke-width="1"/>
        <text x="-52" y="-57" font-size="10" font-weight="700" letter-spacing="2" fill="{hint}">NOTES</text>
        <text x="52" y="-57" text-anchor="end" font-size="10" font-weight="700" fill="{hint}">01</text>
        <rect x="-52" y="-40" width="104" height="8" rx="4" fill="{ink}" opacity=".82"/>
        <rect x="-52" y="-22" width="84" height="6" rx="3" fill="{ink}" opacity=".30"/>
        <rect x="-52" y="-8" width="96" height="6" rx="3" fill="{ink}" opacity=".22"/>
        <rect x="-52" y="6" width="72" height="6" rx="3" fill="{ink}" opacity=".22"/>
        <rect x="-52" y="20" width="88" height="6" rx="3" fill="{ink}" opacity=".18"/>
        <rect x="-52" y="34" width="60" height="6" rx="3" fill="{ink}" opacity=".18"/>
        <rect x="-52" y="58" width="38" height="14" rx="7" fill="{blue}" opacity=".9"/>
      </g>
    </g>
  </g>

  <!-- sheet 3 : WORKS (right) -->
  <g transform="translate(274 138) rotate(13)">
    <g>
      <animateTransform attributeName="transform" type="translate" values="0 0; 0 -6; 0 0" dur="5.2s" repeatCount="indefinite" begin="1.4s"/>
      <g filter="url(#sheetShadow)">
        <rect x="-70" y="-91" width="140" height="182" rx="6" fill="{p["sheet"]}"/>
        <rect x="-61" y="-82" width="122" height="164" rx="3" fill="none" stroke="{p["line"]}" stroke-width="1"/>
        <text x="52" y="-57" text-anchor="end" font-size="10" font-weight="700" letter-spacing="2" fill="{hint}">WORKS</text>
        <text x="-52" y="-57" font-size="10" font-weight="700" fill="{hint}">03</text>
        <rect x="-52" y="-36" width="46" height="46" rx="10" fill="{yellow}"/>
        {mascot(-29, -13, 15, p, outline=False)}
        <rect x="-52" y="26" width="104" height="8" rx="4" fill="{ink}" opacity=".80"/>
        <rect x="-52" y="44" width="80" height="6" rx="3" fill="{ink}" opacity=".26"/>
        <rect x="-52" y="58" width="94" height="6" rx="3" fill="{ink}" opacity=".20"/>
        <rect x="-52" y="72" width="66" height="6" rx="3" fill="{ink}" opacity=".20"/>
      </g>
    </g>
  </g>

  <!-- sheet 2 : COVER (center, on top) -->
  <g transform="translate(185 103) rotate(2)">
    <g>
      <animateTransform attributeName="transform" type="translate" values="0 0; 0 -4; 0 0" dur="6.2s" repeatCount="indefinite" begin="0.9s"/>
      <g filter="url(#sheetShadow)">
        <rect x="-70" y="-91" width="140" height="182" rx="6" fill="url(#gCover)"/>
        <text x="-52" y="-58" font-size="9" font-weight="700" letter-spacing="2.4" fill="#ffffff" opacity=".82">SELECTED</text>
        <text x="52" y="-58" text-anchor="end" font-size="9" font-weight="700" letter-spacing="1.2" fill="#ffffff" opacity=".82">2026</text>
        <text x="0" y="22" text-anchor="middle" font-size="50" font-weight="900" letter-spacing="1" fill="#ffffff">XM</text>
        <text x="0" y="46" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="3.4" fill="#ffffff" opacity=".85">PORTFOLIO</text>
        <line x1="-52" y1="62" x2="52" y2="62" stroke="#ffffff" stroke-width="1" opacity=".4"/>
        <text x="-52" y="82" font-size="10" font-weight="600" fill="#ffffff" opacity=".85">XM-DMW</text>
        <text x="52" y="82" text-anchor="end" font-size="10" font-weight="600" fill="#ffffff" opacity=".85">XMDMW</text>
      </g>
    </g>
  </g>

  <!-- folder front -->
  <g filter="url(#folderShadow)">
    <rect x="0" y="158.3" width="370" height="218.7" rx="18" fill="url(#gFront)"/>
  </g>
  <rect x="3" y="161" width="364" height="9" rx="4.5" fill="#ffffff" opacity=".22"/>

  <!-- label -->
  <g class="dm" fill="#ffffff">
    <text x="118" y="276" font-size="21" font-weight="850" letter-spacing=".4" fill="#ffffff">Selected Works</text>
    {barcode(118, 288, 122, 16, "#ffffff", 0.92)}
    <text x="118" y="328" font-size="13" font-weight="650" letter-spacing="3" fill="#ffffff" opacity=".88">2026 — 2027</text>
  </g>

  <!-- paperclip -->
  <g transform="translate(47 137) scale(0.86)">
    <path d="M5 28V19a15 15 0 0 1 30 0v60a11 11 0 1 1-22 0V29a6 6 0 1 1 12 0v41" fill="none" stroke="#536582" stroke-width="6" stroke-linecap="round"/>
    <path d="M5 28V19a15 15 0 0 1 30 0v60a11 11 0 1 1-22 0V29a6 6 0 1 1 12 0v41" fill="none" stroke="url(#chrome)" stroke-width="5" stroke-linecap="round"/>
  </g>

  <!-- 小魔贴纸（会摇晃 + 眨眼）-->
  <g transform="translate(316 190) rotate(14)">
    <g>
      <animateTransform attributeName="transform" type="rotate" values="-5;5;-5" dur="5.5s" repeatCount="indefinite"/>
      <g filter="url(#stickerShadow)">
        {mascot(0, 0, 42, p, outline=True, animate=True)}
      </g>
    </g>
  </g>

  <!-- glint -->
  <g transform="translate(330 176) scale(0.52)" fill="#ffffff">
    <path d="M22 10Q22 34 2 35q19 1 20 24 3-22 21-24-18-2-21-25M48 0q0 14-12 15 10 1 12 16 1-14 12-16Q49 14 48 0">
      <animate attributeName="opacity" values=".25;1;.25" dur="3.2s" repeatCount="indefinite"/>
    </path>
  </g>
</g>

<!-- ============ handwritten notes ============ -->
<g transform="translate(824 600) rotate(-5)">
  <text class="pen" font-size="46" fill="{blue}">Open me!</text>
  <path d="M 148 16 C 140 58 80 88 -28 84 M -8 68 L -30 84 L -4 96" fill="none" stroke="{blue}" stroke-width="5.3" stroke-linecap="round" stroke-linejoin="round">
    <animateTransform attributeName="transform" type="translate" values="0 0; -4 3; 0 0" dur="2.8s" repeatCount="indefinite"/>
  </path>
</g>

<g transform="translate(96 714) rotate(-4)">
  <rect x="-6" y="0" width="128" height="12" rx="6" fill="{yellow}" opacity=".9"/>
  <text class="pen" font-size="40" fill="{blue}">Hello!</text>
</g>
<text class="dm" x="1136" y="744" text-anchor="end" font-size="13" font-weight="600" letter-spacing="2.6" fill="{p["foot"]}">XMDMW · 2026</text>
</svg>
'''


# --------------------------------------------------------------------------- #
# 打字机字幕（第一版风格：居中蓝色逐字 + 光标）
# --------------------------------------------------------------------------- #


def char_adv(ch: str, fs: float) -> float:
    o = ord(ch)
    if 0x2E80 <= o <= 0x9FFF or ch in "，。！？：；、":
        return fs * 1.0
    if ch == " ":
        return fs * 0.28
    if ch == "·":
        return fs * 0.36
    if ch in "—…":
        return fs * 1.0
    if ch in "ilI1.,:;|!'\"":
        return fs * 0.30
    if ch in "mwMW@":
        return fs * 0.86
    if ch.isupper():
        return fs * 0.66
    if ch.isdigit():
        return fs * 0.58
    if ch in "-_":
        return fs * 0.36
    return fs * 0.56


def build_typing(p: dict, dark: bool) -> str:
    dm = b64_font("dm-sans.woff2")
    styles = font_style(dm)
    fs, W, H, cy = 30, 1200, 76, 48
    phrases = CONFIG["phrases"]
    window = 3.4
    cycle = window * len(phrases)
    col = p["typing"]

    parts = []
    for k, phrase in enumerate(phrases):
        start = k * window
        advs = [char_adv(c, fs) for c in phrase]
        total = sum(advs)
        x = (W - total) / 2
        for i, ch in enumerate(phrase):
            t_in = (start + 0.12 + i * 0.045) / cycle
            t_on = t_in + 0.012
            t_hold = (start + window - 0.24) / cycle
            t_off = (start + window - 0.06) / cycle
            e = html.escape(ch)
            parts.append(
                f'<text class="dm" x="{x:.1f}" y="{cy}" font-size="{fs}" font-weight="600" fill="{col}" opacity="0">'
                f'{e}<animate attributeName="opacity" values="0;0;1;1;0;0" '
                f'keyTimes="0;{t_in:.5f};{t_on:.5f};{t_hold:.5f};{t_off:.5f};1" '
                f'dur="{cycle:.2f}s" repeatCount="indefinite"/></text>'
            )
            x += advs[i]
        t_a = (start + 0.06) / cycle
        t_b = (start + window - 0.12) / cycle
        t_b2 = (start + window - 0.04) / cycle
        parts.append(
            f'<rect x="{x + 7:.1f}" y="{cy - fs * 0.86:.1f}" width="2.6" height="{fs * 1.06:.1f}" rx="1.3" fill="{col}" opacity="0">'
            f'<animate attributeName="opacity" values="0;0;1;1;0;0" '
            f'keyTimes="0;{t_a:.5f};{t_a + 0.01:.5f};{t_b:.5f};{t_b2:.5f};1" '
            f'dur="{cycle:.2f}s" repeatCount="indefinite"/></rect>'
        )

    body = "\n".join(parts)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 76" width="1200" height="76" role="img" aria-label="XM-DMW 的打字机字幕">
<title>在写代码，也在好好长大。</title>
<defs>{styles}</defs>
{body}
</svg>
'''


# --------------------------------------------------------------------------- #
# 「今日小签」—— 保留 v2 创意，配色回到纸白/电光蓝/黄
# --------------------------------------------------------------------------- #


def build_card(idx: int, p: dict, dark: bool) -> str:
    dm = b64_font("dm-sans.woff2")
    cn7 = b64_font("noto-serif-sc-700.ttf")
    cn9 = b64_font("noto-serif-sc-900.ttf")
    styles = font_style(dm, None, cn7, cn9)
    W, H = 360, 430

    specs = {
        1: dict(g0="#4f86ff", g1="#1636a8", fg="#ffffff", sub="#dbe6ff", accent="#ffda37",
                border="#1f45c9", big="写代码", small="内耗", icon="code",
                eyebrow="今日小签 · 01"),
        2: dict(g0="#ffffff", g1="#f3f2ee", fg="#191a1c", sub="#676869", accent="#285bff",
                border="#dfdfdb", big="拆东西", small="想太多", icon="spark",
                eyebrow="今日小签 · 02"),
        3: dict(g0="#ffda37", g1="#ffd01f", fg="#191a1c", sub="#4a4a2f", accent="#285bff",
                border="#d9b62a", big="早睡", small="熬夜", icon="moon",
                eyebrow="今日小签 · 03"),
    }
    s = specs[idx]
    if dark and idx == 2:
        s = dict(s, g0="#1d1f24", g1="#16181c", fg="#f3efe6", sub="#9b9da6", accent="#7ea2ff", border="#2b2d33")

    if s["icon"] == "code":
        icon = (f'<circle cx="294" cy="356" r="34" fill="none" stroke="{s["accent"]}" stroke-width="2.4"/>'
                f'<text class="dm" x="294" y="366" text-anchor="middle" font-size="24" font-weight="700" fill="{s["accent"]}">&lt;/&gt;</text>')
    elif s["icon"] == "spark":
        icon = '<path d="M294 326 l7.5 18 l18 7.5 l-18 7.5 l-7.5 18 l-7.5 -18 l-18 -7.5 l18 -7.5 z" fill="' + s["accent"] + '"/>'
    else:
        icon = (f'<path d="M305 331 A 21 21 0 1 0 314 370 A 16 16 0 1 1 305 331 Z" fill="{s["accent"]}"/>'
                f'<path d="M322 336 l2.6 6.2 l6.2 2.6 l-6.2 2.6 l-2.6 6.2 l-2.6 -6.2 l-6.2 -2.6 l6.2 -2.6 z" fill="{s["accent"]}"/>')

    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{html.escape(s["eyebrow"])}：宜 {html.escape(s["big"])}，忌 {html.escape(s["small"])}">
<title>{html.escape(s["eyebrow"])} · 宜{html.escape(s["big"])} 忌{html.escape(s["small"])}</title>
<defs>{styles}
<linearGradient id="cardBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{s["g0"]}"/><stop offset="1" stop-color="{s["g1"]}"/></linearGradient>
<clipPath id="cardClip"><rect x="1.5" y="1.5" width="{W - 3}" height="{H - 3}" rx="22"/></clipPath>
</defs>
<rect x="1.5" y="1.5" width="{W - 3}" height="{H - 3}" rx="22" fill="url(#cardBg)" stroke="{s["border"]}" stroke-width="3"/>

<g clip-path="url(#cardClip)">
  <text class="cn" x="318" y="424" text-anchor="end" font-size="236" font-weight="900" fill="{s["fg"]}" opacity=".055">宜</text>
</g>

<g class="dm">
  <text class="cn" x="28" y="56" font-size="16" font-weight="700" letter-spacing="3" fill="{s["sub"]}">{html.escape(s["eyebrow"])}</text>
  <text x="332" y="56" text-anchor="end" font-size="12" font-weight="700" letter-spacing="2.6" fill="{s["sub"]}">{CONFIG["username"]}</text>

  <text class="cn" x="28" y="238" font-size="70" font-weight="900" fill="{s["accent"]}">宜 <tspan fill="{s["fg"]}">{html.escape(s["big"])}</tspan></text>
  <text class="cn" x="28" y="318" font-size="50" font-weight="700" fill="{s["fg"]}" opacity=".82">忌 <tspan opacity=".85">{html.escape(s["small"])}</tspan></text>

  {icon}

  <text x="28" y="394" font-size="14" font-weight="700" letter-spacing="2.2" fill="{s["sub"]}">{CONFIG["username"]} · 今日签</text>
</g>
</svg>
'''


# --------------------------------------------------------------------------- #
# 工具箱 chips
# --------------------------------------------------------------------------- #


def build_stack(p: dict, dark: bool) -> str:
    dm = b64_font("dm-sans.woff2")
    styles = font_style(dm)
    items = CONFIG["skills"]
    fs, gap, pad = 20, 12, 40
    rows = [items[:5], items[5:]]
    H = 144
    parts = []
    y = 14
    for row in rows:
        widths = [text_w(s, fs) + pad for s in row]
        total = sum(widths) + gap * (len(row) - 1)
        x = (1200 - total) / 2
        for it, w in zip(row, widths):
            parts.append(f'<rect x="{x:.1f}" y="{y}" width="{w:.1f}" height="48" rx="24" fill="{p["chip"]}" stroke="{p["chip_line"]}" stroke-width="1.8"/>')
            parts.append(f'<text class="dm" x="{x + w / 2:.1f}" y="{y + 30.5:.1f}" text-anchor="middle" font-size="{fs}" font-weight="650" letter-spacing=".3" fill="{p["chip_text"]}">{html.escape(it)}</text>')
            x += w + gap
        y += 62
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 {H}" width="1200" height="{H}" role="img" aria-label="工具箱：{', '.join(items)}">
<title>工具箱</title>
<defs>{styles}</defs>
{''.join(parts)}
</svg>
'''


# --------------------------------------------------------------------------- #
# Logo / avatar（蓝底小魔徽章）
# --------------------------------------------------------------------------- #


def build_logo() -> str:
    dm = b64_font("dm-sans.woff2")
    styles = font_style(dm)
    p = LIGHT
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="XM-DMW 的小恶魔徽章">
<title>XM-DMW · 小恶魔徽章</title>
<defs>{styles}</defs>
<rect width="240" height="240" rx="54" fill="#285bff"/>
<g transform="translate(0 10)">
  {mascot(120, 118, 56, p, outline=True)}
</g>
<path d="M188 44 l4.6 11 l11 4.6 l-11 4.6 l-4.6 11 l-4.6 -11 l-11 -4.6 l11 -4.6 z" fill="#ffda37"/>
<path d="M52 62 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 z" fill="#ffffff" opacity=".85"/>
</svg>
'''


# --------------------------------------------------------------------------- #
# 「我的项目」两枚卡片 + 校园跑业务广告位（自包含配色，浅/深色页面通用）
# --------------------------------------------------------------------------- #


def build_project(idx: int) -> str:
    dm = b64_font("dm-sans.woff2")
    styles = font_style(dm)
    W, H = 560, 420
    if idx == 1:
        bg, bd, ink, sub, accent = "#fffdf4", "#e6e0cf", "#191a1c", "#70766f", "#285bff"
        chip_bg, chip_bd, chip_tx = "#eef4ff", "#c9d8ff", "#285bff"
        body_tx = "#3f4642"
        chip_label = "01 · 课程项目"
        title = "星云校园卡管理系统"
        en = "NEBULA CAMPUS CARD SYSTEM"
        bullets = ["Web 界面版 + C 语言核心版",
                   "真实文件工作台：读写 data.dat / liushui.json",
                   "浏览器内充值 · 消费 · 挂失 · 写回原文件"]
        tags = ["Python", "C", "文件读写", "本地优先"]
        foot = "信息系统设计 · 课程项目"
        tsize, ty = 40, 118
        bsize, bstart, bstep = 18, 206, 34
    else:
        bg, bd, ink, sub, accent = "#0e1b2c", "#274662", "#e8f1ff", "#7f9ab5", "#3fe0c5"
        chip_bg, chip_bd, chip_tx = "#13293f", "#2b4a66", "#7fc6ff"
        body_tx = "#cfe0f2"
        chip_label = "02 · 桌面工具"
        title = "TTTLs 战前优化"
        en = "TTTLs GAMEBOOST · v2.0.2"
        bullets = ["CPU / 内存 / 显卡 实时监控", "无畏契约 FPS 估算（估算）",
                   "一键后台清场 · 高性能电源", "启动游戏 · 还原电源 · 日志"]
        tags = ["C#", "WinForms", "Windows", "游戏优化"]
        foot = "Windows 原生 · 本地小工具"
        tsize, ty = 38, 114
        bsize, bstart, bstep = 16.5, 190, 30

    chip_w = text_w(chip_label, 13) + 34
    parts = [f'<rect x="1.5" y="1.5" width="{W - 3}" height="{H - 3}" rx="24" fill="{bg}" stroke="{bd}" stroke-width="3"/>']
    parts.append(f'<rect x="36" y="32" width="{chip_w:.1f}" height="32" rx="16" fill="{chip_bg}" stroke="{chip_bd}" stroke-width="1.5"/>')
    parts.append(f'<text class="dm" x="{36 + chip_w / 2:.1f}" y="53" text-anchor="middle" font-size="13" font-weight="700" fill="{chip_tx}">{html.escape(chip_label)}</text>')
    parts.append(f'<g transform="translate(504 50)" fill="{accent}"><path d="M0 -11 L3 -3 L11 0 L3 3 L0 11 L-3 3 L-11 0 L-3 -3 Z"/></g>')
    parts.append(f'<text class="dm" x="36" y="{ty}" font-size="{tsize}" font-weight="900" fill="{ink}">{html.escape(title)}</text>')
    parts.append(f'<text class="dm" x="36" y="{ty + 28}" font-size="11" font-weight="700" letter-spacing="3" fill="{sub}">{html.escape(en)}</text>')
    parts.append(f'<line x1="36" y1="{ty + 48}" x2="{W - 36}" y2="{ty + 48}" stroke="{bd}" stroke-width="1.5"/>')

    y = bstart
    for b in bullets:
        parts.append(f'<circle cx="44" cy="{y - 6}" r="4" fill="{accent}"/>')
        parts.append(f'<text class="dm" x="58" y="{y}" font-size="{bsize}" font-weight="600" fill="{body_tx}">{html.escape(b)}</text>')
        y += bstep

    tag_y, tx = 338, 36
    for tg in tags:
        w = text_w(tg, 15) + 30
        parts.append(f'<rect x="{tx:.1f}" y="{tag_y}" width="{w:.1f}" height="34" rx="17" fill="{chip_bg}" stroke="{chip_bd}" stroke-width="1.5"/>')
        parts.append(f'<text class="dm" x="{tx + w / 2:.1f}" y="{tag_y + 22}" text-anchor="middle" font-size="15" font-weight="650" fill="{chip_tx}">{html.escape(tg)}</text>')
        tx += w + 10
    parts.append(f'<text class="dm" x="36" y="{H - 20}" font-size="13" font-weight="600" fill="{sub}">{html.escape(foot)}</text>')

    if idx == 2:
        parts.append(f'''
<g>
  <rect x="350" y="92" width="176" height="224" rx="16" fill="#0a1626" stroke="#23445f" stroke-width="1.6"/>
  <circle cx="438" cy="150" r="33" fill="none" stroke="#1b3a4f" stroke-width="7"/>
  <circle cx="438" cy="150" r="33" fill="none" stroke="#3fe0c5" stroke-width="7" stroke-linecap="round" stroke-dasharray="146 62" transform="rotate(-90 438 150)"/>
  <text class="dm" x="438" y="158" text-anchor="middle" font-size="30" font-weight="900" fill="#e8fff8">417</text>
  <text class="dm" x="438" y="176" text-anchor="middle" font-size="9" font-weight="700" letter-spacing="2" fill="#7fb7c9">FPS</text>
  <rect x="360" y="206" width="48" height="42" rx="8" fill="#102a3e"/>
  <rect x="414" y="206" width="48" height="42" rx="8" fill="#102a3e"/>
  <rect x="468" y="206" width="48" height="42" rx="8" fill="#102a3e"/>
  <text class="dm" x="384" y="222" text-anchor="middle" font-size="9" fill="#7f9ab5">CPU</text>
  <text class="dm" x="438" y="222" text-anchor="middle" font-size="9" fill="#7f9ab5">内存</text>
  <text class="dm" x="492" y="222" text-anchor="middle" font-size="9" fill="#7f9ab5">显卡</text>
  <text class="dm" x="384" y="242" text-anchor="middle" font-size="14" font-weight="700" fill="#e8f1ff">4%</text>
  <text class="dm" x="438" y="242" text-anchor="middle" font-size="14" font-weight="700" fill="#e8f1ff">31%</text>
  <text class="dm" x="492" y="242" text-anchor="middle" font-size="14" font-weight="700" fill="#e8f1ff">0%</text>
  <rect x="360" y="262" width="156" height="30" rx="15" fill="#35dfc4"/>
  <text class="dm" x="438" y="282" text-anchor="middle" font-size="14" font-weight="800" fill="#08251f">一键清场</text>
</g>''')

    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{html.escape(title)}">'
            f'<title>{html.escape(title)}</title><defs>{styles}</defs>{"".join(parts)}</svg>\n')


def build_ad() -> str:
    dm = b64_font("dm-sans.woff2")
    styles = font_style(dm)
    W, H = 1200, 260
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="校园跑业务：没空跑？不想跑？交给我。省时、省心、稳定、量大从优；来 GitHub 找我聊。">
<title>校园跑业务</title>
<defs>{styles}</defs>
<rect x="2" y="2" width="{W - 4}" height="{H - 4}" rx="28" fill="#ffda37"/>
<circle cx="1092" cy="36" r="92" fill="#ffcb1e"/>
<text class="dm" x="58" y="52" font-size="15" font-weight="700" letter-spacing="4" fill="#285bff">BUSINESS · 校园跑</text>
<text class="dm" x="54" y="142" font-size="72" font-weight="900" letter-spacing="2" fill="#191a1c">校园跑业务</text>
<text class="dm" x="58" y="188" font-size="27" font-weight="700" fill="#191a1c">没空跑？不想跑？交给我。</text>
<text class="dm" x="58" y="226" font-size="17" font-weight="600" fill="#4a4a2f">省时 · 省心 · 稳定 · 量大从优</text>
<g>
  <rect x="770" y="66" width="372" height="86" rx="43" fill="#285bff"/>
  <text class="dm" x="956" y="121" text-anchor="middle" font-size="30" font-weight="800" fill="#ffffff">来 GitHub 找我聊 →</text>
  <text class="dm" x="956" y="196" text-anchor="middle" font-size="16" font-weight="600" fill="#191a1c">提个 Issue，标题写「校园跑」</text>
</g>
</svg>
'''


# --------------------------------------------------------------------------- #
# README + 本地预览
# --------------------------------------------------------------------------- #


def stats_url(kind: str, p: dict) -> str:
    u = CONFIG["username"]
    common = f"hide_border=true&bg_color={p['s_bg']}&title_color={p['s_title']}&text_color={p['s_text']}&icon_color={p['s_icon']}"
    if kind == "stats":
        return f"https://github-readme-stats.vercel.app/api?username={u}&show_icons=true&rank_icon=github&include_all_commits=true&{common}"
    return f"https://github-readme-stats.vercel.app/api/top-langs/?username={u}&layout=compact&langs_count=8&{common}"


def build_body(preview: bool = False) -> str:
    c = CONFIG
    u = c["username"]
    l, d = LIGHT, DARK
    stats_light, stats_dark = stats_url("stats", l), stats_url("stats", d)
    lang_light, lang_dark = stats_url("langs", l), stats_url("langs", d)
    ab = "assets" if preview else c["asset_base"]
    sb = c["snake_base"]
    hover = html.escape(c["name_hover"], quote=True)

    if preview:
        snake_block = '<p align="center"><sub>🐍 贡献小蛇：首次推送后由 GitHub Actions 生成，这里先留白。</sub></p>'
        stats_block = '''<p align="center">
  <span style="display:inline-block;width:49%;padding:28px 0;border:1px dashed #c8ccd2;border-radius:8px;color:#676869">GitHub Stats 卡片（推送后自动显示）</span>
  <span style="display:inline-block;width:41%;padding:28px 0;border:1px dashed #c8ccd2;border-radius:8px;color:#676869">Top Languages 卡片</span>
</p>'''
    else:
        snake_block = f'''<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="{sb}/github-snake-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="{sb}/github-snake.svg">
    <img src="{sb}/github-snake.svg" width="100%" alt="Contribution snake">
  </picture>
</p>'''
        stats_block = f'''<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="{stats_dark}">
    <source media="(prefers-color-scheme: light)" srcset="{stats_light}">
    <img src="{stats_light}" width="49%" alt="GitHub Stats">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="{lang_dark}">
    <source media="(prefers-color-scheme: light)" srcset="{lang_light}">
    <img src="{lang_light}" width="41%" alt="Top Languages">
  </picture>
</p>'''

    return f'''<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="{ab}/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="{ab}/hero-light.svg">
    <img src="{ab}/hero-light.svg" alt="XM-DMW · My Portfolio —— 蓝色文件夹、小恶魔贴纸与手写 Open me!" width="100%">
  </picture>
</div>

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="{ab}/typing-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="{ab}/typing-light.svg">
    <img src="{ab}/typing-light.svg" alt="在写代码，也在好好长大。" width="100%">
  </picture>
</div>

<p align="center">
  <a href="https://github.com/{u}" title="{hover}"><b>XM-DMW</b></a>
  &nbsp;<sub>· 鼠标放我名字上试试</sub>
</p>

<p align="center">
  <a href="https://xm-dmw.github.io/XM-DMW/" target="_blank" rel="noopener"><b>🌐 在线主页 · 不用登录 GitHub 也能看</b></a>
</p>

<br>

<details>
<summary><b>📂 Open me! · 今日小签</b>&nbsp;&nbsp;<sub>点开抽三签</sub></summary>
<br>

<div align="center">
  <a href="https://github.com/{u}?tab=repositories"><picture><source media="(prefers-color-scheme: dark)" srcset="{ab}/card-01-dark.svg"><img src="{ab}/card-01-light.svg" width="30%" alt="今日小签 01：宜写代码，忌内耗"></picture></a>
  <a href="https://github.com/{u}?tab=stars"><picture><source media="(prefers-color-scheme: dark)" srcset="{ab}/card-02-dark.svg"><img src="{ab}/card-02-light.svg" width="30%" alt="今日小签 02：宜拆东西，忌想太多"></picture></a>
  <a href="https://github.com/{u}"><picture><source media="(prefers-color-scheme: dark)" srcset="{ab}/card-03-dark.svg"><img src="{ab}/card-03-light.svg" width="30%" alt="今日小签 03：宜早睡，忌熬夜"></picture></a>
</div>

<p align="center"><sub>宜 写代码 · 宜 拆东西 · 宜 早睡 —— <b>小恶魔</b></sub></p>

</details>

<br>

<h3 align="center">🌱 关于我</h3>

<p align="center">
  XMDMW 是我小学创的第一个游戏的名字。<br>
  喜欢把想法做成能跑的东西：自动化、小工具，还有一点点逆向。<br>
  最近在折腾：<b>星云校园卡管理系统</b>、<b>TTTLs 战前优化</b>，还有自己的<b>校园跑小业务</b>。
</p>

<br>

<h3 align="center">🚀 我的项目</h3>

<div align="center">
  <a href="https://xm-dmw.github.io/XM-DMW/projects/xingyun-file.html"><img src="{ab}/project-01.svg" width="48%" alt="星云校园卡管理系统 · 真实文件工作台 —— 在浏览器里读写 data.dat 与 liushui.json"></a>
  <img src="{ab}/project-02.svg" width="48%" alt="TTTLs 战前优化（TTTLs GAMEBOOST v2.0.2）—— Windows 游戏前清场与监控小工具">
</div>

<p align="center"><sub>点开星云校园卡项目，可以直接在浏览器里读写 data.dat 与 liushui.json · 源码已开源：<a href="https://github.com/XM-DMW/xingyun-campus-card">XM-DMW/xingyun-campus-card</a></sub></p>

<br>

<h3 align="center">📣 校园跑业务</h3>

<p align="center">
  <a href="https://github.com/{u}/{u}/issues/new?title=%E6%A0%A1%E5%9B%AD%E8%B7%91%E5%92%A8%E8%AF%A2"><img src="{ab}/ad-campus-run.svg" width="100%" alt="校园跑业务：没空跑？不想跑？交给我。省时、省心、稳定、量大从优；来 GitHub 找我聊，提个 Issue 标题写「校园跑」。"></a>
</p>

<br>

<h3 align="center">📊 GitHub 数据</h3>

{stats_block}

<h3 align="center">🧰 工具箱</h3>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="{ab}/stack-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="{ab}/stack-light.svg">
    <img src="{ab}/stack-light.svg" alt="工具箱" width="100%">
  </picture>
</p>

<h3 align="center">🐍 贡献小蛇</h3>

{snake_block}

<p align="center"><sub>© 2026 XM-DMW &nbsp;·&nbsp; 小恶魔</sub></p>
'''


def build_preview() -> str:
    body = build_body(preview=True)
    return f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>XM-DMW · GitHub 主页预览</title>
<style>
  :root {{ color-scheme: light; }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; background: #ffffff; color: #1f2328;
         font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", "PingFang SC", "Microsoft YaHei", sans-serif;
         font-size: 16px; line-height: 1.5; }}
  .topbar {{ height: 64px; background: #24292f; display: flex; align-items: center; padding: 0 24px; color: #fff; }}
  .topbar b {{ font-size: 15px; margin-right: 16px; }}
  .topbar span {{ font-size: 13px; color: #a8b3bc; margin-left: 18px; }}
  .wrap {{ max-width: 1012px; margin: 0 auto; padding: 24px 32px 64px; }}
  .readme {{ border: 1px solid #d0d7de; border-radius: 6px; padding: 32px; }}
  .readme h3 {{ font-size: 1.25em; font-weight: 600; border-bottom: 1px solid #d8dee4; padding-bottom: .3em; margin: 24px 0 16px; }}
  .readme p {{ margin: 0 0 16px; }}
  .readme img {{ max-width: 100%; vertical-align: middle; }}
  .readme details {{ margin-bottom: 16px; }}
  .readme summary {{ cursor: pointer; }}
  .readme sub {{ font-size: 0.75em; color: #57606a; }}
  .readme a {{ color: inherit; text-decoration: none; }}
  .hint {{ color: #57606a; font-size: 13px; max-width: 1012px; margin: 16px auto 0; padding: 0 32px; }}
  @media (prefers-color-scheme: dark) {{
    :root {{ color-scheme: dark; }}
    body {{ background: #0d1117; color: #e6edf3; }}
    .topbar {{ background: #0d1117; border-bottom: 1px solid #21262d; }}
    .readme {{ border-color: #30363d; }}
    .readme h3 {{ border-bottom-color: #21262d; }}
    .readme sub, .hint {{ color: #8b949e; }}
  }}
</style>
</head>
<body>
<div class="topbar"><b>◍ GitHub</b><span>本地预览 · XM-DMW · My Portfolio</span></div>
<div class="wrap"><div class="readme">
{body}
</div></div>
<p class="hint">提示：把鼠标放到「XM-DMW」名字上会有悬停介绍；这是本地预览，真实效果以推送到 GitHub 后为准（深色模式会自动切换 dark 版素材）。</p>
</body>
</html>
'''


# --------------------------------------------------------------------------- #
# main
# --------------------------------------------------------------------------- #


def write(path: pathlib.Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", action="store_true", help="只重生成 preview.html")
    args = ap.parse_args()

    if not args.preview:
        ASSETS.mkdir(parents=True, exist_ok=True)
        write(ASSETS / "hero-light.svg", build_hero(LIGHT, False))
        write(ASSETS / "hero-dark.svg", build_hero(DARK, True))
        write(ASSETS / "typing-light.svg", build_typing(LIGHT, False))
        write(ASSETS / "typing-dark.svg", build_typing(DARK, True))
        for i in (1, 2, 3):
            write(ASSETS / f"card-0{i}-light.svg", build_card(i, LIGHT, False))
            write(ASSETS / f"card-0{i}-dark.svg", build_card(i, DARK, True))
        write(ASSETS / "stack-light.svg", build_stack(LIGHT, False))
        write(ASSETS / "stack-dark.svg", build_stack(DARK, True))
        write(ASSETS / "logo.svg", build_logo())
        write(ASSETS / "project-01.svg", build_project(1))
        write(ASSETS / "project-02.svg", build_project(2))
        write(ASSETS / "ad-campus-run.svg", build_ad())
        readme = "<!-- XM-DMW · My Portfolio 主页。本文件与 assets/ 由 build_profile.py 生成：改内容请改脚本顶部 CONFIG 后重新运行。 -->\n\n" + build_body()
        write(ROOT / "README.md", readme)

    write(ROOT / "preview.html", build_preview())
    for f in sorted(ASSETS.glob("*.svg")):
        print(f"{f.name:24s} {f.stat().st_size / 1024:7.1f} KB")
    print(f"README.md                {(ROOT / 'README.md').stat().st_size / 1024:7.1f} KB")
    print(f"preview.html             {(ROOT / 'preview.html').stat().st_size / 1024:7.1f} KB")


if __name__ == "__main__":
    main()
