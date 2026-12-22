#!/usr/bin/env node
/*
 * kaoyan-reader · DeepSeek 本地中转服务（可选组件，仅本地自用）
 * ----------------------------------------------------------------------------
 * 启动：cd api-proxy && npm install && cd .. && node api-proxy/server.js（或 npm start）
 * 配置：在本目录新建 .env（.gitignore 已忽略，绝不提交仓库）：
 *   DEEPSEEK_API_KEY=你的密钥
 *   DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
 *   DEEPSEEK_MODEL=deepseek-chat
 *   PORT=3001
 *
 * 【安全约束】
 * - API Key 只在本进程内从 .env 读取，绝不下发到前端、绝不写进 html / js / 静态资源。
 * - 只监听 127.0.0.1，**不要部署到公网**，不要做内网穿透。
 * - 静态网页仍是纯前端资源，可以照常上传 GitHub / GitHub Pages；
 *   不启动本服务时，页面里的【DeepSeek 生成译文 + 阅读习题】按钮会置灰并提示。
 * - CORS 仅为了本地静态页（file:// 或 localhost 其它端口）能调用本机接口。
 *
 * 接口：
 *   GET  /api/health                       健康检查（前端探测代理是否启动）
 *   POST /api/generate-reading-content    接收 { article_text }，返回 { ok, translation, questions }
 *   POST /api/generate-reading-questions  旧接口，仅返回 { ok, questions }（向后兼容保留）
 */
'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');

const API_KEY = process.env.DEEPSEEK_API_KEY || '';
const BASE_URL = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';
const PORT = Number(process.env.PORT || 3001);
const TIMEOUT_MS = Number(process.env.DEEPSEEK_TIMEOUT_MS || 90000);
const MIN_WORDS = 300;
const MAX_WORDS = 600;
const TRAPS = ['偷换概念', '无中生有', '扩大范围', '正反混淆', '答非所问'];

/* 旧接口系统提示词：只出 4 道题 */
const SYSTEM_PROMPT_QUESTIONS = [
  '你是考研英语阅读命题专家。基于给到的英文外刊段落，生成4道单选题，严格按顺序：',
  '1.细节事实题',
  '2.推理判断题',
  '3.主旨/作者态度题',
  '4.词义猜测题',
  '输出纯 JSON，外层为 {"questions":[]}，不要额外文字。',
  '每一题字段：',
  'question：题干',
  'A、B、C、D：四个选项文本',
  'answer：正确选项字母（A/B/C/D）',
  'source_sentence：原文对应的定位原句',
  'analysis：解析：说明正确选项理由，并且逐条说明 A/B/C/D 错误选项错在哪',
  'trap_type：填写干扰陷阱类型，从这几个里面选：偷换概念、无中生有、扩大范围、正反混淆、答非所问'
].join('\n');

/* 新接口系统提示词：整段中文译文 + 4 道题，一次输出 */
const SYSTEM_PROMPT_CONTENT = [
  '你是考研英语命题专家。针对提供的英文外刊段落，输出 JSON。内容包含两项：',
  '①整段流畅准确的中文译文；',
  '②四道单选题，顺序严格：1. 细节事实题，2. 推理判断题，3. 主旨 / 作者态度题，4. 词义猜测题。',
  '返回结构：{"translation":"中文全文翻译","questions":[数组]}',
  '每道题字段：question，A，B，C，D，answer，source_sentence，analysis，trap_type',
  'trap_type 只能从下面选取：偷换概念、无中生有、扩大范围、正反混淆、答非所问',
  '不要输出任何额外说明、解释文字。'
].join('\n');

const app = express();
app.disable('x-powered-by');

/* 本地跨域支持：静态页可能在 file:// 或 http://localhost:8000 */
app.use(function (req, res, next) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
  next();
});
app.use(express.json({ limit: '1mb' }));

function countWords(s) {
  return String(s || '').trim().split(/\s+/).filter(function (w) { return /[A-Za-z0-9]/.test(w); }).length;
}
function fail(res, status, code, error) {
  return res.status(status).json({ ok: false, code: code, error: error });
}
/* 带错误码的自定义异常：统一转成 {ok:false, code, error} 返回前端 */
function ProxyError(status, code, message) {
  this.status = status; this.code = code; this.message = message;
}
ProxyError.prototype = Object.create(Error.prototype);
ProxyError.prototype.constructor = ProxyError;
function sendError(res, e) {
  if (e instanceof ProxyError) return fail(res, e.status, e.code, e.message);
  return fail(res, 502, 'network_error', '调用 DeepSeek 失败：' + (e && e.message ? e.message : '网络异常') + '。请检查网络与本地代理配置。');
}
/* 有些模型会自作主张包一层 ```json 围栏，这里做容错剥离 */
function stripFence(s) {
  return String(s || '').trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

app.get('/api/health', function (req, res) {
  res.json({
    ok: true,
    service: 'kaoyan-reader-api-proxy',
    model: MODEL,
    keyConfigured: !!API_KEY,
    minWords: MIN_WORDS,
    maxWords: MAX_WORDS,
    endpoints: ['/api/generate-reading-content', '/api/generate-reading-questions'],
    note: '仅本地自用，请勿公网部署'
  });
});

/* ---------------- 公共：入参校验 ---------------- */
function validateArticleText(req) {
  const raw = req.body && req.body.article_text;
  let text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!text) throw new ProxyError(400, 'empty_text', '缺少 article_text（外刊原文段落），请先选取原文再生成题目。');

  /* 长度校验：下限 300 词直接报错；上限 600 词自动截断并在响应里标注 */
  let words = text.trim().split(/\s+/).filter(function (w) { return /[A-Za-z0-9]/.test(w); });
  if (words.length < MIN_WORDS) {
    throw new ProxyError(400, 'text_too_short',
      '原文仅 ' + words.length + ' 词，少于 ' + MIN_WORDS + ' 词，不足以命制 4 道考研阅读题。请选取更长的段落（300–600 词）。');
  }
  let truncated = false;
  if (words.length > MAX_WORDS) {
    text = words.slice(0, MAX_WORDS).join(' ');
    truncated = true;
  }
  if (!API_KEY) {
    throw new ProxyError(500, 'no_api_key',
      '未配置 DEEPSEEK_API_KEY：请在 api-proxy/.env 中填入自己的密钥后重启服务（.env 已被 .gitignore 忽略）。');
  }
  return { text: text, truncated: truncated, inputWords: truncated ? MAX_WORDS : words.length };
}

/* ---------------- 公共：请求 DeepSeek（json_object）/ 捕获超时 / 接口错误 / JSON 异常 ---------------- */
async function callDeepSeek(systemPrompt, text) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
  try {
    const response = await fetch(BASE_URL + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + API_KEY },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: '英文外刊段落：\n\n' + text }
        ],
        response_format: { type: 'json_object' },
        stream: false,
        temperature: 1.0,
        max_tokens: 4000
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      let detail = '';
      try {
        const j = await response.json();
        detail = (j && j.error && (j.error.message || j.error.type)) || (j && j.message) || '';
      } catch (e) { /* 非 JSON 错误响应 */ }
      if (response.status === 401) detail = 'API Key 无效或已过期，请检查 api-proxy/.env';
      if (response.status === 429) detail = '额度不足或请求过于频繁，请稍后重试';
      throw new ProxyError(502, 'upstream_error', 'DeepSeek 接口返回 ' + response.status + (detail ? '：' + detail : '，请稍后重试。'));
    }

    let data;
    try { data = await response.json(); }
    catch (e) { throw new ProxyError(502, 'bad_upstream_json', 'DeepSeek 返回内容不是合法 JSON，请重试。'); }

    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content) throw new ProxyError(502, 'empty_completion', 'DeepSeek 未返回题目内容（choices 为空），请重试。');

    let parsed;
    try { parsed = JSON.parse(stripFence(content)); }
    catch (e) { throw new ProxyError(502, 'bad_format', 'AI 返回格式异常，无法解析为 JSON 题目，请重试或人工出题。'); }
    return { parsed: parsed, usage: (data && data.usage) || null };
  } catch (e) {
    if (e instanceof ProxyError) throw e;
    if (e && e.name === 'AbortError') {
      throw new ProxyError(504, 'timeout', 'DeepSeek 请求超时（' + Math.round(TIMEOUT_MS / 1000) + 's），请稍后重试或缩短原文。');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------- 公共：题目字段规范化与合法性校验 ---------------- */
function normalizeQuestions(parsed) {
  const qs = parsed && parsed.questions;
  if (!Array.isArray(qs) || qs.length !== 4) {
    throw new ProxyError(502, 'bad_format', 'AI 返回的题目数量不是 4 道（或缺少 questions 数组），请重试。');
  }
  const warnings = [];
  const normalized = qs.map(function (q, i) {
    const required = ['question', 'A', 'B', 'C', 'D', 'answer', 'source_sentence', 'analysis', 'trap_type'];
    required.forEach(function (k) {
      if (!q || q[k] === undefined || q[k] === null || String(q[k]).trim() === '') warnings.push('第 ' + (i + 1) + ' 题缺少 ' + k);
    });
    q = q || {};
    const answer = String(q.answer || '').trim().toUpperCase().charAt(0);
    if ('ABCD'.indexOf(answer) < 0) warnings.push('第 ' + (i + 1) + ' 题 answer 不是 A/B/C/D');
    let trap = String(q.trap_type || '').trim();
    if (TRAPS.indexOf(trap) < 0) {
      warnings.push('第 ' + (i + 1) + ' 题 trap_type「' + trap + '」不在标准陷阱列表，已归一为「无中生有」，请人工复核');
      trap = '无中生有';
    }
    return {
      question: String(q.question || '').trim(),
      A: String(q.A || '').trim(), B: String(q.B || '').trim(),
      C: String(q.C || '').trim(), D: String(q.D || '').trim(),
      answer: answer,
      source_sentence: String(q.source_sentence || '').trim(),
      analysis: String(q.analysis || '').trim(),
      trap_type: trap
    };
  });
  if (warnings.length) throw new ProxyError(502, 'bad_format', 'AI 返回题目字段不完整：' + warnings.slice(0, 4).join('；') + '。请重试或人工出题。');
  return normalized;
}
function commonMeta(input, usage) {
  return {
    inputWords: input.inputWords,
    truncated: input.truncated,
    warnings: input.truncated ? ['原文超过 ' + MAX_WORDS + ' 词，已自动截取前 ' + MAX_WORDS + ' 词用于出题。'] : [],
    usage: usage
  };
}

/* ---------------- 新接口：全文中文译文 + 4 道考研阅读题 ---------------- */
app.post('/api/generate-reading-content', async function (req, res) {
  let input;
  try { input = validateArticleText(req); }
  catch (e) { return sendError(res, e); }

  try {
    const out = await callDeepSeek(SYSTEM_PROMPT_CONTENT, input.text);
    const questions = normalizeQuestions(out.parsed);
    const translation = out.parsed && typeof out.parsed.translation === 'string'
      ? out.parsed.translation.trim() : '';
    if (!translation) {
      throw new ProxyError(502, 'bad_format', 'AI 返回的中文译文为空或格式异常（缺少 translation 字段），请重试。');
    }
    return res.json(Object.assign({ ok: true, translation: translation, questions: questions }, commonMeta(input, out.usage)));
  } catch (e) { return sendError(res, e); }
});

/* ---------------- 旧接口：仅 4 道题（保持原返回结构，向后兼容） ---------------- */
app.post('/api/generate-reading-questions', async function (req, res) {
  let input;
  try { input = validateArticleText(req); }
  catch (e) { return sendError(res, e); }

  try {
    const out = await callDeepSeek(SYSTEM_PROMPT_QUESTIONS, input.text);
    const questions = normalizeQuestions(out.parsed);
    return res.json(Object.assign({ ok: true, questions: questions }, commonMeta(input, out.usage)));
  } catch (e) { return sendError(res, e); }
});

/* express.json 解析失败（非法 JSON body）也给友好提示，不让页面拿到 HTML 错误页 */
app.use(function (err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err) return fail(res, 400, 'bad_request_body', '请求体不是合法 JSON 或超过大小限制。');
  next();
});

app.listen(PORT, '127.0.0.1', function () {
  console.log('== kaoyan-reader · DeepSeek 本地中转服务 ==');
  console.log('  监听：http://127.0.0.1:' + PORT + '（仅本机，不要公网部署）');
  console.log('  模型：' + MODEL + ' · 主接口：POST /api/generate-reading-content（译文 + 4 题）');
  console.log('  兼容：POST /api/generate-reading-questions（旧接口，仅 4 题）');
  console.log('  密钥：' + (API_KEY ? '已从 api-proxy/.env 读取（不会下发到前端）' : '未配置！请在 api-proxy/.env 填入 DEEPSEEK_API_KEY'));
  console.log('  长度：' + MIN_WORDS + '–' + MAX_WORDS + ' 词（超出上限自动截断）');
});
