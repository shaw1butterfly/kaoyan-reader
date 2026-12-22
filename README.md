# kaoyan-reader｜考研英语外刊精读阅读器

纯静态的**「外刊书架 + 考研精读」双模式**站点：HTML + CSS + 原生 JavaScript，不使用 Vue/React 等框架，不依赖打包工具与任何外部 CDN，push 到 GitHub 后开启 GitHub Pages 即可直接访问。

- **外刊书架**：展示 Node 脚本扫描到的 Economist 电子书（封面、标题、来源、文件类型、正文导出状态），点开可浏览全书目录与章节。
- **精读练习库**：人工加工完成的篇目 —— 分段原文与对照译文、考研高频词与熟词僻义、短语积累、长难句结构解析、4 道考研式单选题及逐项错因分析。
- **联动**：在电子书预览页框选一段英文 → 一键【DeepSeek 生成译文 + 阅读习题】→ 由本地 AI 中转一次性产出**全文中文翻译 + 4 道考研阅读题** → 直接作答判分或进入原有三栏精读阅读器，所有精读交互不变。

## 核心设计：数据与视图分离

| 数据文件 | 内容 | 由谁生成 |
|---|---|---|
| `js/data/articles.js` | `window.ARTICLES` 精读文章 | 人工编写 / 脚本追加草稿 |
| `js/data/books.js` | `window.BOOKS` 书架清单（元信息 + 目录 + `textStatus`） | `node scripts/scan-economist.js --booklist` / `--export-text` |
| `js/data/books/<id>.js` | `window.BOOK_CHAPTERS[id]` 章节纯文本 + `window.BOOK_TOC[id]` 目录 | `--export-text` 批量导出 |
| `js/data/books/export-manifest.json` | 逐本导出状态、章节数、词数（与书架索引配套） | `--export-text` |
| `assets/covers/` | 书架封面图 | `--covers` 导出 |
| `js/data/dictionary.js` | 内置离线词典 + 不规则变形表 | 人工维护 |

页面与 `app.js` / `book.js` / `draft.js` 不写死任何文章数据。**新增精读文章只需在 `ARTICLES` 追加一个对象；新增书架书目只需重跑 Node 脚本**，都不用改页面代码。

> 为什么用 `window.xxx` 经典脚本而不是 `fetch` / ES Module：本地双击 `index.html`（`file://`）时 `fetch`、XHR 和 ES Module 会被 CORS 拦截；经典 `<script>` + 全局变量是唯一同时兼容「双击打开」与「GitHub Pages 静态托管」的方案。（AI 出题是唯一的跨域请求，只发往**本机** `127.0.0.1:3001`，由本地中转服务放行 CORS。）

## 目录结构

```
kaoyan-reader/
├── index.html             # 首页（外刊书架 + 精读练习库）
├── article.html           # 三栏精读阅读器，?id=文章id
├── book.html              # 电子书预览页，?id=书id 或手动选文件
├── draft.html             # AI 精读生成页（选段 → 一键译文 + 4 题 → 作答判分）
├── css/style.css          # 全部样式（三栏、书架、AI 结果、护眼主题、判分、响应式）
├── js/
│   ├── data/
│   │   ├── articles.js    # window.ARTICLES 精读文章
│   │   ├── books.js       # window.BOOKS 书架清单（脚本产物，需入库）
│   │   ├── books/*.js     # window.BOOK_CHAPTERS / BOOK_TOC 导出正文（需入库）
│   │   ├── books/export-manifest.json  # 导出状态元数据（需入库）
│   │   └── dictionary.js  # 内置离线词典
│   ├── vendor/            # 本地化的解析库（不引外网 CDN）
│   │   ├── jszip.min.js / epub.min.js        # epub.js 0.3.93
│   │   ├── pdf.min.js / pdf.worker.min.js    # pdf.js 3.11.174 legacy
│   │   └── ebook-parse.js                   # 统一解析封装 + MOBI PalmDOC 解压
│   ├── app.js             # 首页/阅读器：渲染、书架筛选、全文查词、判分、发音、导入
│   ├── book.js            # 预览页：按 textStatus 分支加载、目录切章、框选生成草稿
│   └── draft.js           # AI 生成页：选段、代理探测、译文与 4 题渲染、作答判分
├── scripts/
│   ├── scan-economist.js  # Node 批量扫描 / 正文导出（零第三方依赖）
│   └── lib/               # zip / epub / pdf / mobi / 文本工具解析模块
├── api-proxy/             # 【可选组件】本地 DeepSeek 中转服务，密钥只在这里
│   ├── server.js          # express + dotenv，POST /api/generate-reading-content（另保留旧接口）
│   ├── package.json       # 依赖：express、dotenv
│   ├── .env.example       # 配置模板（入库）
│   ├── .env               # 本机真实密钥（已 gitignore，绝不提交）
│   └── README.md          # 接口与启动说明
├── assets/covers/         # 书架封面（脚本产物，需入库）
├── README.md / GUIDE.md / .gitignore
```

## 项目启动方式

**① 静态网页**（必需，纯前端资源）

直接双击 `index.html`，或用 Live Server / `http-server` 起静态服务（地址栏行为与线上一致）：

```bash
python -m http.server 8000      # 或 npx serve . / VS Code Live Server
```

打开 `http://localhost:8000/`。**不启动任何后端也能完整使用**书架、预览、三栏精读、查词、护眼、判分、本地上传 epub。

**② 本地中转代理**（可选，仅 AI 一键生成需要）

```bash
cd api-proxy && npm install && cd ..
node api-proxy/server.js        # 或在 api-proxy/ 内 npm start
```

看到 `监听：http://127.0.0.1:3001` 即成功；`http://127.0.0.1:3001/api/health` 可检查。**不启动代理时**，【DeepSeek 生成译文 + 阅读习题】按钮自动置灰并提示「请先启动本地 AI 代理服务」，书架、预览、上传、三栏精读、答题判分完全不受影响。

## 两条核心命令

```bash
node scripts/scan-economist.js --export-text    # ① epub / mobi / 可复制文本 PDF 批量导出正文
node api-proxy/server.js                        # ② 启动本地 AI 代理服务（首次需 cd api-proxy && npm install）
```

静态网页资源可以照常推送到 GitHub / 开启 GitHub Pages；使用者**自行**在 `api-proxy/` 新建 `.env` 填入自己的 DeepSeek 密钥（模板见 `.env.example`），密钥不进仓库、不下发前端。

## 密钥配置（绝不提交仓库）

使用者**自行**在 `api-proxy/` 下新建 `.env`（复制 `.env.example`），填入自己的 DeepSeek API Key：

```
DEEPSEEK_API_KEY=你的密钥
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-chat
PORT=3001
```

- `.env`、`.env.*`（除 `.env.example`）、`api-proxy/node_modules/` 均已在根目录 `.gitignore` 忽略；`git add .` 不会带上密钥。
- 前端 HTML / JS / 静态资源里**没有任何 API Key**；密钥只由 `api-proxy/server.js` 在服务端读取，用于请求 `api.deepseek.com` 的 `Authorization` 头。
- 中转服务**只在本地自用**，只监听 `127.0.0.1`，不要部署到公网、不要做内网穿透。静态网页照常上传 GitHub / GitHub Pages，二者互不依赖。

## 依赖库与格式支持

| 格式 | 网页端（用户手动选文件） | Node 批量脚本 |
|---|---|---|
| `.epub` | epub.js 0.3.93 + JSZip 3.10.1（本地 `js/vendor/`） | 零依赖自实现 ZIP + OPF + XHTML（`scripts/lib/epub-reader.js`） |
| `.mobi` | 自带 PalmDOC LZ77 解压（`ebook-parse.js`） | 零依赖自实现 PalmDB + PalmDOC（`scripts/lib/mobi-reader.js`） |
| `.pdf` | pdf.js 3.11.174 legacy + 本地 worker | 零依赖对象表 + ToUnicode CMap + Tj/TJ 文字层（`scripts/lib/pdf-reader.js`） |
| `.txt` / `.md` | 直接文本解析 | 直接文本解析 |

依赖清单：网页端与 Node 扫描脚本**零第三方依赖**（解析库已本地化 / 自实现）；仅可选的 `api-proxy/` 需要 `express`、`dotenv`（Node 18+ 用原生 `fetch` 请求上游）。

**明确的能力边界**
- 浏览器**不能遍历本地文件夹**，不能自动批量读取网盘 / 本地目录；批量扫描与正文导出必须运行 Node 脚本，网页导入必须由用户手动选择单个文件。
- **图片扫描版 PDF**（无文字层）、**DRM 加密电子书**、**HUFF/CDIC 压缩 MOBI** 无法提取文字，统一提示「无法提取文字，请更换文件」；脚本以实际解析结果标 `parse-fail`，不做 `encrypted` 判定。
- PDF 网页预览为控制耗时只提取前 150 页文字层；Node 脚本可解析整本。
- 全量导出章节正文约 45MB / 103 本，属站点资源但仓库体积会变大；只想验证链路可用 `--export-text 3` 只导 3 本。
- 章节正文、导出元数据与封面**必须入库**；`scripts/economist-index.json`、`scripts/reading-drafts.json`、`*.bak`、`.env` 已忽略。

## epub 正文批量导出

```bash
node scripts/scan-economist.js --export-text          # 遍历整本书架：epub 优先 > mobi > 可复制文本 pdf
node scripts/scan-economist.js --export-text 10       # 只导出前 10 本（旧行为，向后兼容）
node scripts/scan-economist.js --booklist --covers    # 只更新书架清单与封面
```

导出内容：目录结构 + 章节纯文本（剔除 html 标签、实体、冗余换行与多余空白），逐本写入独立数据目录 `js/data/books/<id>.js`，并生成配套 `js/data/books/export-manifest.json` 与 `scripts/economist-index.json` 的 `export` 段；控制台逐本打印 `✔ [ready]` / `✗ [parse-fail]` 书名与原因。

`books.js` 中每本的 `textStatus`（以实际解析结果为准，**不写 encrypted 判定**）：

| 值 | 含义 | 书架卡片 | book.html 行为 |
|---|---|---|---|
| `ready` | 正文导出成功 | 【正文已导出】 | 直接加载预导出目录 + 正文浏览 |
| `not-exported` | 解析成功但本次未导出 | 【未导出】 | 提示运行 `--export-text`，保留上传临时预览 |
| `parse-fail` | 实际解析失败 | 【未导出】 | 友好提示、不阻塞页面，保留上传临时预览 |

旧版 `books.js` 无 `textStatus` 时，前端回退到 `hasText` 字段，向后兼容。

## 外刊书架 → 精读的完整流程

```bash
# 1) 扫描本地 Economist 目录 → 书架清单 + 全量正文导出 + 封面
node scripts/scan-economist.js --export-text
node scripts/scan-economist.js --booklist --covers

# 2) 可选：从章节切片生成考研阅读长度精读草稿并入库
node scripts/scan-economist.js --gen-reading --write --limit 5

# 3) 可选：合并网页端下载的草稿片段（正式入库仍需人工复核）
node scripts/scan-economist.js --merge import-xxx.js
```

网页侧：首页书架卡片 → `book.html?id=<书id>` 浏览全书 → 框选正文（或用「本章全文」）→ 生成精读草稿 → 【DeepSeek 生成译文 + 阅读习题】→ 一次拿到全文中文翻译与 4 道题 → 直接作答判分，或「进入三栏精读阅读器」使用全文查词、跟读、判分、解析。首页「导入文章」也可直接选 `.epub/.mobi/.pdf`，解析后提供【预览全书】/【选取段落生成精读草稿】。

## 一键生成中文翻译 + 4 道考研阅读题（可选能力）

`draft.html?id=<草稿id>` 从 `localStorage` 读取草稿（或回退 `articles.js`），选段功能保留；**页面没有任何人工出题表单或空白待填写占位框**，译文与题目全部由 AI 一次性输出展示。

- **按钮**：【DeepSeek 生成译文 + 阅读习题】把选段原文 POST 到 `http://127.0.0.1:3001/api/generate-reading-content`，按钮进入 loading 状态（生成中…请稍候）。
- **接口**：`article_text` 少于 300 词拒绝，超过 600 词自动截取前 600 词；请求开启 `response_format: {type:"json_object"}`，固定系统提示词要求先出整段流畅准确的中文译文，再按「细节事实 / 推理判断 / 主旨 / 作者态度 / 词义猜测」顺序出 4 道单选题，每题含 `question / A / B / C / D / answer / source_sentence / analysis / trap_type`，`trap_type` 仅限偷换概念、无中生有、扩大范围、正反混淆、答非所问。超时、上游报错、返回 JSON 异常、字段缺失都返回清晰错误码，前端弹窗提示且页面不崩溃。
- **页面直接渲染**两块内容：①全文中文翻译区；②四道题（题干、选项、答案、定位句、解析、陷阱类型）。题目沿用阅读器原有 `.question-card` 结构，**可正常点选作答、交卷、自动判分、重置重做**；AI 结果同时写入本机草稿，进入三栏阅读器时复用 `app.js` 原有判分逻辑。
- **固定提示**：页面常驻「译文与题目由 AI 自动生成，建议人工复核原文」。
- **可选依赖**：代理未启动时按钮置灰并提示「请先启动本地 AI 代理服务」，其余看书、答题功能完全不受影响。
- **不自动入库**：结果只写本机 `localStorage`（`kaoyan-reader:drafts`）；如需正式入库，仍须人工复核后自行合并。旧的 `/api/generate-reading-questions` 接口保留以向后兼容，但页面已不再调用。

**备注限制**：中转代理仅限本地自用（只监听 `127.0.0.1`，不部署公网）；AI 输出内容建议人工复核；带 DRM 加密的 epub 无法解析。

## 阅读器功能（全部保留，兼容旧数据）

- **三栏布局**（≥1024px）：左栏段落导航 + 总词表入口；中栏正文与练习；右栏核心词汇卡。<1024px 上下堆叠，段落导航变横向标签，词表可折叠。
- **全文任意单词查词**：正文每个英文单词可点，右栏词典面板给出音标、词性、英文释义、常用搭配、例句与朗读；预定义精读词优先展示人工解析并联动词卡。支持不规则变形反查（took→take、gone→go）；顶栏「查词：全部单词 / 仅生词」开关写入 localStorage。
- **词文双向联动**、**段落滚动联动**（IntersectionObserver）、**译文折叠**、**跟读本段**（speechSynthesis）、**护眼/标准主题**（localStorage 持久化）。
- **长难句与短语**：句式笔记折叠卡、短语积累（阅读识别 / 写作可迁移）。
- **考研式题目判分**：固定 1 细节 + 1 推理判断 + 1 主旨态度 + 1 词义猜测。点选即判分（正确项绿、错项红并展开错因与陷阱类型）；交卷后展开定位句原文、做题思路、难度提示、题型应试技巧、逐选项解析与得分；「重置重做」可清空重来。

## 新增一篇精读文章

1. 打开 `js/data/articles.js`，向 `window.ARTICLES` **追加一个对象**（照抄现有对象）。
2. schema：

```js
{
  id: "20250224-guardian-being-ordinary",   // 唯一，与 ?id= 一致，建议 YYYYMMDD-source-topic
  title: "...", source: "...", author: "...", date: "YYYY-MM-DD",
  topic: "...", level: "英语一", wordCount: 721, sourceUrl: "https://...",
  paragraphs: [ { id: "P01", text: "英文原段", translation: "中文译文" } ],
  words: [ { word: "elevate", phonetic: "/ˈelɪveɪt/", pos: "v.", level: ["考研"],
             meaning: "考研语境释义（优先僻义）", note: "搭配 / 真题用法", example: "原文例句", para: "P01" } ],
  phrases: [ { phrase: "lie at the heart of", meaning: "...", note: "阅读识别 / 写作可迁移" } ],
  sentences: [ { original: "...", structure: "主干：...；定语从句：...", grammar: "考点名",
                 translation: "...", tip: "..." } ],
  questions: [ {
    type: "细节题", stem: "...", options: ["A. ...", "B. ...", "C. ...", "D. ..."],
    answer: "A", analysis: "正确项依据 + 原文定位句", evidence: "定位句原文",
    thinking: "做题思路：定位方法 + 同义替换识别", difficulty: "中", tip: "题型应试技巧",
    wrongOptions: [ { option: "B", reason: "错因", trap: "偷换概念 / 无中生有 / 扩大范围 / 正反混淆 / 过度推理", evidence: "定位句原文" } ]
  } ]
}
```

可选字段（缺省时由 `app.js` 兜底，**旧文章不会报错**）：`category`（`economist` / `考研精读`，按 `source` 推断）、`status: 'draft'`（草稿徽章）、`draftNote`、`bookId` / `chapterId`；题目里的 `evidence / thinking / difficulty / tip` 与 `wrongOptions[].evidence` 为考研应试解析字段。

3. 内容约定：生词优先考研高频词与熟词僻义，跳过高考 / 四级简单词；短语标注阅读识别或写作仿写用途；长难句 3–5 句，优先定语从句、状语从句、非谓语、分割结构、倒装；题目严格按考研命题套路，题序顺原文段落顺序，干扰项标注陷阱类型。
4. 刷新首页：新卡片自动出现，点击即以 `?id=新id` 打开阅读器。

> `paragraphs[].id` 用 `P01`…`Pnn`；`words[].para` 必须指向存在的段落 id；`questions[].answer` 用 `A/B/C/D`。

## 开启 GitHub Pages

```bash
git init
git add .
git commit -m "init kaoyan-reader"
git remote add origin https://github.com/<用户名>/kaoyan-reader.git
git push -u origin main
```

仓库 **Settings → Pages → Source** 选 **Deploy from a branch**，分支 `main`、目录 `/ (root)`，保存后访问 `https://<用户名>.github.io/kaoyan-reader/`。纯静态站点，无需 Actions、无需构建、无需 `npm install`（`api-proxy/` 只是本机可选工具，Pages 不会执行它）。站内均为相对路径，改仓库名不影响功能。

> 推送前建议 `git status --ignored` 确认 `api-proxy/.env` 处于忽略列表；**绝不把密钥硬编码进前端代码或提交进仓库**。

## 版权声明

- 外刊原文仅供个人学习与研究使用，版权归原刊物及原作者所有；每篇在 `sourceUrl` 与页脚附来源链接，不作商业用途。
- 书架封面与章节正文来自本机电子书，仅用于个人学习索引；如涉及侵权请联系删除。
- 中文译文、词汇释义、长难句解析、题目与解析为学习性整理，不构成任何考试机构的官方材料。
- **AI 辅助生成的译文与解析、题目，以及脚本/网页生成的草稿，须人工核对原文、词义、长难句、题目逻辑之后再入库提交到 git。**

## 自检清单

- [x] 桌面端三栏（阅读器 / 预览页）正常，移动端 <1024px 堆叠不塌陷、无水平溢出
- [x] 点正文任意词 / 点词卡双向联动、不规则变形还原、查词开关持久化正常
- [x] 译文折叠、题目判分、交卷解析、重置重做、跟读、主题与 localStorage 持久化正常
- [x] 首页搜索、来源筛选、书架搜索与格式筛选、手动导入、Node 批量扫描与片段合并可用
- [x] `--export-text` 全量导出 103 本均 ready，导出元数据与书架状态标签配套；未导出 / parse-fail 分支提示不阻塞页面
- [x] Node 扫描 → 书架 → 打开电子书 → 选段 → 生成精读草稿 → AI 生成页 → 三栏阅读器 + 考研习题 全链路通过
- [x] 本地中转 300–600 词长度校验、json_object、超时/上游错/格式异常友好提示；密钥仅存 .env 且被 gitignore 忽略
- [x] 一键生成按钮：代理未启动置灰、启动后一次渲染译文 + 4 题、可作答卷判分、无人工出题表单、不自动写 articles.js
- [x] epub / mobi / 可复制文本 pdf 均能提取；扫描版、DRM 加密、HUFF 压缩明确提示无法提取文字
- [x] 数据与视图分离，新增文章无需改 `app.js`；旧 schema 文章正常加载；无控制台报错
- [x] 无外部框架、无 CDN、无构建工具，`file://` 双击可用
