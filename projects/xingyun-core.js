/* 星云校园卡 · 真实文件读写核心
 * 浏览器与 Node 共用；不依赖 DOM，不发起任何网络请求。
 * data.dat 与 C 语言核心版保持一致：小端序、CARDDB2\0 文件头、定长 UTF-8 字段。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.XingYunCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_USERS = 100;
  const MAX_CARDS = 100;
  const MAX_BALANCE = 1000000; // 分，10000.00 元
  const MAX_AMOUNT = 1000000;
  const USER_SIZE = 104;
  const CARD_SIZE = 32;
  const MAGIC = [67, 65, 82, 68, 68, 66, 50, 0]; // CARDDB2\0
  const ROLE_NAMES = { 1: '管理员', 2: '业务员', 3: '学生' };
  const STATUS_NAMES = { 1: '正常', 2: '已挂失' };

  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    throw new Error('数据格式不正确：需要 ArrayBuffer 或 Uint8Array。');
  }

  function decodeField(bytes, offset, length) {
    let end = offset;
    const limit = offset + length;
    while (end < limit && bytes[end] !== 0) end++;
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(offset, end));
  }

  function encodeField(bytes, offset, text, length) {
    let encoded = new TextEncoder().encode(String(text == null ? '' : text));
    if (encoded.length >= length) encoded = encoded.subarray(0, length - 1);
    bytes.set(encoded, offset);
  }

  function validMagic(bytes) {
    if (bytes.length < 8) return false;
    for (let i = 0; i < 8; i++) if (bytes[i] !== MAGIC[i]) return false;
    return true;
  }

  function validateData(users, cards) {
    if (!Array.isArray(users) || !Array.isArray(cards)) throw new Error('数据结构不正确。');
    if (users.length < 1 || users.length > MAX_USERS) throw new Error('用户数量应在 1—100 之间。');
    if (cards.length > MAX_CARDS) throw new Error('校园卡数量不能超过 100 张。');
    const ids = new Set();
    const accounts = new Set();
    users.forEach((u, i) => {
      if (!u || !Number.isInteger(u.id) || u.id <= 0) throw new Error('第 ' + (i + 1) + ' 个用户的编号非法。');
      if (ids.has(u.id)) throw new Error('存在重复的用户编号：' + u.id + '。');
      ids.add(u.id);
      if (typeof u.account !== 'string' || !u.account || /\s/.test(u.account) || u.account === '0' || Array.from(u.account).length > 20) {
        throw new Error('用户 ' + u.id + ' 的账号非法。');
      }
      if (accounts.has(u.account)) throw new Error('存在重复账号：' + u.account + '。');
      accounts.add(u.account);
      if (!u.password || !u.name) throw new Error('用户 ' + u.id + ' 的密码或姓名为空。');
      if (!ROLE_NAMES[u.role]) throw new Error('用户 ' + u.id + ' 的角色非法。');
    });
    const userById = new Map(users.map((u) => [u.id, u]));
    const admin = userById.get(1);
    if (!admin || admin.role !== 1) throw new Error('data.dat 中缺少编号为 1 的管理员账号。');
    const cardNos = new Set();
    const holders = new Set();
    cards.forEach((c, i) => {
      if (!c || typeof c.cardNo !== 'string' || !c.cardNo) throw new Error('第 ' + (i + 1) + ' 张校园卡的卡号为空。');
      if (cardNos.has(c.cardNo)) throw new Error('存在重复卡号：' + c.cardNo + '。');
      cardNos.add(c.cardNo);
      if (!Number.isInteger(c.userId) || !userById.has(c.userId)) throw new Error('校园卡 ' + c.cardNo + ' 没有对应的持卡人。');
      if (userById.get(c.userId).role !== 3) throw new Error('校园卡 ' + c.cardNo + ' 的持卡人不是学生。');
      if (holders.has(c.userId)) throw new Error('用户 ' + c.userId + ' 持有多张校园卡。');
      holders.add(c.userId);
      if (![1, 2].includes(c.status)) throw new Error('校园卡 ' + c.cardNo + ' 的状态非法。');
      if (!Number.isInteger(c.balance) || c.balance < 0 || c.balance > MAX_BALANCE) throw new Error('校园卡 ' + c.cardNo + ' 的余额超出范围。');
    });
  }

  function parseData(input) {
    const bytes = toBytes(input);
    if (bytes.length < 16) throw new Error('data.dat 太短（不足 16 字节），可能不是校园卡数据文件。');
    if (!validMagic(bytes)) throw new Error('data.dat 文件标识不正确，不是 CARDDB2 格式。');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const userCount = view.getInt32(8, true);
    const cardCount = view.getInt32(12, true);
    if (!Number.isInteger(userCount) || userCount < 1 || userCount > MAX_USERS) throw new Error('文件头里的用户数量超出 1—100 的范围。');
    if (!Number.isInteger(cardCount) || cardCount < 0 || cardCount > MAX_CARDS) throw new Error('文件头里的校园卡数量超出 0—100 的范围。');
    const expected = 16 + userCount * USER_SIZE + cardCount * CARD_SIZE;
    if (bytes.length !== expected) {
      throw new Error('data.dat 长度为 ' + bytes.length + ' 字节，与文件头声明的 ' + expected + ' 字节不一致。');
    }
    const users = [];
    let off = 16;
    for (let i = 0; i < userCount; i++) {
      users.push({
        id: view.getInt32(off, true),
        account: decodeField(bytes, off + 4, 32),
        password: decodeField(bytes, off + 36, 32),
        name: decodeField(bytes, off + 68, 32),
        role: view.getInt32(off + 100, true)
      });
      off += USER_SIZE;
    }
    const cards = [];
    for (let i = 0; i < cardCount; i++) {
      const yuan = view.getFloat64(off + 16, true);
      cards.push({
        cardNo: decodeField(bytes, off, 12),
        userId: view.getInt32(off + 12, true),
        balance: Math.round(yuan * 100),
        status: view.getInt32(off + 24, true)
      });
      off += CARD_SIZE;
    }
    validateData(users, cards);
    return { users, cards };
  }

  /* 仅回写余额和状态：用户区、卡号、持卡关系保持与原文件逐字节一致。 */
  function patchDataBytes(rawInput, cards) {
    const raw = toBytes(rawInput);
    const parsed = parseData(raw);
    if (!Array.isArray(cards) || cards.length !== parsed.cards.length) throw new Error('校园卡数量与原文件不一致，拒绝回写。');
    const out = raw.slice();
    const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
    let off = 16 + parsed.users.length * USER_SIZE;
    for (let i = 0; i < parsed.cards.length; i++) {
      const oldCard = parsed.cards[i];
      const newCard = cards[i];
      if (!newCard || newCard.cardNo !== oldCard.cardNo || newCard.userId !== oldCard.userId) {
        throw new Error('校园卡顺序或持卡人发生变化，拒绝回写。');
      }
      if (!Number.isInteger(newCard.balance) || newCard.balance < 0 || newCard.balance > MAX_BALANCE) {
        throw new Error('校园卡 ' + newCard.cardNo + ' 的余额超出范围。');
      }
      if (![1, 2].includes(newCard.status)) throw new Error('校园卡 ' + newCard.cardNo + ' 的状态非法。');
      view.setFloat64(off + 16, newCard.balance / 100, true);
      view.setInt32(off + 24, newCard.status, true);
      off += CARD_SIZE;
    }
    return out;
  }

  function buildDataBytes(users, cards) {
    validateData(users, cards);
    const out = new Uint8Array(16 + users.length * USER_SIZE + cards.length * CARD_SIZE);
    const view = new DataView(out.buffer);
    out.set(MAGIC, 0);
    view.setInt32(8, users.length, true);
    view.setInt32(12, cards.length, true);
    let off = 16;
    users.forEach((u) => {
      view.setInt32(off, u.id, true);
      encodeField(out, off + 4, u.account, 32);
      encodeField(out, off + 36, u.password, 32);
      encodeField(out, off + 68, u.name, 32);
      view.setInt32(off + 100, u.role, true);
      off += USER_SIZE;
    });
    cards.forEach((c) => {
      encodeField(out, off, c.cardNo, 12);
      view.setInt32(off + 12, c.userId, true);
      view.setFloat64(off + 16, c.balance / 100, true);
      view.setInt32(off + 24, c.status, true);
      off += CARD_SIZE;
    });
    return out;
  }

  function parseLedger(input) {
    let obj = input;
    if (typeof input === 'string') {
      try { obj = JSON.parse(input); } catch (e) { throw new Error('liushui.json 不是合法的 JSON：' + e.message); }
    }
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.LiuShuiLieBiao)) {
      throw new Error('liushui.json 格式不正确：缺少 LiuShuiLieBiao 数组。');
    }
    const seen = new Set();
    const list = [];
    obj.LiuShuiLieBiao.forEach((raw, i) => {
      if (!raw || typeof raw !== 'object') throw new Error('第 ' + (i + 1) + ' 笔流水的格式不正确。');
      const id = Number(raw.LiuShuiHao);
      const userId = Number(raw.YongHuBianHao);
      const amount = Number(raw.JinEFen);
      const balance = Number(raw.YuEFen);
      const time = String(raw.ShiJian == null ? '' : raw.ShiJian);
      if (!Number.isInteger(id) || id <= 0) throw new Error('第 ' + (i + 1) + ' 笔流水的流水号非法。');
      if (seen.has(id)) throw new Error('liushui.json 中存在重复流水号：' + id + '。');
      seen.add(id);
      if (raw.LeiXing !== 'ChongZhi' && raw.LeiXing !== 'XiaoFei') throw new Error('第 ' + (i + 1) + ' 笔流水的类型非法。');
      if (!Number.isInteger(userId) || userId <= 0) throw new Error('第 ' + (i + 1) + ' 笔流水的用户编号非法。');
      if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) throw new Error('第 ' + (i + 1) + ' 笔流水的金额非法。');
      if (!Number.isInteger(balance) || balance < 0 || balance > MAX_BALANCE) throw new Error('第 ' + (i + 1) + ' 笔流水的余额非法。');
      if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(time)) throw new Error('第 ' + (i + 1) + ' 笔流水的时间格式应为 YYYY-MM-DD HH:MM。');
      const cardNo = String(raw.KaHao == null ? '' : raw.KaHao);
      if (!cardNo) throw new Error('第 ' + (i + 1) + ' 笔流水缺少卡号。');
      list.push({
        LiuShuiHao: id,
        KaHao: cardNo,
        YongHuBianHao: userId,
        LeiXing: raw.LeiXing,
        JinEFen: amount,
        ShangHu: String(raw.ShangHu == null ? '' : raw.ShangHu),
        FenLei: String(raw.FenLei == null ? '' : raw.FenLei),
        ShiJian: time,
        YuEFen: balance
      });
    });
    list.sort((a, b) => a.ShiJian.localeCompare(b.ShiJian) || a.LiuShuiHao - b.LiuShuiHao);
    const maxId = list.reduce((m, x) => Math.max(m, x.LiuShuiHao), 0);
    const declared = Number(obj.XiaYiLiuShuiHao);
    const nextId = Math.max(Number.isInteger(declared) && declared > 0 ? declared : 1, maxId + 1);
    return { nextId, list };
  }

  function serializeLedger(nextId, list) {
    return JSON.stringify({ XiaYiLiuShuiHao: nextId, LiuShuiLieBiao: list }, null, 1);
  }

  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function timeKey(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

  /* 只在内存里构造的示例数据：不读取、不连接任何真实文件。 */
  function buildSampleData(now) {
    const base = now instanceof Date ? new Date(now.getTime()) : new Date();
    base.setSeconds(0, 0);
    const users = [
      { id: 1, account: 'demo_admin', password: '123456', name: '示例管理员', role: 1 },
      { id: 2, account: 'demo_yewu', password: '123456', name: '演示业务员', role: 2 },
      { id: 3, account: 'demo01', password: '123456', name: '小星', role: 3 },
      { id: 4, account: 'demo02', password: '123456', name: '阿满', role: 3 },
      { id: 5, account: 'demo03', password: '123456', name: '清和', role: 3 },
      { id: 6, account: 'demo04', password: '123456', name: '知夏', role: 3 },
      { id: 7, account: 'demo05', password: '123456', name: '一诺', role: 3 },
      { id: 8, account: 'demo06', password: '123456', name: '予安', role: 3 }
    ];
    const specs = [
      { userId: 3, cardNo: 'DEMO2026001', initial: 5200, status: 1, ops: [
        [-6, 'ChongZhi', 10000, '微信支付', '充值'], [-5, 'XiaoFei', 1850, '学苑食堂', '餐饮'],
        [-3, 'XiaoFei', 2200, '云选超市', '超市'], [0, 'XiaoFei', 1400, '学苑食堂', '餐饮']
      ] },
      { userId: 4, cardNo: 'DEMO2026002', initial: 12800, status: 1, ops: [
        [-6, 'XiaoFei', 3000, '学苑食堂', '餐饮'], [-4, 'ChongZhi', 5000, '支付宝', '充值'],
        [-1, 'XiaoFei', 2670, '云选超市', '超市'], [0, 'XiaoFei', 1200, '校园巴士', '交通']
      ] },
      { userId: 5, cardNo: 'DEMO2026003', initial: 3200, status: 1, ops: [
        [-5, 'ChongZhi', 8000, '校园充值机', '充值'], [-4, 'XiaoFei', 900, '图书馆打印', '图书文印'],
        [-2, 'XiaoFei', 1600, '云选咖啡', '餐饮'], [0, 'ChongZhi', 3000, '微信支付', '充值']
      ] },
      { userId: 6, cardNo: 'DEMO2026004', initial: 8800, status: 1, ops: [
        [-6, 'XiaoFei', 2400, '云选超市', '超市'], [-2, 'XiaoFei', 1500, '宿舍水电', '生活缴费'],
        [0, 'XiaoFei', 800, '学苑食堂', '餐饮']
      ] },
      { userId: 7, cardNo: 'DEMO2026005', initial: 15000, status: 1, ops: [
        [-5, 'XiaoFei', 3800, '云选超市', '超市'], [-3, 'ChongZhi', 2000, '银行卡', '充值'],
        [-1, 'XiaoFei', 1250, '学苑食堂', '餐饮'], [0, 'XiaoFei', 600, '校园巴士', '交通']
      ] },
      { userId: 8, cardNo: 'DEMO2026006', initial: 6800, status: 2, ops: [
        [-6, 'XiaoFei', 1100, '校园巴士', '交通'], [-2, 'ChongZhi', 4000, '微信支付', '充值']
      ] }
    ];
    const cards = [];
    const rows = [];
    const nowMinutes = base.getHours() * 60 + base.getMinutes();
    specs.forEach((spec, cardIndex) => {
      let balance = spec.initial;
      spec.ops.forEach((op, opIndex) => {
        const [dayOffset, type, amount, merchant, category] = op;
        const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset);
        let hh, mm;
        if (dayOffset === 0) {
          const total = Math.max(0, nowMinutes - 6 * (opIndex + cardIndex + 1));
          hh = Math.floor(total / 60); mm = total % 60;
        } else {
          const preset = [[8, 12], [12, 6], [18, 24], [7, 38]][opIndex % 4];
          hh = preset[0]; mm = preset[1];
        }
        balance += type === 'ChongZhi' ? amount : -amount;
        if (balance < 0) balance = 0; // 示例数据不产生负余额
        rows.push({
          KaHao: spec.cardNo,
          YongHuBianHao: spec.userId,
          LeiXing: type,
          JinEFen: amount,
          ShangHu: merchant,
          FenLei: category,
          ShiJian: dateKey(day) + ' ' + pad2(hh) + ':' + pad2(mm),
          YuEFen: balance
        });
      });
      cards.push({ cardNo: spec.cardNo, userId: spec.userId, balance, status: spec.status });
    });
    rows.sort((a, b) => a.ShiJian.localeCompare(b.ShiJian) || a.KaHao.localeCompare(b.KaHao));
    rows.forEach((row, i) => { row.LiuShuiHao = i + 1; });
    rows.sort((a, b) => a.ShiJian.localeCompare(b.ShiJian) || a.LiuShuiHao - b.LiuShuiHao);
    const nextId = rows.length + 1;
    return { users, cards, nextId, list: rows, rawData: buildDataBytes(users, cards) };
  }

  function yuan(cents) {
    const n = Number(cents) || 0;
    const abs = Math.abs(n);
    return (n < 0 ? '-' : '') + Math.floor(abs / 100) + '.' + String(abs % 100).padStart(2, '0');
  }

  return {
    MAX_USERS, MAX_CARDS, MAX_BALANCE, MAX_AMOUNT, USER_SIZE, CARD_SIZE,
    ROLE_NAMES, STATUS_NAMES,
    parseData, patchDataBytes, buildDataBytes, parseLedger, serializeLedger,
    buildSampleData, validateData, yuan, dateKey, timeKey
  };
});
