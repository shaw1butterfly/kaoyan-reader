# api-proxy｜DeepSeek 本地中转服务（可选组件）

静态网页本身**不含任何密钥**，也不依赖本服务即可正常运行。只有在选段后点【DeepSeek 生成译文 + 阅读习题】时，才需要启动这个本地中转：一次请求同时产出**全文中文翻译 + 4 道考研阅读题**。

## 启动

```bash
cd api-proxy
npm install          # 首次安装依赖：express、dotenv（node_modules 已被忽略）
cd ..
node api-proxy/server.js
```

或在 `api-proxy/` 目录内执行 `npm start`。看到 `监听：http://127.0.0.1:3001` 即启动成功。
也可直接访问 `http://127.0.0.1:3001/api/health` 检查。

## 配置密钥

把 `.env.example` 复制为 `.env`，填入自己的 DeepSeek API Key：

```
DEEPSEEK_API_KEY=你的密钥
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-chat
PORT=3001
```

- `.env` 与 `node_modules/` 已在项目根 `.gitignore` 中忽略，**不会提交到 GitHub**；使用者自行新建 `.env`。
- 密钥只由本 Node 进程读取，出现在发给 `api.deepseek.com` 的 `Authorization` 头里；前端 HTML/JS/静态资源里没有任何密钥。
- 不配置密钥时接口返回友好错误「未配置 DEEPSEEK_API_KEY」，页面弹窗提示，不会崩溃。

## 接口

### `GET /api/health`
前端探测代理是否启动，返回 `{ ok, model, keyConfigured, minWords, maxWords, endpoints }`。

### `POST /api/generate-reading-content`（主接口）

请求：`{ "article_text": "外刊英文原文段落" }`

- 少于 **300 词** → 400 + 错误提示；超过 **600 词** → 自动截取前 600 词，并在响应的 `warnings` 中标注。
- 请求 DeepSeek 时开启 `response_format: {type:"json_object"}`，固定系统提示词要求：①整段流畅准确的中文译文；②四道单选题，顺序严格为细节事实 / 推理判断 / 主旨·作者态度 / 词义猜测；不要输出额外说明文字。
- 模型返回结构：`{"translation":"中文全文翻译","questions":[4 道题]}`；每题字段 `question`、`A/B/C/D`、`answer`、`source_sentence`、`analysis`、`trap_type`，`trap_type` 只能是偷换概念、无中生有、扩大范围、正反混淆、答非所问。
- 成功响应：`{ ok:true, translation, questions:[4], inputWords, truncated, warnings, usage }`。前端直接渲染译文区与四道题（题干、选项、答案、定位句、解析、陷阱类型），题目可继续作答、交卷、自动判分。
- 失败统一返回 `{ ok:false, code, error }`，`code`：`empty_text`、`text_too_short`、`no_api_key`、`upstream_error`、`timeout`、`bad_format`、`bad_upstream_json`、`empty_completion`、`network_error`、`bad_request_body`。已覆盖接口报错（401/429 有专门说明）、超时（默认 90s）、返回格式异常、译文缺失、字段缺失、陷阱类型不合法等情况。

### `POST /api/generate-reading-questions`（旧接口，向后兼容保留）

只返回 `{ ok:true, questions:[4], ... }`，不含译文；前端页面已不再调用，仅供旧脚本/外部调用继续使用。

## 限制

- **只在本地自用**：服务只监听 `127.0.0.1`，不要部署到公网、不要做内网穿透、不要把端口暴露到公网；静态网页可照常推送 GitHub / GitHub Pages。
- 依赖清单仅 `express` + `dotenv`（Node 18+ 原生 `fetch` 用于请求上游，无需 axios 等）。
- AI 生成内容**建议人工复核原文**；本服务不会写入任何项目数据文件，AI 结果只由前端写进浏览器本机 `localStorage` 草稿。
- 带 DRM 加密的 epub、图片扫描版 PDF 无法解析文字；正文批量导出请用 `node scripts/scan-economist.js --export-text`。
