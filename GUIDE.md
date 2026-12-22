# 使用说明（v0.5 · 书库 + 精读双模式 + 正文批量导出 + 一键 AI 译文与习题）

> 原文仅供个人学习与研究使用，版权归原刊物及原作者所有，附来源链接，不作商业用途。
> **导入 / 扫描 / 选段 / AI 生成只是得到草稿，必须人工校验、完善内容之后才能上线使用。AI 生成的译文与题目须人工复核后再入库提交到 git。**
>
> 两条核心命令：`node scripts/scan-economist.js --export-text`（批量导出正文）与 `node api-proxy/server.js`（启动本地 AI 代理）；静态网页可照常推送 GitHub，使用者自行新建 `api-proxy/.env` 填入 DeepSeek 密钥。

## 一、必须先知道的安全限制

- **网页永远不能自动遍历本地文件夹**。浏览器在 `file://` 与 GitHub Pages 下都不能读取 `D:\english-magazine\...\01_economist` 之类的本地目录，也不能读网盘目录。
- 因此分两条路：**批量扫描与正文导出必须独立运行 Node 脚本**（模式 B）；**网页端导入必须由用户手动用文件选择框选单个电子书文件**（模式 A）。
- 书架数据 `js/data/books.js`、章节正文 `js/data/books/<id>.js`、导出元数据 `js/data/books/export-manifest.json`、封面 `assets/covers/` 都是 Node 脚本的产物，属于站点资源，**需要一起入库**；本机清单 `scripts/economist-index.json`、草稿 `scripts/reading-drafts.json`、`*.bak` 已被 `.gitignore` 忽略。
- **API 密钥**：`api-proxy/.env`、`.env.*`（除 `.env.example`）与 `api-proxy/node_modules/` 已忽略，绝不提交 GitHub；前端静态资源里没有任何密钥。中转服务只监听 `127.0.0.1`，**仅本地自用，不要公网部署**。

## 二、依赖库与支持的格式

| 格式 | 网页端解析（浏览器内） | Node 脚本解析 |
|---|---|---|
| `.epub`（优先） | epub.js 0.3.93 + JSZip 3.10.1 | 零依赖 ZIP + OPF + XHTML，提取书名、作者、目录、章节、封面 |
| `.mobi` | 自带 PalmDOC LZ77 解压（无成熟浏览器库） | 零依赖 PalmDB + PalmDOC + MOBI/EXTH 元信息 |
| `.pdf` | pdf.js 3.11.174 legacy + 本地 worker | 零依赖对象表 + ToUnicode CMap + Tj/TJ 文字层 |
| `.txt` / `.md` | 直接文本切段 | 直接文本切段 |

- 依赖库全部本地化在 `js/vendor/`（含 `ebook-parse.js` 统一封装），**不加载任何外部 CDN**，许可证见各 `*.min.js` 头部。
- Node 脚本与 `scripts/lib/` 解析模块**零第三方依赖**，Node 18+ 直接跑，无需 `npm install`。
- **可选组件 `api-proxy/` 的依赖**：`express`、`dotenv`（首次 `cd api-proxy && npm install`）；其余用 Node 18+ 原生 `fetch`。
- **无法提取文字的情况**（统一提示「无法提取文字，请更换文件」，脚本日志也会标注跳过原因）：
  - 图片扫描版 PDF（只有图片、无文字层）；
  - DRM / 加密 PDF 与加密 EPUB / MOBI（`META-INF/encryption.xml`、`/Encrypt`、PalmDOC encryption 标记）；
  - HUFF/CDIC 压缩的 MOBI；
  - ZIP / OPF / PalmDB 结构损坏的文件。
- 脚本**不做 `encrypted` 状态判定**，一律以实际解析结果标 `parse-fail`；网页端 PDF 预览为控制耗时只提取**前 150 页**文字层，Node 脚本可解析整本。

## 三、模式 B：Node 批量扫描与 epub 正文导出

```bash
# 【推荐】全量正文导出：遍历整本书架，epub 优先 > mobi > 可复制文本 pdf
#        提取目录 + 章节纯文本（剔除 html 标签、冗余换行、多余空白），逐本打印成功/失败书名
node scripts/scan-economist.js --export-text

# 只导出前 10 本（旧行为，向后兼容）；同时导出封面
node scripts/scan-economist.js --export-text 10 --covers

# 只更新书架清单与封面（不生成精读草稿，不改 articles.js）
node scripts/scan-economist.js --booklist --covers

# 从章节切片生成考研阅读长度（300~750 词）的精读草稿 → scripts/reading-drafts.json
node scripts/scan-economist.js --gen-reading --limit 5

# 并把草稿合并进 js/data/articles.js（自动 .bak 备份、按 id 去重）
node scripts/scan-economist.js --gen-reading --write --limit 5

# 合并网页端下载的草稿片段（正式入库仍需人工复核）
node scripts/scan-economist.js --merge import-xxx.js

# 其他目录 / 只列文件名不解析（快速清单）
node scripts/scan-economist.js --dir D:\path\to\01_economist
node scripts/scan-economist.js --no-parse --booklist
```

参数：`--booklist`、`--gen-reading`、`--write`、`--merge <文件>`、`--dir <路径>`、`--limit N`（草稿篇数）、`--export-text`（无数字=全量）/ `--export-text N`（前 N 本）、`--covers`、`--no-parse`、`--help`。

**三种产物**
1. **书库索引清单**：`js/data/books.js`（本期次，含书名、作者、来源、日期、格式、章节目录、封面路径、`textStatus`）+ `scripts/economist-index.json`（完整文件清单、跳过日志、`export` 汇总）。
2. **正文导出数据**：独立目录 `js/data/books/<id>.js`（`window.BOOK_CHAPTERS[id]` 章节纯文本 + `window.BOOK_TOC[id]` 目录）与 `js/data/books/export-manifest.json`（逐本状态、章节数、词数、导出文件路径）。全量约 103 本 / 45MB，只想验证可用 `--export-text 3`。
3. **精读草稿**（可选）：`scripts/reading-drafts.json` 或直接合并进 `articles.js`。草稿**只含原文、标题、来源**，`words / phrases / sentences` 为空、`translation` 为空、`questions` 是四类题型的占位模板 —— 后续人工补全。

**状态标记**（写进 `books.js`，书架卡片据此显示【正文已导出】/【未导出】）：

| `textStatus` | 含义 | `book.html` 行为 |
|---|---|---|
| `ready` | 正文导出成功 | 直接加载预导出目录 + 正文浏览 |
| `not-exported` | 解析成功但本次未导出 | 提示运行 `node scripts/scan-economist.js --export-text`，保留上传临时预览 |
| `parse-fail` | 实际解析失败 | 友好提示、不阻塞页面，保留上传临时预览 |

## 四、模式 A：网页端手动导入与全书预览

首页「导入文章」文件框支持 `.epub / .mobi / .pdf / .txt / .md`：

1. 选文件 → 浏览器内解析（epub.js / pdf.js / 自带 MOBI 解压），不上传服务器、不联网。
2. 解析成功后出现三个动作：
   - **预览全书** → `book.html` 简易电子书预览页，左侧目录切章、中栏章节正文；
   - **选取段落生成精读草稿** → 跳到预览页并定位到选取面板，用鼠标框选一段英文后点「用选中段落生成草稿」；
   - **直接用首章生成草稿** → 在首页生成草稿对象，可「加入本站草稿」/「DeepSeek 生成译文 + 阅读习题」/「下载 JS 片段」/「复制 JSON」。
3. 也可直接打开 `book.html`，用页面顶部的「打开本地电子书」自己选文件，效果相同；上传解析是**临时预览，不持久写入项目文件**。
4. `txt/md` 仍走原来的直接草稿路径，向后兼容。

## 五、完整链路：书架 → 精读练习 → 考研习题

```
node scripts/scan-economist.js --export-text        # 全量正文导出，逐本 ready / parse-fail 日志
        ↓ js/data/books.js + js/data/books/<id>.js + export-manifest.json
首页「外刊书架」卡片（【正文已导出】/【未导出】）
        ↓ 点卡片 book.html?id=economist-2025-01-04（ready 直接加载目录 + 正文）
电子书预览：目录切章 → 框选正文（或「用本章全文生成草稿」）
        ↓ 生成草稿对象（原文 / 标题 / 来源 + 4 题占位模板）
【DeepSeek 生成译文 + 阅读习题】→ draft.html?id=<草稿id>&auto=1（可选本地代理）
        ↓ 一次生成并直接渲染：全文中文翻译 + 4 道考研阅读题
        ↓ 页面内即可作答 / 交卷 / 自动判分；AI 结果写入 localStorage:kaoyan-reader:drafts
「进入三栏精读阅读器」
article.html?id=<新id>：全文查词 / 跟读 / 译文 / 考研四题判分 / 解析
```

页面没有人工出题表单与空白占位框；**1 细节事实题 + 1 推理判断题 + 1 主旨/作者态度题 + 1 词义猜测题**由 AI 按固定顺序输出，每题带答案、定位句、解析与陷阱类型（偷换概念 / 无中生有 / 扩大范围 / 正反混淆 / 答非所问）。题目结构与三栏阅读器一致，判分逻辑完全复用；正式入库仍需人工复核后自行合并。

## 六、本地 DeepSeek 中转与一键 AI 精读（可选）

**启动**（静态网页仍按 Live Server / `python -m http.server 8000` 启动，两个进程互不依赖）：

```bash
cd api-proxy && npm install && cd ..
node api-proxy/server.js         # http://127.0.0.1:3001
```

**配置密钥**：使用者自行复制 `api-proxy/.env.example` 为 `api-proxy/.env`，填 `DEEPSEEK_API_KEY=你的密钥`（其余 `DEEPSEEK_BASE_URL` / `DEEPSEEK_MODEL` / `PORT` 已有默认值）。不配置时接口返回友好错误；`.env` 与 `node_modules` 已被忽略，**不会提交到 GitHub**。依赖仅 `express`、`dotenv`。

**一键生成**：`draft.html?id=<草稿id>` → 原文段落（默认草稿全文，可框选一段，300–600 词）→ 【DeepSeek 生成译文 + 阅读习题】→ loading → 页面直接渲染**全文中文翻译**与**四道题（题干、选项、答案、定位句、解析、陷阱类型）**。从书架上点选段后的同名按钮会带 `&auto=1`，代理可用时自动发起生成。结果只写本机 `localStorage` 草稿，**不会自动写入 `articles.js`**；题目保持原有结构，可正常作答、交卷、自动判分、重置重做，也可「进入三栏精读阅读器」继续精读。

**接口**：`POST http://127.0.0.1:3001/api/generate-reading-content`，body `{ "article_text": "..." }`；`GET /api/health` 供前端探测。少于 300 词返回错误，超过 600 词自动截取；开启 `response_format:{type:"json_object"}`，返回 `{"translation":"中文全文翻译","questions":[4 道题]}`；接口报错、超时（默认 90s）、返回格式异常、字段缺失、陷阱类型不合法均返回 `{ok:false, code, error}`，前端弹窗提示且页面不崩溃。旧的 `/api/generate-reading-questions` 保留向后兼容，页面不再调用。**代理未启动时按钮置灰并提示「请先启动本地 AI 代理服务」**，其余看书、答题功能不受影响。

> 页面固定提示：**译文与题目由 AI 自动生成，建议人工复核原文。**
> 限制：中转代理仅限本地自用（只监听 127.0.0.1，不部署公网）；AI 输出建议复核；带 DRM 加密的 epub 无法解析。

## 七、首页与阅读器（原有能力全部保留）

- **首页双视图**：外刊书架（封面、标题、来源、格式、日期、导出状态；搜索框 + EPUB/MOBI/PDF 筛选）与精读练习库（原有卡片、搜索、来源筛选）。书架默认渲染前 60 本保证首屏速度，搜索/筛选时显示全部匹配。
- **全文任意单词查词**：正文每个英文单词可点，右侧词典面板给音标、词性、英文释义、常用搭配、例句与朗读；不规则变形反查（took→take、gone→go）；预定义精读词优先展示人工解析并与词卡双向联动；「查词：全部单词 / 仅生词」开关写入 localStorage。
- **三栏精读阅读器**：段落导航与滚动联动、译文折叠、跟读本段、护眼/标准主题、句式笔记、短语积累、发音开关、返回首页 —— 均未改动。
- **考研式习题**：固定四类题型；点选即判分（正确项绿、错项红并展开错因与陷阱类型）；交卷展开定位句原文、做题思路、难度提示、题型应试技巧、逐选项解析与得分；「重置重做」清空重来。

## 八、人工校对流程（入库前必做）

1. 核对**原文**：与源文件逐段比对，确认无漏段、乱序、乱码、页眉页脚与广告残留。
2. 核对**词义与短语**：只留考研高频词、熟词僻义；标注阅读识别 / 写作可迁移用途。
3. 核对**长难句**：3–5 句，主干划分、语法考点、译文、应试提示逐条复核。
4. 核对**题目逻辑**：四类题型配比、题序、干扰项陷阱类型（偷换概念 / 无中生有 / 扩大范围 / 正反混淆 / 答非所问）、定位句、答案唯一性；**AI 生成题额外逐项核对定位句是否真在原文、错因是否对应本选项**。
5. 核对**中文译文**与 AI 生成解析，最后才 `git add / commit`；提交前 `git status --ignored` 确认 `.env` 在忽略列表。

> 电子书封面与章节正文来自本机资源，仅作个人学习索引；如涉及侵权请联系删除。
