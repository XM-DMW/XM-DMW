# 星云校园卡 · Web 界面版（静态在线演示）

本目录是课程项目「星云校园卡」Web 界面版的静态托管副本，供 GitHub Pages 在线演示。
界面与数据来自课程提交物 `信息系统设计_终稿\演示系统\Web界面版\`，原版后端 `FuWuQi.py` 没有改动。

## 文件

| 文件 | 说明 |
| --- | --- |
| `index.html` | 课程项目原入口。只改了两处绝对路径（`/YangShi.css` → `YangShi.css`、`/JiaoHu.js` → `JiaoHu.js`），新增 favicon，并在 `JiaoHu.js` 之前引入 `static-api.js`。 |
| `YangShi.css` | 原样复制，未改动。 |
| `JiaoHu.js` | 原样复制，只把退出登录后的 `window.location.href = "/"` 改为页内 `XianShiDengLu()`（不刷新页面，便于同一页面换账号演示；刷新/重开页面才重置数据）。 |
| `ChangJing.html` | 原样复制，未改动（独立插画页，无外部依赖）。 |
| `data.dat` | 原样复制。C 核心版同格式：`CARDDB2\0`、小端序、43 用户 / 38 张卡。 |
| `liushui.json` | 原样复制。432 笔流水，`XiaYiLiuShuiHao` = 433。 |
| `static-api.js` | **新增**。浏览器内按 `FuWuQi.py` 契约实现全部 `/api/*` 接口的静态 shim。 |

## static-api.js 做了什么

- 覆写本页（iframe 内）的 `window.fetch`：只拦截同源、路径含 `/api/` 的请求（`"/api/DengLu"`、绝对 URL、`"api/DengLu"` 都处理），其余请求交还原生 fetch。
- 载入同目录的 `data.dat` 与 `liushui.json`，解析成与 `FuWuQi.py` 相同字段的内存结构（`YongHuLieBiao` / `XiaoYuanKaLieBiao` / `LiuShuiLieBiao` / `XiaYiLiuShuiHao`）。
- 返回真实的 `Response`，统一 `{"ChengGong": 布尔, "XiaoXi": 提示, "ShuJu": 数据}`；未登录 401、越权 403、业务校验失败 400、成功 200。
- 会话只存在页面内存变量里（`HuiHuaBianHao`）。同一页面内退出后换账号登录数据仍保留；**刷新 / 重新打开页面**会重新载入原始 `data.dat` 与 `liushui.json`。
- 不写回任何文件，不会发出 `/api/*` 网络请求。

### 覆盖的 17 个端点

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/JianKang` | 健康检查 |
| GET | `/api/DangQian` | 当前登录用户公开信息（未登录 401） |
| GET | `/api/ZongLan` | 总览统计（管理员 / 业务员） |
| GET | `/api/YongHuLieBiao` | 用户与校园卡列表（管理员 / 业务员） |
| GET | `/api/LiuShui` | 流水：学生仅本人，管理角色全部，按时间倒序 |
| POST | `/api/DengLu` | 登录（账号 / 密码校验，成功后写内存会话） |
| POST | `/api/DengChu` | 退出登录（清空会话） |
| POST | `/api/ZhuCe` | 学生自助注册（校验两次密码） |
| POST | `/api/ChongZhi` | 学生充值（金额以分计、余额上限 10000.00） |
| POST | `/api/XiaoFei` | 学生付款码消费（商户 / 分类截断规则一致） |
| POST | `/api/ShangHuShouKuan` | 管理角色按卡号收款 |
| POST | `/api/GuaShi` | 挂失：学生本人卡，管理角色按卡号 |
| POST | `/api/JieGua` | 解挂：同上 |
| POST | `/api/KaiKa` | 开卡（仅学生；卡号 `XY` + 顺延 8 位，初始 20260138 → 20260139） |
| POST | `/api/ChuangJianYongHu` | 新建用户（仅管理员；自动生成用户编号） |
| POST | `/api/ShanChuYongHu` | 删除用户（仅管理员；有余额的卡、初始管理员会被拦截） |
| POST | `/api/XiuGaiMiMa` | 修改密码（原密码 / 合法性 / 不得与原密码相同） |

## 演示账号（密码均为 123456）

| 角色 | 账号 | 姓名 | 备注 |
| --- | --- | --- | --- |
| 管理员 | `admin` | 系统管理员 | 可新建 / 删除用户 |
| 业务员 | `yewu01` | 汪北阳 | 可开卡、挂失 / 解挂、收款 |
| 业务员 | `yewu02` | 周雨桐 | 第二名业务员 |
| 学生 | `20260101` | 林小满 | 有卡，初始余额 871.50 元 |
| 学生 | `20260139` / `20260140` | 徐星澜 / 曹雨眠 | 未开卡，可演示开卡 |

## 演示边界

- 总览的「今日消费 / 近 7 日趋势」按浏览器当前日期统计（与 `FuWuQi.py` 用 `datetime.now()` 一致）。演示数据是 2026-12-21 的，所以刚打开直接登录后台时今日为 0；先让学生充值 / 消费，再在**同一页面**退出并用业务员或管理员登录，就能看到今日交易与趋势。刷新即可恢复初始快照。
- 与 `FuWuQi.py` 的差异仅在于：数据改动只存在当前页面内存（不落盘）、会话为单页面变量（没有 Cookie / 多标签共享）、整数字符串等极端输入的类型宽容度按 JS 习惯做了等价处理。
- 本地自测脚本：`D:\PPPj\TTTLs\tools\xingyun-campus\verify_site.py`（Playwright + 本地 http.server，169 项断言）。
