/*
 * kaoyan-reader · AI 精读生成页（draft.html）
 * ----------------------------------------------------------------------------
 * 职责：选段 → POST 本地 DeepSeek 中转 /api/generate-reading-content →
 *       直接渲染「全文中文翻译 + 4 道考研阅读题」，题目沿用阅读器的
 *       .question-card / .option / trap-slot / analysis-panel / answer-detail
 *       结构，支持正常作答、交卷与自动判分。
 *
 * 【无人工出题表单】本页没有任何题目输入框、新增/删除按钮或空白占位框，
 *       译文与题目全部由 AI 一次性输出展示；结果写入本机 localStorage 草稿
 *       （kaoyan-reader:drafts），供三栏阅读器复用 app.js 原有判分逻辑。
 *
 * 【密钥安全】本文件与所有前端静态资源都不含 API Key。密钥只在
 *       api-proxy/.env（已 gitignore）里，由 api-proxy/server.js 在服务端读取。
 *       中转仅为可选依赖：未启动时按钮置灰并提示「请先启动本地 AI 代理服务」，
 *       其余看书、答题、预览功能完全不受影响。
 */
(function () {
  'use strict';

  var DRAFTS_KEY = 'kaoyan-reader:drafts';
  var THEME_KEY = 'kaoyan-reader:theme';
  var PROXY = 'http://127.0.0.1:3001';
  var API = PROXY + '/api/generate-reading-content';
  var HEALTH = PROXY + '/api/health';
  var BTN_TEXT = '【DeepSeek 生成译文 + 阅读习题】';
  var LETTERS = ['A', 'B', 'C', 'D'];
  var Q_TYPES = ['细节事实题', '推理判断题', '主旨/作者态度题', '词义猜测题'];
  var TRAPS = ['偷换概念', '无中生有', '扩大范围', '正反混淆', '答非所问'];
  var TYPE_THINKING = {
    '细节事实题': '用题干定位词锁定段落与句子，再逐词比对选项与定位句的同义替换，确认范围、时态、主体三者一致。',
    '推理判断题': '先确定题目对应的段落范围，再看作者评价与转折，推出言外之意但停在证据可支撑的边界内。',
    '主旨/作者态度题': '串读各段首末句，归纳反复强调的对象与褒贬色彩，再与标准态度词逐一比对。',
    '词义猜测题': '把生词放回原句，找并列 / 对照 / 因果信号与搭配对象，用上下文反推词义。'
  };
  var TYPE_TIPS = {
    '细节事实题': '细节题先找题干关键词，回原文定位后做同义替换比对；正确项常为原文 paraphrase。',
    '推理判断题': '推理题答案须能从原文推出但不能推过头；优先找转折词、评价性形容词与段尾结论句。',
    '主旨/作者态度题': '态度题抓评价性形容词与转折词，选项用考研标准态度词；委婉语气不等于 neutral。',
    '词义猜测题': '词义猜测靠上下文并列 / 转折 / 因果与搭配宾语，不靠词汇量。'
  };
  var state = { draft: null, proxyUp: false, loading: false, result: null, answers: {}, submitted: false };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function storeGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function getParam(n) { try { return new URLSearchParams(window.location.search).get(n); } catch (e) { return null; } }
  function countWords(s) { return String(s || '').trim().split(/\s+/).filter(function (w) { return /[A-Za-z0-9]/.test(w); }).length; }
  function setStatus(msg, kind) {
    var el = $('#ai-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'import-status' + (kind ? ' is-' + kind : '');
  }
  function showModal(title, body) {
    var m = $('#error-modal');
    if (!m) return;
    $('#modal-title').textContent = title || '提示';
    $('#modal-body').textContent = body || '';
    m.hidden = false;
  }
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'eye' ? 'eye' : 'standard');
    var b = $('#theme-toggle');
    if (b) { b.textContent = theme === 'eye' ? '标准模式' : '护眼模式'; b.setAttribute('aria-pressed', theme === 'eye' ? 'true' : 'false'); }
  }

  /* ---------------- 草稿读取（localStorage 优先，articles.js 兜底，兼容旧数据） ---------------- */
  function localDrafts() {
    try { var p = JSON.parse(storeGet(DRAFTS_KEY) || '[]'); return Array.isArray(p) ? p : []; }
    catch (e) { return []; }
  }
  function findDraft(id) {
    var local = localDrafts().filter(function (d) { return d && d.id === id; })[0];
    if (local) return local;
    var base = Array.isArray(window.ARTICLES) ? window.ARTICLES : [];
    var fromFile = base.filter(function (a) { return a && a.id === id; })[0];
    return fromFile ? JSON.parse(JSON.stringify(fromFile)) : null;
  }
  function persist() {
    if (!state.draft) return false;
    var all = localDrafts().filter(function (d) { return !d || d.id !== state.draft.id; });
    all.push(state.draft);
    if (!storeSet(DRAFTS_KEY, JSON.stringify(all))) return false;
    return true;
  }

  /* ---------------- 原文展示与选段 ---------------- */
  function draftText() {
    return ((state.draft && state.draft.paragraphs) || []).map(function (p) { return p.text; }).join('\n\n').trim();
  }
  function renderMeta() {
    var d = state.draft;
    $('#draft-topbar-title').textContent = (d.title || 'AI 精读生成').slice(0, 60);
    $('#draft-meta').innerHTML = '<strong>' + esc(d.title || '未命名草稿') + '</strong> · id: ' + esc(d.id) +
      ' · ' + esc(d.source || '') + ' · ' + esc(d.date || '') + ' · ' + (d.paragraphs || []).length + ' 段 · ' +
      (d.wordCount || countWords(draftText())) + ' 词' + (d.status === 'draft' ? ' · 草稿' : '');
    $('#article-text').innerHTML = (d.paragraphs || []).map(function (p, i) {
      return '<p data-p="' + i + '">' + esc(p.text) + '</p>';
    }).join('') || '<p class="empty-hint">该草稿没有正文段落。</p>';
    updateWordCount();
  }
  /* 框选原文中的一段即作为生成依据；未选或选得过短时用草稿全文 */
  function selectedSource() {
    var piece = '';
    try {
      var sel = window.getSelection();
      if (sel && !sel.isCollapsed) piece = String(sel.toString() || '').replace(/\s+/g, ' ').trim();
    } catch (e) { /* ignore */ }
    if (piece && countWords(piece) >= 40) return piece;
    return draftText();
  }
  function updateWordCount() {
    var el = $('#word-count');
    if (!el) return;
    var all = countWords(draftText());
    var piece = '';
    try {
      var sel = window.getSelection();
      if (sel && !sel.isCollapsed && $('#article-text').contains(sel.anchorNode)) piece = String(sel.toString() || '').trim();
    } catch (e) { /* ignore */ }
    var n = piece && countWords(piece) >= 40 ? countWords(piece) : all;
    el.textContent = (piece && countWords(piece) >= 40 ? '选段 ' : '原文 ') + n + ' 词' +
      (n < 300 ? '（不足 300 词）' : n > 600 ? '（将截取前 600 词）' : '（可生成）');
    el.className = 'word-count-pill' + (n >= 300 ? ' is-ok' : ' is-error');
  }

  /* ---------------- 代理探测（可选依赖） ---------------- */
  function setProxyState(up, msg) {
    state.proxyUp = up;
    var b = $('#ai-generate'), s = $('#proxy-status'), hint = $('#proxy-hint');
    if (b) {
      b.disabled = !up || state.loading;
      b.textContent = state.loading ? '生成中…请稍候' : BTN_TEXT;
      b.setAttribute('aria-busy', state.loading ? 'true' : 'false');
    }
    if (s) {
      s.textContent = state.loading ? '正在调用本地 AI 代理生成译文与习题…' :
        (up ? '本地 AI 代理已连接' : '请先启动本地 AI 代理服务');
      s.className = 'proxy-status' + (up && !state.loading ? ' is-ok' : ' is-error');
    }
    if (hint) hint.hidden = up;
    if (msg && s && !up) s.title = msg;
  }
  async function checkProxy() {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, 2500);
    try {
      var r = await fetch(HEALTH, { signal: ctrl.signal });
      var j = await r.json();
      setProxyState(!!(r.ok && j && j.ok));
    } catch (e) { setProxyState(false, e && e.message); }
    finally {
      clearTimeout(t);
      /* 从书架选段跳转过来时（&auto=1）自动发起一次生成 */
      if (state.proxyUp && getParam('auto') === '1' && state.draft) generate();
    }
  }

  /* ---------------- AI 题目 → 阅读器原有题目 schema ---------------- */
  function splitReasons(analysis, answer) {
    var out = {}, found = 0;
    String(analysis || '').split(/\n+/).forEach(function (line) {
      var m = line.match(/^\s*([ABCD])\s*[\.、\:：\)]\s*(.+)$/i);
      if (m) { out[m[1].toUpperCase()] = m[2].trim(); found++; }
    });
    if (!found) {
      var re = /(?:^|[\s；;])([ABCD])\s*[\.、\:：\)]\s*([^；;]+)/g, x;
      while ((x = re.exec(String(analysis || ''))) !== null) { if (!out[x[1]]) { out[x[1]] = x[2].trim(); found++; } }
    }
    LETTERS.forEach(function (L) {
      if (L === answer) return;
      if (!out[L]) out[L] = '【待人工复核】见本题解析：' + String(analysis || '').slice(0, 140);
    });
    return out;
  }
  function mapAIQuestions(list) {
    return list.map(function (q, i) {
      var type = Q_TYPES[i] || '细节事实题';
      var answer = String(q.answer || 'A').toUpperCase().charAt(0);
      var analysis = String(q.analysis || '');
      var evidence = String(q.source_sentence || '');
      var trap = TRAPS.indexOf(q.trap_type) >= 0 ? q.trap_type : '无中生有';
      var reasons = splitReasons(analysis, answer);
      return {
        type: type,
        stem: String(q.question || ''),
        options: LETTERS.map(function (L) { return L + '. ' + String(q[L] || ''); }),
        answer: answer,
        evidence: evidence,
        analysis: analysis,
        thinking: TYPE_THINKING[type] || '',
        difficulty: '待评估',
        tip: TYPE_TIPS[type] || '',
        trap: trap,
        /* 逐选项错因 + 陷阱类型 + 定位句，供三栏阅读器的考研应试解析渲染 */
        wrongOptions: LETTERS.filter(function (L) { return L !== answer; }).map(function (L) {
          return { option: L, reason: reasons[L], trap: trap, evidence: evidence };
        })
      };
    });
  }
  /* 整段中文译文按英文段落句数比例分配到 paragraph.translation，同时保留全段 aiTranslation。
     句子数少于段落数时再按逗号细分句块，保证尽量每段都有对照译文；仍不足时留空待人工补齐。 */
  function applyTranslation(translation) {
    var d = state.draft;
    d.aiTranslation = translation;
    var paras = d.paragraphs || [];
    if (!paras.length) return;
    if (paras.length === 1) { paras[0].translation = translation; return; }
    var sentences = String(translation).split(/(?<=[。！？；!?;])/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!sentences.length) sentences = [String(translation)];
    var units = sentences;
    if (sentences.length < paras.length) {
      units = [];
      sentences.forEach(function (s) {
        s.split(/(?<=[，,])/).forEach(function (c) { if (c.trim()) units.push(c.trim()); });
      });
      if (!units.length) units = sentences;
    }
    var weights = paras.map(function (p) { return (String(p.text).match(/[.!?]+(?=\s|$)/g) || []).length || 1; });
    var cursor = 0;
    paras.forEach(function (p, i) {
      var leftParas = paras.length - i;
      var leftUnits = units.length - cursor;
      var restWeight = weights.slice(i).reduce(function (a, b) { return a + b; }, 0) || 1;
      var desired = Math.max(1, Math.round(leftUnits * weights[i] / restWeight));
      /* 给后面每段至少留 1 个句块；句块不够时该段留空，不伪造译文 */
      var take = Math.max(0, Math.min(desired, leftUnits - (leftParas - 1)));
      p.translation = units.slice(cursor, cursor + take).join('');
      cursor += take;
    });
    if (cursor < units.length) paras[paras.length - 1].translation += units.slice(cursor).join('');
  }

  /* ---------------- 生成请求 ---------------- */
  async function generate() {
    if (!state.proxyUp) {
      showModal('本地 AI 代理未启动', '请先启动本地 AI 代理服务：node api-proxy/server.js（密钥放在 api-proxy/.env）。其余看书、答题功能不受影响。');
      return;
    }
    if (!state.draft) { showModal('草稿未找到', '请先从电子书预览页框选段落生成草稿，再打开本页。'); return; }
    var text = selectedSource();
    var n = countWords(text);
    if (n < 300) { showModal('原文太短', '当前原文仅 ' + n + ' 词，少于 300 词，中转服务会拒绝生成。请选取更长的段落（300–600 词）。'); return; }

    state.loading = true;
    setProxyState(true);
    setStatus('正在生成全文中文译文与 4 道考研阅读题（原文 ' + n + ' 词，超过 600 词将自动截取）…');
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 130000);
    try {
      var r = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ article_text: text }),
        signal: ctrl.signal
      });
      var data;
      try { data = await r.json(); }
      catch (e) { throw new Error('中转服务返回内容不是合法 JSON，请确认启动的是 api-proxy/server.js'); }
      if (!r.ok || !data || !data.ok) throw new Error((data && data.error) || ('中转服务返回 HTTP ' + r.status));
      if (typeof data.translation !== 'string' || !data.translation.trim()) throw new Error('返回结果缺少中文译文（translation），JSON 格式异常。');
      if (!data.questions || !Array.isArray(data.questions) || data.questions.length !== 4) throw new Error('返回题目数量不是 4 道，JSON 格式异常。');
      ['question', 'A', 'B', 'C', 'D', 'answer', 'source_sentence', 'analysis', 'trap_type'].forEach(function (k) {
        data.questions.forEach(function (q, i) {
          if (!q || !String(q[k] || '').trim()) throw new Error('第 ' + (i + 1) + ' 题缺少 ' + k + ' 字段。');
        });
      });

      state.result = data;
      state.draft.questions = mapAIQuestions(data.questions);
      applyTranslation(data.translation);
      var saved = persist();
      state.answers = {}; state.submitted = false;
      renderResult();
      var extra = (data.warnings || []).slice();
      setStatus('已生成全文中文译文 + 4 道考研阅读题。' + (extra.length ? extra.join('；') + '。' : '') +
        (saved ? '结果已写入本机草稿，可进入三栏阅读器继续精读。' : '本地存储不可用，仅在本页展示。'), 'ok');
      $('#ai-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      var msg = (e && e.name === 'AbortError') ? '请求超时（130s），请稍后重试或缩短原文。' :
        (e && e.message ? e.message : '未知错误');
      setStatus('生成失败：' + msg, 'error');
      showModal('生成失败', msg + '\n\n可能原因：本地 AI 代理未启动 / 接口报错 / 返回 JSON 解析异常。页面不会崩溃，可稍后重试。');
    } finally {
      clearTimeout(timer);
      state.loading = false;
      setProxyState(state.proxyUp);
    }
  }

  /* ---------------- 结果渲染：中文翻译 + 四道题（沿用阅读器题目结构） ---------------- */
  function optionReviewHtml(q) {
    var wrongs = {};
    (q.wrongOptions || []).forEach(function (w) { wrongs[w.option] = w; });
    var ev = q.evidence || '【定位句原文待人工补录】';
    return LETTERS.map(function (L) {
      var opt = (q.options || [])[LETTERS.indexOf(L)] || '';
      if (L === q.answer) {
        return '<div class="option-review is-right"><div class="or-head">✅ ' + L + ' 正确项 · 错误类型：无（正确项）</div>' +
          '<div class="or-evidence">定位句原文：' + esc(ev) + '</div>' +
          '<div class="or-reason">' + esc(q.analysis || '') + '</div></div>';
      }
      var w = wrongs[L];
      return '<div class="option-review"><div class="or-head">❌ ' + L + ' 项 · 错误类型：<span class="trap-tag">' +
        esc((w && w.trap) || q.trap || '待人工标注') + '</span></div>' +
        '<div class="or-evidence">定位句原文：' + esc((w && w.evidence) || ev) + '</div>' +
        '<div class="or-reason">' + esc((w && w.reason) || '【错因待人工补录】') + '</div>' +
        '<div class="or-option">' + esc(opt) + '</div></div>';
    }).join('');
  }
  function questionCardHtml(q, i, raw) {
    var options = (q.options || []).map(function (opt, j) {
      return '<button type="button" class="option" data-q="' + i + '" data-opt="' + LETTERS[j] + '">' + esc(opt) + '</button>';
    }).join('');
    var trap = esc(raw.trap_type || q.trap || '');
    return '<div class="question-card ai-question-card" data-q="' + i + '">' +
      '<div class="q-head"><span class="q-type">' + esc(q.type || Q_TYPES[i]) + '</span><span class="q-no">第 ' + (i + 1) + ' 题</span>' +
        '<span class="q-difficulty">AI 生成</span></div>' +
      '<p class="q-stem">' + esc(q.stem || '') + '</p>' +
      '<div class="options">' + options + '</div>' +
      '<div class="trap-slot"></div>' +
      /* AI 输出的答案 / 定位句 / 解析 / 陷阱类型直接展示 */
      '<div class="ai-answer-box">' +
        '<div class="ai-answer-line">正确答案：<strong>' + esc(q.answer) + '</strong> · 陷阱类型：<span class="trap-tag">' + trap + '</span></div>' +
        '<div class="ai-block"><span class="ai-k">定位句原文</span><p class="ai-evidence">' + esc(raw.source_sentence || q.evidence || '') + '</p></div>' +
        '<div class="ai-block"><span class="ai-k">解析</span><p class="ai-analysis">' + esc(raw.analysis || q.analysis || '') + '</p></div>' +
      '</div>' +
      '<div class="analysis-panel" hidden><span class="analysis-label">答案与详细解析</span>' + esc(q.analysis || '') + '</div>' +
      '<div class="answer-detail" hidden>' +
        '<div class="ad-label">答案与详细解析 · 考研应试导向</div>' +
        '<div class="ad-block"><span class="ad-k">定位句原文</span><p class="ad-evidence">' + esc(q.evidence || '') + '</p></div>' +
        '<div class="ad-block"><span class="ad-k">做题思路</span><p>' + esc(q.thinking || '') + '</p></div>' +
        '<div class="ad-meta"><span class="ad-difficulty">难度提示：' + esc(q.difficulty || '待评估') + '</span>' +
          '<span class="ad-type">' + esc(q.type || Q_TYPES[i]) + '</span></div>' +
        '<div class="ad-block"><span class="ad-k">题型应试技巧</span><p>' + esc(q.tip || '') + '</p></div>' +
        '<div class="ad-block"><span class="ad-k">逐选项解析</span><div class="option-reviews">' + optionReviewHtml(q) + '</div></div>' +
      '</div>' +
    '</div>';
  }
  function renderResult() {
    var data = state.result;
    if (!data) return;
    var qs = (state.draft && state.draft.questions) || [];
    $('#translation-body').innerHTML = String(data.translation).split(/\n{2,}/).map(function (p) {
      return '<p>' + esc(p.trim()).replace(/\n/g, '<br>') + '</p>';
    }).join('');
    $('#question-list').innerHTML = qs.map(function (q, i) {
      return questionCardHtml(q, i, data.questions[i] || {});
    }).join('');
    $('#question-count').textContent = qs.length + ' 题';
    $('#score').textContent = '';
    var sb = $('#submit-btn');
    sb.disabled = false; sb.textContent = '交卷并查看解析';
    $('#ai-result').hidden = false;
  }

  /* ---------------- 作答 / 交卷 / 自动判分（与 app.js 原有行为一致） ---------------- */
  function gradeQuestion(index) {
    var q = (state.draft.questions || [])[index];
    var card = $('.question-card[data-q="' + index + '"]');
    if (!q || !card || card.getAttribute('data-graded')) return;
    card.setAttribute('data-graded', '1');
    var picked = state.answers[index];
    $$('.option', card).forEach(function (btn) {
      btn.disabled = true;
      var letter = btn.getAttribute('data-opt');
      if (letter === q.answer) btn.classList.add('is-correct');
      if (letter === picked) {
        btn.classList.add('is-picked');
        if (letter !== q.answer) btn.classList.add('is-wrong');
      }
    });
    var slot = $('.trap-slot', card);
    if (picked !== q.answer) {
      var w = (q.wrongOptions || []).filter(function (x) { return x.option === picked; })[0];
      slot.innerHTML = w ? '<div class="trap-note"><strong>' + esc(w.option) + ' 项</strong> · <span class="trap-tag">' + esc(w.trap) +
        '</span><div class="trap-evidence">定位句原文：' + esc(w.evidence || q.evidence) + '</div><br>' + esc(w.reason || '') + '</div>' :
        '<div class="trap-note">所选选项错误，交卷后可查看完整解析与错因。</div>';
    } else {
      slot.innerHTML = '<div class="correct-note">✔ 回答正确，交卷后可查看定位句、做题思路与逐选项解析。</div>';
    }
    if (state.submitted) {
      var panel = $('.analysis-panel', card); if (panel) panel.hidden = false;
      var detail = $('.answer-detail', card); if (detail) detail.hidden = false;
    }
  }
  function submitAnswers() {
    if (state.submitted || !state.result) return;
    state.submitted = true;
    var score = 0;
    (state.draft.questions || []).forEach(function (q, i) {
      if (state.answers[i] === q.answer) score++;
      var card = $('.question-card[data-q="' + i + '"]');
      if (!card) return;
      $$('.option', card).forEach(function (btn) {
        btn.disabled = true;
        if (btn.getAttribute('data-opt') === q.answer) btn.classList.add('is-correct');
      });
      var slot = $('.trap-slot', card);
      if (slot) slot.innerHTML = (q.wrongOptions || []).map(function (w) {
        return '<div class="trap-note"><strong>' + esc(w.option) + ' 项</strong> · <span class="trap-tag">' + esc(w.trap || '待标注') +
          '</span><div class="trap-evidence">定位句原文：' + esc(w.evidence || q.evidence) + '</div><br>' + esc(w.reason || '') + '</div>';
      }).join('');
      var panel = $('.analysis-panel', card); if (panel) panel.hidden = false;
      var detail = $('.answer-detail', card); if (detail) detail.hidden = false;
    });
    $('#score').textContent = '得分 ' + score + ' / ' + (state.draft.questions || []).length;
    var btn = $('#submit-btn');
    btn.disabled = true; btn.textContent = '已交卷';
  }
  function resetQuestions() {
    if (!state.result) return;
    state.answers = {}; state.submitted = false;
    renderResult();
  }
  function openReader() {
    if (!state.draft) return;
    if (!persist()) {
      showModal('保存失败', '浏览器本地存储不可用，无法进入三栏阅读器；本页译文与题目仍可正常查看、作答。');
      return;
    }
    window.location.href = 'article.html?id=' + encodeURIComponent(state.draft.id);
  }

  function initEvents() {
    var tg = $('#theme-toggle');
    if (tg) tg.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'eye' ? 'standard' : 'eye';
      applyTheme(next); storeSet(THEME_KEY, next);
    });
    $('#ai-generate').addEventListener('click', generate);
    $('#submit-btn').addEventListener('click', submitAnswers);
    $('#reset-btn').addEventListener('click', resetQuestions);
    $('#open-reader').addEventListener('click', openReader);
    $('#open-reader-top').addEventListener('click', openReader);
    $('#modal-close').addEventListener('click', function () { $('#error-modal').hidden = true; });
    $('#error-modal').addEventListener('click', function (e) { if (e.target === this) this.hidden = true; });
    document.addEventListener('mouseup', function (e) {
      if (e.target && $('#article-text').contains(e.target)) updateWordCount();
    });
    document.addEventListener('keyup', function (e) { if (e.shiftKey) updateWordCount(); });
    /* 与阅读器相同的 .option 事件委托：点选即自动判分 */
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var option = t.closest('.option');
      if (!option || option.disabled || !state.result) return;
      var i = Number(option.getAttribute('data-q'));
      if (state.answers[i]) return;
      state.answers[i] = option.getAttribute('data-opt');
      gradeQuestion(i);
    });
  }
  function init() {
    applyTheme(storeGet(THEME_KEY) || 'standard');
    initEvents();
    var id = getParam('id');
    var d = id ? findDraft(id) : null;
    if (!d) {
      $('#draft-meta').textContent = '未找到草稿';
      setStatus('找不到该草稿（?id= 无效或草稿已被清理）。请先从书架预览页框选段落生成草稿。', 'error');
      showModal('草稿未找到', '请先在 book.html 框选段落生成草稿，或在首页导入文章，再打开本页。');
      setProxyState(false);
      return;
    }
    state.draft = d;
    if (!Array.isArray(d.paragraphs)) d.paragraphs = [];
    if (!Array.isArray(d.questions)) d.questions = [];
    renderMeta();
    setStatus('草稿已载入。点击上方按钮，由本地 AI 代理一次性生成全文中文译文与 4 道考研阅读题。');
    setProxyState(false);
    checkProxy();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
