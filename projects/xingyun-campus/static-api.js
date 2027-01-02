/* 星云校园卡 · 静态演示后端（static-api.js）
 *
 * 课程项目的 Web 界面版原本由 FuWuQi.py（Python 标准库）提供 /api/* 接口。
 * GitHub Pages 只能托管静态文件，所以这里在浏览器里按 FuWuQi.py 的契约把全部接口
 * 重新实现一遍：数据来自随页面发布的 data.dat（C 核心版同格式）与 liushui.json，
 * 只读取一次放进内存，之后所有读写都发生在这份内存副本里。
 *
 * 约定与 FuWuQi.py 保持一致：
 *   - 自定义变量、函数与 JSON 字段使用中文拼音首字母大写；
 *   - 响应统一为 {"ChengGong": 布尔, "XiaoXi": 提示, "ShuJu": 数据}；
 *   - 未登录 401、越权 403、业务校验失败 400、成功 200；
 *   - 会话只保存在本页面内存里（变量），刷新页面或退出后重新载入原始演示数据。
 *
 * 本文件必须放在 JiaoHu.js 之前加载：它只覆写本页的 window.fetch，
 * 拦截以 /api/ 开头的同源请求（"/api/DengLu"、绝对 URL、"api/DengLu" 均可），
 * 其它请求一律交还给浏览器原生 fetch。不会向任何服务器发送 /api 请求。
 */
(function () {
  "use strict";

  /* -------------------- 基础常量（与 FuWuQi.py 一致） -------------------- */
  var ZuiDaYongHuShu = 100;
  var ZuiDaXiaoYuanKaShu = 100;
  var ZiFuChuanChangDu = 32;
  var KaHaoChangDu = 12;
  var ZuiDaYuEFen = 1000000;          // 10000.00 元，以“分”为单位
  var JueSeGuanLiYuan = 1;
  var JueSeYeWuYuan = 2;
  var JueSeKaYongHu = 3;
  var KaZhengChang = 1;
  var KaGuaShi = 2;
  var JueSeMingChengBiao = { 1: "管理员", 2: "业务员", 3: "学生" };
  var ZhuangTaiMingChengBiao = { 1: "正常", 2: "已挂失" };
  var ZhiFuFangShiBiao = ["微信支付", "支付宝", "银行卡", "校园充值机"];

  /* -------------------- 原始数据读取地址（与本脚本同目录） -------------------- */
  var YuanShiFetch = window.fetch.bind(window);
  var BenJiaoBenDiZhi = (document.currentScript && document.currentScript.src) || window.location.href;
  var ShuJuWenJianDiZhi = new URL("data.dat", BenJiaoBenDiZhi).href;
  var LiuShuiWenJianDiZhi = new URL("liushui.json", BenJiaoBenDiZhi).href;
  var WenBenBianMaQi = new TextEncoder();
  var WenBenJieMaQi = new TextDecoder("utf-8", { fatal: false });

  /* -------------------- 内存数据（每次打开页面重新载入） -------------------- */
  var YongHuLieBiao = [];
  var XiaoYuanKaLieBiao = [];
  var LiuShuiLieBiao = [];
  var XiaYiLiuShuiHao = 1;
  var HuiHuaBianHao = null;           // 当前登录用户编号；null 表示未登录
  var JiaZaiCuoWu = null;

  /* -------------------- 业务错误类型（对应 FuWuQi.py 的三个异常） -------------------- */
  function YeWuCuoWu(XiaoXi) { this.name = "YeWuCuoWu"; this.message = XiaoXi; }
  YeWuCuoWu.prototype = Object.create(Error.prototype);
  function QuanXianCuoWu(XiaoXi) { this.name = "QuanXianCuoWu"; this.message = XiaoXi; }
  QuanXianCuoWu.prototype = Object.create(Error.prototype);
  function WeiDengLu(XiaoXi) { this.name = "WeiDengLu"; this.message = XiaoXi; }
  WeiDengLu.prototype = Object.create(Error.prototype);

  /* -------------------- 金额、字符串与时间工具 -------------------- */
  function BuLing(Shu) { return String(Shu).padStart(2, "0"); }

  function JinEWen(Fen) {
    var Zhi = Math.trunc(Number(Fen) || 0);
    var Qian = Zhi < 0 ? "-" : "";
    var JueDui = Math.abs(Zhi);
    return Qian + Math.floor(JueDui / 100) + "." + BuLing(JueDui % 100);
  }

  function JieXiJinE(Zhi) {
    if (typeof Zhi === "boolean" || Zhi === null || Zhi === undefined) {
      throw new YeWuCuoWu("金额格式不正确，请输入最多两位小数的金额。");
    }
    var WenBen = String(Zhi).trim();
    var PiPei = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(WenBen);
    if (PiPei === null) throw new YeWuCuoWu("金额格式不正确，请输入最多两位小数的金额。");
    var Fen = parseInt(PiPei[1], 10) * 100 + parseInt((PiPei[2] || "").padEnd(2, "0"), 10);
    if (Fen <= 0) throw new YeWuCuoWu("金额必须大于 0.00 元。");
    if (Fen > ZuiDaYuEFen) throw new YeWuCuoWu("单笔金额不能超过 10000.00 元。");
    return Fen;
  }

  function HeFaZhangHao(ZhangHao) {
    var WenBen = String(ZhangHao);
    var ChangDu = Array.from(WenBen).length;
    return ChangDu >= 1 && ChangDu <= 20 && !/\s/.test(WenBen) && WenBen !== "0";
  }

  function HeFaMiMa(MiMa) {
    var WenBen = String(MiMa);
    var ChangDu = Array.from(WenBen).length;
    return ChangDu >= 1 && ChangDu <= 20 && !/\s/.test(WenBen);
  }

  /** 按 Unicode 码点截取前 N 个字符（对应 Python 的 str[:N]）。 */
  function QieQian(WenBen, ChangDu) {
    return Array.from(String(WenBen)).slice(0, ChangDu).join("");
  }

  /** 模拟 Python int() 的常见输入（数字、布尔、±整数字符串）。 */
  function ZhengShu(Zhi) {
    if (typeof Zhi === "boolean") return Zhi ? 1 : 0;
    if (typeof Zhi === "number") {
      if (!Number.isFinite(Zhi)) throw new Error("不是整数");
      return Math.trunc(Zhi);
    }
    if (typeof Zhi === "string") {
      var WenBen = Zhi.trim();
      if (!/^[+-]?\d+$/.test(WenBen)) throw new Error("不是整数");
      return Number(WenBen);
    }
    throw new Error("不是整数");
  }

  function GeShiRiQi(RiQi) {
    return RiQi.getFullYear() + "-" + BuLing(RiQi.getMonth() + 1) + "-" + BuLing(RiQi.getDate());
  }

  function GeShiFenZhong(RiQi) {
    return GeShiRiQi(RiQi) + " " + BuLing(RiQi.getHours()) + ":" + BuLing(RiQi.getMinutes());
  }

  function GeShiMiao(RiQi) {
    return GeShiFenZhong(RiQi) + ":" + BuLing(RiQi.getSeconds());
  }

  /** 在本地日期上加减天数（对应 Python 的 datetime ± timedelta(days=N)）。 */
  function PianYiTian(RiQi, TianShu) {
    var Xin = new Date(RiQi.getFullYear(), RiQi.getMonth(), RiQi.getDate(),
      RiQi.getHours(), RiQi.getMinutes(), RiQi.getSeconds());
    Xin.setDate(Xin.getDate() + TianShu);
    return Xin;
  }

  /** Python round(x, n)：四舍六入五成双。 */
  function SiSheWuChengShuang(Zhi, WeiShu) {
    var BeiShu = Math.pow(10, WeiShu);
    var ZhiFen = Zhi * BeiShu;
    var Xia = Math.floor(ZhiFen);
    var Cha = ZhiFen - Xia;
    var JieGuo;
    if (Math.abs(Cha - 0.5) < 1e-9) JieGuo = Xia % 2 === 0 ? Xia : Xia + 1;
    else JieGuo = Math.floor(ZhiFen + 0.5);
    return JieGuo / BeiShu;
  }

  /* -------------------- data.dat（小端序 CARDDB2）解析 -------------------- */
  function JieMaZiDuan(ZiJie, PianYi, ChangDu) {
    var MoWei = PianYi;
    var XianZhi = PianYi + ChangDu;
    while (MoWei < XianZhi && ZiJie[MoWei] !== 0) MoWei++;
    return WenBenJieMaQi.decode(ZiJie.subarray(PianYi, MoWei));
  }

  function JieXiShuJu(ZiJie) {
    if (ZiJie.length < 16) throw new Error("data.dat 长度不足，文件可能已损坏。");
    var MoShu = [67, 65, 82, 68, 68, 66, 50, 0]; // "CARDDB2\0"
    for (var i = 0; i < 8; i++) {
      if (ZiJie[i] !== MoShu[i]) throw new Error("data.dat 文件标识不正确，拒绝载入。");
    }
    var ShiTu = new DataView(ZiJie.buffer, ZiJie.byteOffset, ZiJie.byteLength);
    var YongHuShu = ShiTu.getInt32(8, true);
    var KaShu = ShiTu.getInt32(12, true);
    if (!(YongHuShu >= 1 && YongHuShu <= ZuiDaYongHuShu) || !(KaShu >= 0 && KaShu <= ZuiDaXiaoYuanKaShu)) {
      throw new Error("data.dat 文件头中的数量超出范围。");
    }
    var ChangDu = 16 + YongHuShu * 104 + KaShu * 32;
    if (ZiJie.length !== ChangDu) throw new Error("data.dat 长度与文件头记录数不一致。");

    var YongHuLieBiao = [];
    var PianYi = 16;
    for (var a = 0; a < YongHuShu; a++) {
      YongHuLieBiao.push({
        BianHao: ShiTu.getInt32(PianYi, true),
        ZhangHao: JieMaZiDuan(ZiJie, PianYi + 4, ZiFuChuanChangDu),
        MiMa: JieMaZiDuan(ZiJie, PianYi + 36, ZiFuChuanChangDu),
        XingMing: JieMaZiDuan(ZiJie, PianYi + 68, ZiFuChuanChangDu),
        JueSe: ShiTu.getInt32(PianYi + 100, true)
      });
      PianYi += 104;
    }
    var XiaoYuanKaLieBiao = [];
    for (var b = 0; b < KaShu; b++) {
      XiaoYuanKaLieBiao.push({
        KaHao: JieMaZiDuan(ZiJie, PianYi, KaHaoChangDu),
        YongHuBianHao: ShiTu.getInt32(PianYi + 12, true),
        YuEFen: Math.round(ShiTu.getFloat64(PianYi + 16, true) * 100),
        ZhuangTai: ShiTu.getInt32(PianYi + 24, true)
      });
      PianYi += 32;
    }

    /* 基本校验：与 FuWuQi.JianYanShuJu 的检查项对应。 */
    var BianHaoJi = {};
    var ZhangHaoJi = {};
    YongHuLieBiao.forEach(function (YongHu) {
      if (YongHu.BianHao <= 0 || BianHaoJi[YongHu.BianHao]) throw new Error("data.dat 中存在重复或非法用户编号。");
      if (!YongHu.ZhangHao || !HeFaZhangHao(YongHu.ZhangHao)) throw new Error("data.dat 中存在非法账号。");
      if (ZhangHaoJi[YongHu.ZhangHao]) throw new Error("data.dat 中存在重复账号。");
      if (!YongHu.MiMa || !YongHu.XingMing) throw new Error("data.dat 中存在空的密码或姓名。");
      if (!JueSeMingChengBiao[YongHu.JueSe]) throw new Error("data.dat 中存在非法角色。");
      BianHaoJi[YongHu.BianHao] = true;
      ZhangHaoJi[YongHu.ZhangHao] = true;
    });
    var YongHuBiao = {};
    YongHuLieBiao.forEach(function (YongHu) { YongHuBiao[YongHu.BianHao] = YongHu; });
    if (!YongHuBiao[1] || YongHuBiao[1].JueSe !== JueSeGuanLiYuan) throw new Error("data.dat 中缺少初始管理员。");
    var KaHaoJi = {};
    var ChiKaRenJi = {};
    XiaoYuanKaLieBiao.forEach(function (Ka) {
      if (!Ka.KaHao || KaHaoJi[Ka.KaHao]) throw new Error("data.dat 中存在重复或空卡号。");
      if (!YongHuBiao[Ka.YongHuBianHao]) throw new Error("data.dat 中存在没有对应持卡人的校园卡。");
      if (YongHuBiao[Ka.YongHuBianHao].JueSe !== JueSeKaYongHu) throw new Error("data.dat 中只有卡用户（学生）可以持卡。");
      if (ChiKaRenJi[Ka.YongHuBianHao]) throw new Error("data.dat 中同一用户存在多张校园卡。");
      if (Ka.ZhuangTai !== KaZhengChang && Ka.ZhuangTai !== KaGuaShi) throw new Error("data.dat 中存在非法卡片状态。");
      if (!(Ka.YuEFen >= 0 && Ka.YuEFen <= ZuiDaYuEFen)) throw new Error("data.dat 中存在超出上限的余额。");
      KaHaoJi[Ka.KaHao] = true;
      ChiKaRenJi[Ka.YongHuBianHao] = true;
    });
    return { YongHuLieBiao: YongHuLieBiao, XiaoYuanKaLieBiao: XiaoYuanKaLieBiao };
  }

  /* -------------------- liushui.json 解析 -------------------- */
  function BiJiaoLiuShui(XiangA, XiangB) {
    var ShiJianBiJiao = XiangA.ShiJian < XiangB.ShiJian ? -1 : XiangA.ShiJian > XiangB.ShiJian ? 1 : 0;
    if (ShiJianBiJiao !== 0) return ShiJianBiJiao;
    return XiangA.LiuShuiHao - XiangB.LiuShuiHao;
  }

  function JieXiLiuShui(Bao) {
    if (!Bao || typeof Bao !== "object" || !Array.isArray(Bao.LiuShuiLieBiao)) {
      throw new Error("liushui.json 格式不正确：缺少 LiuShuiLieBiao 数组。");
    }
    var LieBiao = Bao.LiuShuiLieBiao.map(function (Xiang, XuHao) {
      if (!Xiang || typeof Xiang !== "object") throw new Error("liushui.json 第 " + (XuHao + 1) + " 笔流水格式不正确。");
      var LiuShuiHao = Number(Xiang.LiuShuiHao);
      var YongHuBianHao = Number(Xiang.YongHuBianHao);
      var JinEFen = Number(Xiang.JinEFen);
      var YuEFen = Number(Xiang.YuEFen);
      if (!Number.isInteger(LiuShuiHao) || LiuShuiHao <= 0) throw new Error("liushui.json 中存在非法流水号。");
      if (Xiang.LeiXing !== "ChongZhi" && Xiang.LeiXing !== "XiaoFei") throw new Error("liushui.json 中存在非法流水类型。");
      if (!Number.isInteger(YongHuBianHao) || YongHuBianHao <= 0) throw new Error("liushui.json 中存在非法用户编号。");
      if (!Number.isInteger(JinEFen) || JinEFen <= 0) throw new Error("liushui.json 中存在非法金额。");
      if (!Number.isInteger(YuEFen) || YuEFen < 0) throw new Error("liushui.json 中存在非法余额。");
      return {
        LiuShuiHao: LiuShuiHao,
        KaHao: String(Xiang.KaHao === null || Xiang.KaHao === undefined ? "" : Xiang.KaHao),
        YongHuBianHao: YongHuBianHao,
        LeiXing: Xiang.LeiXing,
        JinEFen: JinEFen,
        ShangHu: String(Xiang.ShangHu === null || Xiang.ShangHu === undefined ? "" : Xiang.ShangHu),
        FenLei: String(Xiang.FenLei === null || Xiang.FenLei === undefined ? "" : Xiang.FenLei),
        ShiJian: String(Xiang.ShiJian === null || Xiang.ShiJian === undefined ? "" : Xiang.ShiJian),
        YuEFen: YuEFen
      };
    });
    LieBiao.sort(BiJiaoLiuShui);
    var ZuiDaHao = LieBiao.reduce(function (ZuiDa, Xiang) { return Math.max(ZuiDa, Xiang.LiuShuiHao); }, 0);
    var ShengMingHao = Number(Bao.XiaYiLiuShuiHao);
    var XiaYiHao = Number.isFinite(ShengMingHao) && ShengMingHao > 0 ? Math.trunc(ShengMingHao) : LieBiao.length + 1;
    if (XiaYiHao <= ZuiDaHao) XiaYiHao = ZuiDaHao + 1;
    return { LieBiao: LieBiao, XiaYiLiuShuiHao: XiaYiHao };
  }

  /* -------------------- 数据载入（只读一次；失败时在页面上提示） -------------------- */
  function XianShiJiaZaiCuoWu(CuoWu) {
    try {
      if (!document.body) return;
      var TiShi = document.createElement("div");
      TiShi.setAttribute("role", "alert");
      TiShi.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:99999;" +
        "max-width:92%;padding:10px 18px;border-radius:12px;background:#ffe9ec;color:#a02030;" +
        "font:13px/1.6 'Microsoft YaHei',sans-serif;box-shadow:0 8px 22px rgba(0,0,0,.16)";
      TiShi.textContent = "演示数据载入失败：" + (CuoWu && CuoWu.message ? CuoWu.message : CuoWu) +
        "（请通过 http(s) 打开本页面）";
      document.body.appendChild(TiShi);
    } catch (HuLve) { /* 忽略提示自身的错误 */ }
  }

  var YiJiaZai = (async function () {
    try {
      var XiangYingLie = await Promise.all([
        YuanShiFetch(ShuJuWenJianDiZhi, { cache: "no-store" }),
        YuanShiFetch(LiuShuiWenJianDiZhi, { cache: "no-store" })
      ]);
      if (!XiangYingLie[0].ok) throw new Error("data.dat 载入失败（HTTP " + XiangYingLie[0].status + "）");
      if (!XiangYingLie[1].ok) throw new Error("liushui.json 载入失败（HTTP " + XiangYingLie[1].status + "）");
      var ShuJu = JieXiShuJu(new Uint8Array(await XiangYingLie[0].arrayBuffer()));
      var LiuShui = JieXiLiuShui(await XiangYingLie[1].json());
      YongHuLieBiao = ShuJu.YongHuLieBiao;
      XiaoYuanKaLieBiao = ShuJu.XiaoYuanKaLieBiao;
      LiuShuiLieBiao = LiuShui.LieBiao;
      XiaYiLiuShuiHao = LiuShui.XiaYiLiuShuiHao;
    } catch (CuoWu) {
      JiaZaiCuoWu = CuoWu;
      XianShiJiaZaiCuoWu(CuoWu);
    }
  })();

  /* -------------------- 查询辅助 -------------------- */
  function ZhaoYongHu(BianHao) {
    for (var i = 0; i < YongHuLieBiao.length; i++) {
      if (YongHuLieBiao[i].BianHao === BianHao) return YongHuLieBiao[i];
    }
    return null;
  }

  function ZhaoYongHuZhangHao(ZhangHao) {
    for (var i = 0; i < YongHuLieBiao.length; i++) {
      if (YongHuLieBiao[i].ZhangHao === ZhangHao) return YongHuLieBiao[i];
    }
    return null;
  }

  function ZhaoKaYongHu(YongHuBianHao) {
    for (var i = 0; i < XiaoYuanKaLieBiao.length; i++) {
      if (XiaoYuanKaLieBiao[i].YongHuBianHao === YongHuBianHao) return XiaoYuanKaLieBiao[i];
    }
    return null;
  }

  function ZhaoKaHao(KaHao) {
    for (var i = 0; i < XiaoYuanKaLieBiao.length; i++) {
      if (XiaoYuanKaLieBiao[i].KaHao === KaHao) return XiaoYuanKaLieBiao[i];
    }
    return null;
  }

  function GongKaiYongHu(YongHu) {
    var Ka = ZhaoKaYongHu(YongHu.BianHao);
    return {
      BianHao: YongHu.BianHao,
      ZhangHao: YongHu.ZhangHao,
      XingMing: YongHu.XingMing,
      JueSe: YongHu.JueSe,
      JueSeMing: JueSeMingChengBiao[YongHu.JueSe] || "未知",
      YouKa: Ka !== null,
      KaHao: Ka ? Ka.KaHao : "",
      ZhuangTai: Ka ? Ka.ZhuangTai : 0,
      ZhuangTaiMing: Ka ? (ZhuangTaiMingChengBiao[Ka.ZhuangTai] || "未开卡") : "未开卡",
      YuEFen: Ka ? Ka.YuEFen : 0,
      YuE: Ka ? JinEWen(Ka.YuEFen) : "0.00"
    };
  }

  function GongKaiLiuShui(LiuShui) {
    var YongHu = ZhaoYongHu(LiuShui.YongHuBianHao);
    var JieGuo = {};
    Object.keys(LiuShui).forEach(function (Jian) { JieGuo[Jian] = LiuShui[Jian]; });
    JieGuo.XingMing = YongHu ? YongHu.XingMing : "未知用户";
    JieGuo.ZhangHao = YongHu ? YongHu.ZhangHao : "";
    JieGuo.JinE = JinEWen(LiuShui.JinEFen);
    JieGuo.YuE = JinEWen(LiuShui.YuEFen);
    return JieGuo;
  }

  function YongHuQuanBu() {
    var LieBiao = YongHuLieBiao.map(GongKaiYongHu);
    var ShunXu = { 3: 0, 2: 1, 1: 2 };
    LieBiao.sort(function (XiangA, XiangB) {
      var ShunA = ShunXu[XiangA.JueSe] === undefined ? 9 : ShunXu[XiangA.JueSe];
      var ShunB = ShunXu[XiangB.JueSe] === undefined ? 9 : ShunXu[XiangB.JueSe];
      return ShunA - ShunB || XiangA.BianHao - XiangB.BianHao;
    });
    return LieBiao;
  }

  function LiuShuiQuanBu(YongHuBianHao, KaHao) {
    var LieBiao = LiuShuiLieBiao;
    if (YongHuBianHao !== null && YongHuBianHao !== undefined) {
      LieBiao = LieBiao.filter(function (Xiang) { return Xiang.YongHuBianHao === YongHuBianHao; });
    }
    if (KaHao) {
      LieBiao = LieBiao.filter(function (Xiang) { return Xiang.KaHao === KaHao; });
    }
    return LieBiao.slice().sort(function (XiangA, XiangB) { return BiJiaoLiuShui(XiangB, XiangA); }).map(GongKaiLiuShui);
  }

  /* -------------------- 业务方法（与 FuWuQi.ShuJuKu 一一对应） -------------------- */
  function DengLu(ZhangHao, MiMa) {
    ZhangHao = String(ZhangHao || "").trim();
    var YongHu = ZhaoYongHuZhangHao(ZhangHao);
    if (YongHu === null) throw new YeWuCuoWu("账号不存在，请检查后重试。");
    if (YongHu.MiMa !== String(MiMa || "")) throw new YeWuCuoWu("密码不正确，请重新输入。");
    return GongKaiYongHu(YongHu);
  }

  function ZhuCe(ZhangHao, MiMa, XingMing) {
    ZhangHao = String(ZhangHao || "").trim();
    XingMing = String(XingMing || "").trim();
    if (!HeFaZhangHao(ZhangHao)) throw new YeWuCuoWu("账号须为 1—20 位且不含空白，不能使用 0。");
    if (!HeFaMiMa(String(MiMa || ""))) throw new YeWuCuoWu("密码须为 1—20 位且不含空白。");
    if (!XingMing || WenBenBianMaQi.encode(XingMing).length >= ZiFuChuanChangDu) {
      throw new YeWuCuoWu("姓名不能为空且长度不能超过 31 字节。");
    }
    if (ZhaoYongHuZhangHao(ZhangHao) !== null) throw new YeWuCuoWu("账号已存在。");
    if (YongHuLieBiao.length >= ZuiDaYongHuShu) throw new YeWuCuoWu("用户数量已达到容量上限。");
    var BianHao = Math.max.apply(null, YongHuLieBiao.map(function (YongHu) { return YongHu.BianHao; })) + 1;
    var XinYongHu = { BianHao: BianHao, ZhangHao: ZhangHao, MiMa: String(MiMa), XingMing: XingMing, JueSe: JueSeKaYongHu };
    YongHuLieBiao.push(XinYongHu);
    return GongKaiYongHu(XinYongHu);
  }

  function ChuangJianYongHu(ZhangHao, MiMa, XingMing, JueSeZhi) {
    ZhangHao = String(ZhangHao || "").trim();
    XingMing = String(XingMing || "").trim();
    if (!HeFaZhangHao(ZhangHao)) throw new YeWuCuoWu("账号须为 1—20 位且不含空白，不能使用 0。");
    if (!HeFaMiMa(String(MiMa || ""))) throw new YeWuCuoWu("密码须为 1—20 位且不含空白。");
    if (!XingMing || WenBenBianMaQi.encode(XingMing).length >= ZiFuChuanChangDu) {
      throw new YeWuCuoWu("姓名不能为空且长度不能超过 31 字节。");
    }
    var JueSe;
    try { JueSe = ZhengShu(JueSeZhi); } catch (CuoWu) { throw new YeWuCuoWu("角色取值不正确。"); }
    if (!JueSeMingChengBiao[JueSe]) throw new YeWuCuoWu("角色取值不正确。");
    if (ZhaoYongHuZhangHao(ZhangHao) !== null) throw new YeWuCuoWu("账号已存在。");
    if (YongHuLieBiao.length >= ZuiDaYongHuShu) throw new YeWuCuoWu("用户数量已达到容量上限。");
    var BianHao = Math.max.apply(null, YongHuLieBiao.map(function (YongHu) { return YongHu.BianHao; })) + 1;
    var XinYongHu = { BianHao: BianHao, ZhangHao: ZhangHao, MiMa: String(MiMa), XingMing: XingMing, JueSe: JueSe };
    YongHuLieBiao.push(XinYongHu);
    return GongKaiYongHu(XinYongHu);
  }

  function ShanChuYongHu(BianHao) {
    var YongHu = ZhaoYongHu(BianHao);
    if (YongHu === null) throw new YeWuCuoWu("用户不存在。");
    if (YongHu.BianHao === 1) throw new YeWuCuoWu("初始管理员不能删除。");
    var Ka = ZhaoKaYongHu(BianHao);
    if (Ka !== null && Ka.YuEFen !== 0) throw new YeWuCuoWu("该用户的校园卡还有余额，不能删除。");
    if (Ka !== null) XiaoYuanKaLieBiao.splice(XiaoYuanKaLieBiao.indexOf(Ka), 1);
    YongHuLieBiao.splice(YongHuLieBiao.indexOf(YongHu), 1);
  }

  function KaiKa(YongHuBianHao) {
    var YongHu = ZhaoYongHu(YongHuBianHao);
    if (YongHu === null) throw new YeWuCuoWu("用户不存在。");
    if (YongHu.JueSe !== JueSeKaYongHu) throw new YeWuCuoWu("只有学生（卡用户）可以开卡。");
    if (ZhaoKaYongHu(YongHuBianHao) !== null) throw new YeWuCuoWu("该用户已经开卡。");
    if (XiaoYuanKaLieBiao.length >= ZuiDaXiaoYuanKaShu) throw new YeWuCuoWu("校园卡数量已达到上限。");
    var ZuiDaHaoMa = 20260138;
    XiaoYuanKaLieBiao.forEach(function (Ka) {
      if (Ka.KaHao.indexOf("XY") === 0 && /^\d+$/.test(Ka.KaHao.slice(2))) {
        ZuiDaHaoMa = Math.max(ZuiDaHaoMa, parseInt(Ka.KaHao.slice(2), 10));
      }
    });
    var KaHao;
    for (;;) {
      ZuiDaHaoMa += 1;
      KaHao = "XY" + String(ZuiDaHaoMa).padStart(8, "0");
      if (ZhaoKaHao(KaHao) === null && KaHao.length < KaHaoChangDu) break;
    }
    var XinKa = { KaHao: KaHao, YongHuBianHao: YongHuBianHao, YuEFen: 0, ZhuangTai: KaZhengChang };
    XiaoYuanKaLieBiao.push(XinKa);
    return { KaHao: KaHao, YongHuBianHao: YongHuBianHao, ZhuangTai: KaZhengChang };
  }

  function GuaShi(KaHao) {
    var Ka = ZhaoKaHao(KaHao);
    if (Ka === null) throw new YeWuCuoWu("未找到该校园卡。");
    if (Ka.ZhuangTai === KaGuaShi) throw new YeWuCuoWu("该卡已经挂失，无需重复操作。");
    Ka.ZhuangTai = KaGuaShi;
  }

  function JieGua(KaHao) {
    var Ka = ZhaoKaHao(KaHao);
    if (Ka === null) throw new YeWuCuoWu("未找到该校园卡。");
    if (Ka.ZhuangTai === KaZhengChang) throw new YeWuCuoWu("该卡状态正常，无需解挂。");
    Ka.ZhuangTai = KaZhengChang;
  }

  function JiLuLiuShui(Ka, LeiXing, JinEFen, ShangHu, FenLei) {
    var LiuShui = {
      LiuShuiHao: XiaYiLiuShuiHao,
      KaHao: Ka.KaHao,
      YongHuBianHao: Ka.YongHuBianHao,
      LeiXing: LeiXing,
      JinEFen: JinEFen,
      ShangHu: ShangHu,
      FenLei: FenLei,
      ShiJian: GeShiFenZhong(new Date()),
      YuEFen: Ka.YuEFen
    };
    XiaYiLiuShuiHao += 1;
    LiuShuiLieBiao.push(LiuShui);
    LiuShuiLieBiao.sort(BiJiaoLiuShui);
    return LiuShui;
  }

  function ChongZhi(YongHuBianHao, JinE, FangShi) {
    var Ka = ZhaoKaYongHu(YongHuBianHao);
    if (Ka === null) throw new YeWuCuoWu("该账号尚未开卡，不能充值。");
    if (Ka.ZhuangTai === KaGuaShi) throw new YeWuCuoWu("校园卡已挂失，不能充值。");
    var Fen = JieXiJinE(JinE);
    if (Ka.YuEFen + Fen > ZuiDaYuEFen) throw new YeWuCuoWu("充值后余额不能超过上限 10000.00 元。");
    FangShi = String(FangShi || "微信支付");
    if (ZhiFuFangShiBiao.indexOf(FangShi) < 0) FangShi = "微信支付";
    Ka.YuEFen += Fen;
    JiLuLiuShui(Ka, "ChongZhi", Fen, FangShi, "充值");
    return GongKaiYongHu(ZhaoYongHu(YongHuBianHao));
  }

  function XiaoFei(YongHuBianHao, JinE, ShangHu, FenLei) {
    var Ka = ZhaoKaYongHu(YongHuBianHao);
    if (Ka === null) throw new YeWuCuoWu("该账号尚未开卡，不能消费。");
    if (Ka.ZhuangTai === KaGuaShi) throw new YeWuCuoWu("校园卡已挂失，不能消费。");
    var Fen = JieXiJinE(JinE);
    if (Fen > Ka.YuEFen) throw new YeWuCuoWu("余额不足，无法完成本次支付。");
    ShangHu = QieQian(String(ShangHu || "校园消费").trim(), 30) || "校园消费";
    FenLei = QieQian(String(FenLei || "其他").trim(), 12) || "其他";
    Ka.YuEFen -= Fen;
    JiLuLiuShui(Ka, "XiaoFei", Fen, ShangHu, FenLei);
    return GongKaiYongHu(ZhaoYongHu(YongHuBianHao));
  }

  function ShangHuShouKuan(KaHao, JinE, ShangHu, FenLei) {
    var Ka = ZhaoKaHao(KaHao);
    if (Ka === null) throw new YeWuCuoWu("未找到该校园卡。");
    if (Ka.ZhuangTai === KaGuaShi) throw new YeWuCuoWu("校园卡已挂失，不能消费。");
    var Fen = JieXiJinE(JinE);
    if (Fen > Ka.YuEFen) throw new YeWuCuoWu("余额不足，无法完成本次支付。");
    Ka.YuEFen -= Fen;
    JiLuLiuShui(Ka, "XiaoFei", Fen, String(ShangHu || "校园商户"), String(FenLei || "其他"));
    return GongKaiYongHu(ZhaoYongHu(Ka.YongHuBianHao));
  }

  function XiuGaiMiMa(YongHuBianHao, JiuMiMa, XinMiMa) {
    var YongHu = ZhaoYongHu(YongHuBianHao);
    if (YongHu === null) throw new WeiDengLu("当前账号已不存在，请重新登录。");
    if (YongHu.MiMa !== String(JiuMiMa || "")) throw new YeWuCuoWu("原密码不正确。");
    if (!HeFaMiMa(String(XinMiMa || ""))) throw new YeWuCuoWu("新密码须为 1—20 位且不含空白。");
    if (String(XinMiMa) === YongHu.MiMa) throw new YeWuCuoWu("新密码不能与原密码相同。");
    YongHu.MiMa = String(XinMiMa);
  }

  /* -------------------- 统计（与 FuWuQi.ZongLan 对应） -------------------- */
  function ZongLan() {
    var JinTian = new Date();
    var JinTianWenBen = GeShiRiQi(JinTian);
    var ZuoRiWenBen = GeShiRiQi(PianYiTian(JinTian, -1));
    var JinRiLiuShui = LiuShuiLieBiao.filter(function (Xiang) { return Xiang.ShiJian.indexOf(JinTianWenBen) === 0; });
    var JinRiXiaoFeiFen = JinRiLiuShui.filter(function (Xiang) { return Xiang.LeiXing === "XiaoFei"; })
      .reduce(function (He, Xiang) { return He + Xiang.JinEFen; }, 0);
    var ZuoRiXiaoFeiFen = LiuShuiLieBiao.filter(function (Xiang) {
      return Xiang.ShiJian.indexOf(ZuoRiWenBen) === 0 && Xiang.LeiXing === "XiaoFei";
    }).reduce(function (He, Xiang) { return He + Xiang.JinEFen; }, 0);
    var JinRiChongZhiBiShu = JinRiLiuShui.filter(function (Xiang) { return Xiang.LeiXing === "ChongZhi"; }).length;
    var JinRiXiaoFeiBiShu = JinRiLiuShui.filter(function (Xiang) { return Xiang.LeiXing === "XiaoFei"; }).length;

    var QuShiLieBiao = [];
    var ZuiDaFen = 0;
    for (var TianShu = 6; TianShu >= 0; TianShu--) {
      var RiQi = PianYiTian(JinTian, -TianShu);
      var RiQiWenBen = GeShiRiQi(RiQi);
      var DangRi = LiuShuiLieBiao.filter(function (Xiang) { return Xiang.ShiJian.indexOf(RiQiWenBen) === 0; });
      var DangRiXiaoFeiFen = DangRi.filter(function (Xiang) { return Xiang.LeiXing === "XiaoFei"; })
        .reduce(function (He, Xiang) { return He + Xiang.JinEFen; }, 0);
      ZuiDaFen = Math.max(ZuiDaFen, DangRiXiaoFeiFen);
      QuShiLieBiao.push({
        RiQi: RiQiWenBen,
        BiaoQian: BuLing(RiQi.getMonth() + 1) + "-" + BuLing(RiQi.getDate()),
        XiaoFeiFen: DangRiXiaoFeiFen,
        XiaoFei: JinEWen(DangRiXiaoFeiFen),
        BiShu: DangRi.filter(function (Xiang) { return Xiang.LeiXing === "XiaoFei"; }).length
      });
    }

    var QiTianQian = GeShiRiQi(PianYiTian(JinTian, -6));
    var FenLeiJiHe = new Map();
    LiuShuiLieBiao.forEach(function (Xiang) {
      if (Xiang.LeiXing !== "XiaoFei") return;
      var RiQiWenBen = Xiang.ShiJian.slice(0, 10);
      if (!(QiTianQian <= RiQiWenBen && RiQiWenBen <= JinTianWenBen)) return;
      var FenLei = Xiang.FenLei === undefined ? "其他" : Xiang.FenLei;
      FenLeiJiHe.set(FenLei, (FenLeiJiHe.get(FenLei) || 0) + Xiang.JinEFen);
    });
    var FenLeiLieBiao = Array.from(FenLeiJiHe.entries())
      .sort(function (XiangA, XiangB) { return XiangB[1] - XiangA[1]; })
      .map(function (Xiang) { return { FenLei: Xiang[0], JinEFen: Xiang[1], JinE: JinEWen(Xiang[1]) }; });

    var GuaShiTiXing = [];
    XiaoYuanKaLieBiao.forEach(function (Ka) {
      if (Ka.ZhuangTai !== KaGuaShi) return;
      var YongHu = ZhaoYongHu(Ka.YongHuBianHao);
      GuaShiTiXing.push({
        KaHao: Ka.KaHao,
        YongHuBianHao: Ka.YongHuBianHao,
        XingMing: YongHu ? YongHu.XingMing : "未知",
        ZhangHao: YongHu ? YongHu.ZhangHao : "",
        YuE: JinEWen(Ka.YuEFen)
      });
    });

    var ZuiJinLiuShui = LiuShuiLieBiao.slice()
      .sort(function (XiangA, XiangB) { return BiJiaoLiuShui(XiangB, XiangA); })
      .slice(0, 7)
      .map(GongKaiLiuShui);

    var ZengZhang = null;
    if (ZuoRiXiaoFeiFen > 0) {
      ZengZhang = SiSheWuChengShuang((JinRiXiaoFeiFen - ZuoRiXiaoFeiFen) / ZuoRiXiaoFeiFen * 100, 1);
    }

    var KaNeiZiJinFen = XiaoYuanKaLieBiao.reduce(function (He, Ka) { return He + Ka.YuEFen; }, 0);
    return {
      XueXiaoMing: "星云校园卡运营中心",
      JinRi: JinTianWenBen,
      YongHuZongShu: YongHuLieBiao.length,
      XueShengZongShu: YongHuLieBiao.filter(function (YongHu) { return YongHu.JueSe === JueSeKaYongHu; }).length,
      XiaoYuanKaZongShu: XiaoYuanKaLieBiao.length,
      ZhengChangKaShu: XiaoYuanKaLieBiao.filter(function (Ka) { return Ka.ZhuangTai === KaZhengChang; }).length,
      GuaShiKaShu: XiaoYuanKaLieBiao.filter(function (Ka) { return Ka.ZhuangTai === KaGuaShi; }).length,
      KaNeiZiJinFen: KaNeiZiJinFen,
      KaNeiZiJin: JinEWen(KaNeiZiJinFen),
      JinRiXiaoFeiFen: JinRiXiaoFeiFen,
      JinRiXiaoFei: JinEWen(JinRiXiaoFeiFen),
      JinRiBiShu: JinRiLiuShui.length,
      JinRiChongZhiBiShu: JinRiChongZhiBiShu,
      JinRiXiaoFeiBiShu: JinRiXiaoFeiBiShu,
      JinRiZengZhang: ZengZhang,
      QuShiLieBiao: QuShiLieBiao,
      ZuiDaQuShiFen: Math.max(ZuiDaFen, 1),
      FenLeiLieBiao: FenLeiLieBiao,
      ZuiJinLiuShui: ZuiJinLiuShui,
      GuaShiTiXing: GuaShiTiXing
    };
  }

  /* -------------------- 鉴权与路由 -------------------- */
  function YaoQiuDengLu() {
    if (HuiHuaBianHao === null) throw new WeiDengLu("请先登录后再操作。");
    var YongHu = ZhaoYongHu(HuiHuaBianHao);
    if (YongHu === null) throw new WeiDengLu("当前账号已不存在，请重新登录。");
    return YongHu;
  }

  function YaoQiuJueSe() {
    var YunXu = Array.prototype.slice.call(arguments);
    var YongHu = YaoQiuDengLu();
    if (YunXu.indexOf(YongHu.JueSe) < 0) throw new QuanXianCuoWu("当前角色没有执行该操作的权限。");
    return YongHu;
  }

  function JieGuo(ShuJu, XiaoXi, ZhuangTai) {
    var ZT = ZhuangTai === undefined ? 200 : ZhuangTai;
    return {
      ZhuangTai: ZT,
      Ti: {
        ChengGong: ZT < 400,
        XiaoXi: XiaoXi === undefined ? "操作成功" : XiaoXi,
        ShuJu: ShuJu === undefined ? null : ShuJu
      }
    };
  }

  function ChuLiApiGet(LuJing) {
    if (LuJing === "/api/JianKang") {
      return JieGuo({ ZhuangTai: "ZhengChang", ShiJian: GeShiMiao(new Date()) }, "服务正常", 200);
    }
    if (LuJing === "/api/DangQian") {
      var YongHu = YaoQiuDengLu();
      return JieGuo(GongKaiYongHu(YongHu), "操作成功", 200);
    }
    if (LuJing === "/api/ZongLan") {
      YaoQiuJueSe(JueSeGuanLiYuan, JueSeYeWuYuan);
      return JieGuo(ZongLan(), "操作成功", 200);
    }
    if (LuJing === "/api/YongHuLieBiao") {
      YaoQiuJueSe(JueSeGuanLiYuan, JueSeYeWuYuan);
      return JieGuo({ YongHuLieBiao: YongHuQuanBu() }, "操作成功", 200);
    }
    if (LuJing === "/api/LiuShui") {
      var DangQian = YaoQiuDengLu();
      var LiuShui = DangQian.JueSe === JueSeKaYongHu
        ? LiuShuiQuanBu(DangQian.BianHao, null)
        : LiuShuiQuanBu(null, null);
      return JieGuo({ LiuShuiLieBiao: LiuShui }, "操作成功", 200);
    }
    throw new YeWuCuoWu("接口不存在。");
  }

  function ChuLiApiPost(LuJing, ShuJu) {
    if (LuJing === "/api/DengLu") {
      var DengLuYongHu = DengLu(ShuJu.ZhangHao, ShuJu.MiMa);
      HuiHuaBianHao = DengLuYongHu.BianHao;
      return JieGuo(DengLuYongHu, "登录成功", 200);
    }
    if (LuJing === "/api/DengChu") {
      HuiHuaBianHao = null;
      return JieGuo(null, "已退出登录", 200);
    }
    if (LuJing === "/api/ZhuCe") {
      var MiMaYuan = ShuJu.MiMa === undefined ? "" : ShuJu.MiMa;
      var MiMaWenBen = String(MiMaYuan);
      var QueRenYuan = ShuJu.QueRenMiMa || MiMaYuan;
      var QueRenWenBen = String(QueRenYuan === null || QueRenYuan === undefined ? "None" : QueRenYuan);
      if (MiMaWenBen !== QueRenWenBen) throw new YeWuCuoWu("两次输入的密码不一致。");
      var ZhuCeYongHu = ZhuCe(ShuJu.ZhangHao, ShuJu.MiMa, ShuJu.XingMing);
      return JieGuo(ZhuCeYongHu, "注册成功，请登录。", 200);
    }
    if (LuJing === "/api/ChongZhi") {
      var ChongZhiYongHu = YaoQiuJueSe(JueSeKaYongHu);
      var ChongZhiJieGuo = ChongZhi(ChongZhiYongHu.BianHao, ShuJu.JinE, ShuJu.FangShi === undefined ? "微信支付" : ShuJu.FangShi);
      return JieGuo(ChongZhiJieGuo, "充值成功", 200);
    }
    if (LuJing === "/api/XiaoFei") {
      var XiaoFeiYongHu = YaoQiuJueSe(JueSeKaYongHu);
      var XiaoFeiJieGuo = XiaoFei(XiaoFeiYongHu.BianHao, ShuJu.JinE,
        ShuJu.ShangHu === undefined ? "校园消费" : ShuJu.ShangHu,
        ShuJu.FenLei === undefined ? "其他" : ShuJu.FenLei);
      return JieGuo(XiaoFeiJieGuo, "支付成功", 200);
    }
    if (LuJing === "/api/ShangHuShouKuan") {
      YaoQiuJueSe(JueSeGuanLiYuan, JueSeYeWuYuan);
      var ShouKuanJieGuo = ShangHuShouKuan(
        ShuJu.KaHao === undefined ? "" : ShuJu.KaHao, ShuJu.JinE,
        ShuJu.ShangHu === undefined ? "校园商户" : ShuJu.ShangHu,
        ShuJu.FenLei === undefined ? "其他" : ShuJu.FenLei);
      return JieGuo(ShouKuanJieGuo, "收款成功", 200);
    }
    if (LuJing === "/api/GuaShi" || LuJing === "/api/JieGua") {
      var GuaShiYongHu = YaoQiuDengLu();
      var GuaShiKaHao;
      if (GuaShiYongHu.JueSe === JueSeKaYongHu) {
        var BenRenKa = ZhaoKaYongHu(GuaShiYongHu.BianHao);
        if (BenRenKa === null) throw new YeWuCuoWu("该账号尚未开卡。");
        GuaShiKaHao = BenRenKa.KaHao;
      } else {
        GuaShiKaHao = String(ShuJu.KaHao === undefined ? "" : ShuJu.KaHao).trim();
        if (!GuaShiKaHao) throw new YeWuCuoWu("请提供校园卡号。");
      }
      if (LuJing === "/api/GuaShi") {
        GuaShi(GuaShiKaHao);
        return JieGuo(GongKaiYongHu(GuaShiYongHu), "挂失成功", 200);
      }
      JieGua(GuaShiKaHao);
      return JieGuo(GongKaiYongHu(GuaShiYongHu), "解挂成功", 200);
    }
    if (LuJing === "/api/KaiKa") {
      YaoQiuJueSe(JueSeGuanLiYuan, JueSeYeWuYuan);
      var KaiKaBianHao;
      try { KaiKaBianHao = ZhengShu(ShuJu.YongHuBianHao); } catch (CuoWu) { throw new YeWuCuoWu("用户编号不正确。"); }
      return JieGuo(KaiKa(KaiKaBianHao), "开卡成功", 200);
    }
    if (LuJing === "/api/ChuangJianYongHu") {
      YaoQiuJueSe(JueSeGuanLiYuan);
      var JueSeCanShu = ShuJu.JueSe === undefined ? JueSeKaYongHu : ShuJu.JueSe;
      var XinJianJieGuo = ChuangJianYongHu(ShuJu.ZhangHao, ShuJu.MiMa, ShuJu.XingMing, JueSeCanShu);
      return JieGuo(XinJianJieGuo, "用户创建成功", 200);
    }
    if (LuJing === "/api/ShanChuYongHu") {
      var CaoZuoYuan = YaoQiuJueSe(JueSeGuanLiYuan);
      var ShanChuBianHao;
      try { ShanChuBianHao = ZhengShu(ShuJu.BianHao); } catch (CuoWu) { throw new YeWuCuoWu("用户编号不正确。"); }
      ShanChuYongHu(ShanChuBianHao);
      if (ShanChuBianHao === CaoZuoYuan.BianHao) HuiHuaBianHao = null;
      return JieGuo(null, "删除成功", 200);
    }
    if (LuJing === "/api/XiuGaiMiMa") {
      var XiuGaiYongHu = YaoQiuDengLu();
      XiuGaiMiMa(XiuGaiYongHu.BianHao,
        ShuJu.JiuMiMa === undefined ? "" : ShuJu.JiuMiMa,
        ShuJu.XinMiMa === undefined ? "" : ShuJu.XinMiMa);
      return JieGuo(null, "密码修改成功", 200);
    }
    throw new YeWuCuoWu("接口不存在。");
  }

  /* POST 请求体解析：与 FuWuQi.DuQingQiuShuJu 对应（空体按 {} 处理）。 */
  function JieXiQingQiuTi(YuanShiTi) {
    var WenBen = YuanShiTi === null || YuanShiTi === undefined ? "" : String(YuanShiTi);
    if (WenBenBianMaQi.encode(WenBen).length > 200000) throw new YeWuCuoWu("请求内容过长。");
    if (WenBen === "") WenBen = "{}";
    var ShuJu;
    try { ShuJu = JSON.parse(WenBen); } catch (CuoWu) { throw new YeWuCuoWu("请求内容不是合法的 JSON。"); }
    if (ShuJu === null || typeof ShuJu !== "object" || Array.isArray(ShuJu)) {
      throw new YeWuCuoWu("请求内容格式不正确。");
    }
    return ShuJu;
  }

  async function ChuLiQingQiu(FangShi, LuJing, YuanShiTi) {
    await YiJiaZai;
    try {
      if (JiaZaiCuoWu !== null) throw new Error("演示数据载入失败：" + (JiaZaiCuoWu.message || JiaZaiCuoWu));
      if (FangShi === "GET") return ChuLiApiGet(LuJing);
      if (FangShi === "POST") {
        var ShuJu = JieXiQingQiuTi(YuanShiTi);
        return ChuLiApiPost(LuJing, ShuJu);
      }
      throw new YeWuCuoWu("接口不存在。");
    } catch (CuoWu) {
      if (CuoWu instanceof WeiDengLu) return JieGuo(null, CuoWu.message, 401);
      if (CuoWu instanceof QuanXianCuoWu) return JieGuo(null, CuoWu.message, 403);
      if (CuoWu instanceof YeWuCuoWu) return JieGuo(null, CuoWu.message, 400);
      return JieGuo(null, "服务器内部错误：" + (CuoWu && CuoWu.message ? CuoWu.message : CuoWu), 500);
    }
  }

  /* -------------------- fetch 拦截：只接管本页以 /api/ 开头的同源请求 -------------------- */
  async function TiWenBen(Zhi) {
    if (typeof Zhi === "string") return Zhi;
    if (typeof URLSearchParams !== "undefined" && Zhi instanceof URLSearchParams) return Zhi.toString();
    if (typeof Blob !== "undefined" && Zhi instanceof Blob) return await Zhi.text();
    if (Zhi instanceof ArrayBuffer) return WenBenJieMaQi.decode(new Uint8Array(Zhi));
    if (ArrayBuffer.isView(Zhi)) return WenBenJieMaQi.decode(new Uint8Array(Zhi.buffer, Zhi.byteOffset, Zhi.byteLength));
    return String(Zhi);
  }

  function GouZaoXiangYing(JieGuoXiang) {
    return new Response(JSON.stringify(JieGuoXiang.Ti), {
      status: JieGuoXiang.ZhuangTai,
      statusText: JieGuoXiang.ZhuangTai === 200 ? "OK" : "",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }

  window.fetch = function (QingQiu, XuanXiang) {
    var DiZhiWenBen = "";
    try {
      if (typeof QingQiu === "string") DiZhiWenBen = QingQiu;
      else if (typeof URL !== "undefined" && QingQiu instanceof URL) DiZhiWenBen = QingQiu.href;
      else if (QingQiu && typeof QingQiu.url === "string") DiZhiWenBen = QingQiu.url;
    } catch (CuoWu) { DiZhiWenBen = ""; }
    if (!DiZhiWenBen) return YuanShiFetch(QingQiu, XuanXiang);

    var JueDuiDiZhi;
    try { JueDuiDiZhi = new URL(DiZhiWenBen, document.baseURI); } catch (CuoWu) { return YuanShiFetch(QingQiu, XuanXiang); }
    if (JueDuiDiZhi.origin !== window.location.origin) return YuanShiFetch(QingQiu, XuanXiang);
    var LuJing = JueDuiDiZhi.pathname;
    var ApiWeiZhi = LuJing.lastIndexOf("/api/");
    if (ApiWeiZhi < 0) return YuanShiFetch(QingQiu, XuanXiang);
    var ApiLuJing = LuJing.slice(ApiWeiZhi);
    var FangShi = String((XuanXiang && XuanXiang.method) || (QingQiu && QingQiu.method) || "GET").toUpperCase();
    if (FangShi !== "GET" && FangShi !== "POST") return YuanShiFetch(QingQiu, XuanXiang);

    return (async function () {
      var YuanShiTi = null;
      if (FangShi === "POST") {
        var Ti = XuanXiang ? XuanXiang.body : undefined;
        if (Ti === undefined || Ti === null) {
          if (QingQiu && typeof QingQiu === "object" && typeof QingQiu.clone === "function" && typeof QingQiu.text === "function") {
            try { Ti = await QingQiu.clone().text(); } catch (CuoWu) { Ti = ""; }
          } else {
            Ti = "";
          }
        }
        YuanShiTi = await TiWenBen(Ti === undefined || Ti === null ? "" : Ti);
      }
      var JieGuoXiang = await ChuLiQingQiu(FangShi, ApiLuJing, YuanShiTi);
      return GouZaoXiangYing(JieGuoXiang);
    })();
  };

  /* 调试 / 测试用只读入口：不改变页面行为。 */
  window.XingYunStaticApi = {
    DiZhi: { ShuJu: ShuJuWenJianDiZhi, LiuShui: LiuShuiWenJianDiZhi },
    YiJiaZai: YiJiaZai
  };
})();
