'use strict';

/* ============================================================
   EOFATA 对话编辑器（简化版）
   - 五位联系人 + ATA 大厅独立对话页
   - 一个节点 = 一轮对话
   - 节点内直接编辑：NPC 台词变体、玩家选项、随机反应
   - 选项的「下一步」：返回当前选项 / 结束 / 跳到其他节点
   ============================================================ */

const DialogueEditor = (function () {
  const KEY = 'eofata3d.dialoguedesign.v1';
  const SCHEMA = 'eofata3d.dialoguedesign';
  const VERSION = 2;
  const REVISION = '20261203-dialog2';
  const SNAP = 20;
  const NODE_W = 320;
  const NODE_H = 132;

  const TOOLS = [
    { id: 'select', kind: 'mode', icon: '↖', name: '选择', key: 'V', hint: '拖动节点移动，拖动空白平移画布。' },
    { id: 'pan', kind: 'mode', icon: '✋', name: '平移', key: '空格', hint: '拖动画布；也可按住空格拖动。' },
    { kind: 'sep' },
    { id: 'newNode', kind: 'mode', icon: '＋', name: '新增节点', key: 'N', hint: '点击画布新增一轮对话；节点内编辑台词和选项。' },
    { id: 'delete', kind: 'action', icon: '✕', name: '删除', key: 'Del', hint: '删除当前对话节点。' },
    { id: 'undo', kind: 'action', icon: '↶', name: '撤销', key: 'CtrlZ', hint: '撤销上一次编辑。' },
    { id: 'redo', kind: 'action', icon: '↷', name: '重做', key: 'CtrlY', hint: '重做上一次撤销。' },
    { kind: 'sep' },
    { id: 'arrange', kind: 'action', icon: '⌗', name: '整理', key: 'A', hint: '按对话跳转关系自动整理节点。' },
    { id: 'fit', kind: 'action', icon: '⌞', name: '适应', key: 'F', hint: '把当前人物图缩放到窗口。' },
    { kind: 'sep' },
    { id: 'snap', kind: 'toggle', icon: '⊞', name: '吸附', key: 'S', hint: '松开节点时吸附到 20 像素网格。' },
    { id: 'grid', kind: 'toggle', icon: '▦', name: '网格', key: 'G', hint: '显示 / 隐藏网格。' }
  ];

  const el = {};
  let design = null;
  let charId = '';
  let selection = { id: null };
  let tool = 'select';
  let sideTab = 'inspect';
  let view = { x: 0, y: 0, s: 0.9 };
  const viewByChar = {};
  let drag = null;
  let pan = null;
  let spaceDown = false;
  let snapOn = true;
  let showGrid = true;
  let undoStack = [];
  let redoStack = [];
  let dirty = false;
  let lastSaved = '';
  let saveTimer = 0;
  let toastTimer = 0;
  let preview = null;

  /* ---------------- 工具 ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid(prefix) {
    return (prefix || 'n') + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e5).toString(36);
  }
  function $(id) { return document.getElementById(id); }
  function prefix(id) { return 'deF_' + id; }
  function nowTime() {
    const d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (n) {
      return (n < 10 ? '0' : '') + n;
    }).join(':');
  }
  function toast(text, type) {
    if (!el.toast) return;
    el.toast.textContent = text;
    el.toast.className = 'ed-toast show' + (type ? ' ' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 2300);
  }
  function field(label, body) {
    return '<div class="tt-field-row"><label>' + esc(label) + '</label><div>' + body + '</div></div>';
  }
  function safeId(raw, fallback, used) {
    let base = String(raw || '').trim().replace(/[^A-Za-z0-9_-]/g, '_');
    if (!base) base = fallback;
    if (!used[base]) { used[base] = true; return base; }
    let k = 2;
    while (used[base + '_' + k]) k++;
    used[base + '_' + k] = true;
    return base + '_' + k;
  }

  /* ---------------- 默认 / 规范化 ---------------- */
  function builtinDesign() {
    if (typeof DIALOGUE_DESIGN_BUILTIN !== 'undefined') return clone(DIALOGUE_DESIGN_BUILTIN);
    return { schema: SCHEMA, version: VERSION, revision: REVISION, name: 'EOFATA 对话设计稿', characters: [] };
  }

  function sanitizeNode(raw, ch, index, usedNodes, usedOptions) {
    if (!raw || typeof raw !== 'object') raw = {};
    const id = safeId(raw.id, (ch.id || 'char') + '_node' + (index + 1), usedNodes);
    const node = {
      id: id,
      title: String(raw.title || ('对话 ' + (index + 1))).slice(0, 48),
      lines: Array.isArray(raw.lines) ? raw.lines.map(function (s) { return String(s).slice(0, 1200); }) : [],
      options: [],
      x: isFinite(Number(raw.x)) ? Number(raw.x) : NaN,
      y: isFinite(Number(raw.y)) ? Number(raw.y) : NaN
    };
    const opts = Array.isArray(raw.options) ? raw.options : [];
    opts.forEach(function (rawOpt, oi) {
      if (!rawOpt || typeof rawOpt !== 'object') rawOpt = {};
      const oid = safeId(rawOpt.id, (ch.id || 'char') + '_o' + (index + 1) + '_' + (oi + 1), usedOptions);
      node.options.push({
        id: oid,
        text: String(rawOpt.text || ('选项 ' + (oi + 1))).slice(0, 240),
        reactions: Array.isArray(rawOpt.reactions)
          ? rawOpt.reactions.map(function (s) { return String(s).slice(0, 1200); })
          : [],
        next: String(rawOpt.next || 'back')
      });
    });
    return node;
  }

  function normalizeDesign(raw) {
    if (raw && raw.design && !raw.characters) raw = raw.design;
    if (!raw || !Array.isArray(raw.characters)) throw new Error('设计稿缺少 characters 数组');
    const base = builtinDesign();
    const out = {
      schema: SCHEMA,
      version: VERSION,
      revision: REVISION,
      name: String(raw.name || base.name || 'EOFATA 对话设计稿').slice(0, 48),
      runtime: { attachTo: 'comms+dialogue' },
      generatedFrom: raw.generatedFrom || 'dialogue_editor',
      generatedAt: raw.generatedAt || new Date().toISOString(),
      characters: []
    };
    base.characters.forEach(function (meta) {
      const src = raw.characters.filter(function (c) { return c && c.id === meta.id; })[0];
      const srcNodes = src && Array.isArray(src.nodes) ? src.nodes : meta.nodes;
      const ch = {
        id: meta.id, name: meta.name, role: meta.role, mark: meta.mark, color: meta.color, nodes: []
      };
      const usedNodes = {};
      const usedOptions = {};
      (srcNodes || []).forEach(function (n, i) {
        ch.nodes.push(sanitizeNode(n, ch, i, usedNodes, usedOptions));
      });
      if (!ch.nodes.length) {
        (meta.nodes || []).forEach(function (n, i) {
          ch.nodes.push(clone(n));
        });
      }
      if (ch.nodes.some(function (n) { return !isFinite(n.x) || !isFinite(n.y); })) {
        autoLayout(ch);
      }
      out.characters.push(ch);
    });
    if (!out.characters.length) throw new Error('设计稿没有有效人物');
    return out;
  }

  function autoLayout(ch) {
    if (!ch || !ch.nodes.length) return;
    const byId = {};
    const edges = {};
    ch.nodes.forEach(function (n) { byId[n.id] = n; edges[n.id] = []; });
    ch.nodes.forEach(function (n) {
      (n.options || []).forEach(function (opt) {
        if (!opt.next || opt.next === 'back' || opt.next === 'end') return;
        if (byId[opt.next] && edges[n.id].indexOf(opt.next) < 0) edges[n.id].push(opt.next);
      });
    });
    const level = {};
    const start = ch.nodes[0];
    if (start) level[start.id] = 0;
    const queue = start ? [start.id] : [];
    while (queue.length) {
      const id = queue.shift();
      (edges[id] || []).forEach(function (nid) {
        if (level[nid] === undefined) {
          level[nid] = (level[id] || 0) + 1;
          queue.push(nid);
        }
      });
    }
    ch.nodes.forEach(function (n) {
      if (level[n.id] === undefined) level[n.id] = 0;
    });
    const groups = {};
    ch.nodes.forEach(function (n) {
      const lv = level[n.id] || 0;
      (groups[lv] || (groups[lv] = [])).push(n);
    });
    Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (lv) {
      const list = groups[lv];
      const gap = 90;
      const total = list.length * NODE_W + Math.max(0, list.length - 1) * gap;
      let x = -total * 0.5;
      list.forEach(function (n) {
        n.x = Math.round(x + NODE_W * 0.5);
        n.y = 20 + lv * 280;
        x += NODE_W + gap;
      });
    });
  }

  /* ---------------- 查询 ---------------- */
  function activeChar() {
    if (!design) return null;
    return design.characters.filter(function (c) { return c.id === charId; })[0] || design.characters[0] || null;
  }
  function charById(id) {
    if (!design) return null;
    return design.characters.filter(function (c) { return c.id === id; })[0] || null;
  }
  function nodeById(ch, id) {
    if (!ch) return null;
    return ch.nodes.filter(function (n) { return n.id === id; })[0] || null;
  }
  function activeNode() {
    const ch = activeChar();
    return ch && selection.id ? nodeById(ch, selection.id) : null;
  }
  function nextTargets(ch, node) {
    const out = [];
    (node.options || []).forEach(function (opt) {
      if (!opt.next || opt.next === 'back' || opt.next === 'end') return;
      const target = nodeById(ch, opt.next);
      if (target && out.indexOf(target) < 0 && target.id !== node.id) out.push(target);
    });
    return out;
  }
  function reachable(ch) {
    const map = {};
    const start = ch.nodes[0];
    if (!start) return map;
    map[start.id] = true;
    const queue = [start];
    while (queue.length) {
      const n = queue.shift();
      (n.options || []).forEach(function (opt) {
        if (!opt.next || opt.next === 'back' || opt.next === 'end') return;
        const t = nodeById(ch, opt.next);
        if (t && !map[t.id]) { map[t.id] = true; queue.push(t); }
      });
    }
    return map;
  }

  /* ---------------- 尺寸 / 视图 ---------------- */
  function nodeW() { return NODE_W; }
  function nodeH(n) {
    if (!el.nodes) return NODE_H;
    const dom = el.nodes.querySelector('[data-node-id="' + n.id + '"]');
    return dom ? dom.offsetHeight : NODE_H;
  }
  function charBounds(ch) {
    if (!ch || !ch.nodes.length) return { minX: -400, maxX: 400, minY: 0, maxY: 400, w: 800, h: 400 };
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    ch.nodes.forEach(function (n) {
      minX = Math.min(minX, n.x - NODE_W * 0.5);
      maxX = Math.max(maxX, n.x + NODE_W * 0.5);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y + NODE_H);
    });
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY, w: maxX - minX, h: maxY - minY };
  }
  function applyView() {
    const ch = activeChar();
    if (!el.world || !ch) return;
    el.world.style.transform = 'translate(' + view.x.toFixed(1) + 'px,' + view.y.toFixed(1) + 'px) scale(' + view.s.toFixed(3) + ')';
    if (el.zoomLabel) el.zoomLabel.textContent = Math.round(view.s * 100) + '%';
    if (el.grid) {
      const big = 80 * view.s, small = 20 * view.s;
      el.grid.style.backgroundSize = big + 'px ' + big + 'px,' + big + 'px ' + big + 'px,' + small + 'px ' + small + 'px,' + small + 'px ' + small + 'px';
      el.grid.style.backgroundPosition = view.x + 'px ' + view.y + 'px';
      el.grid.style.display = showGrid ? 'block' : 'none';
    }
    viewByChar[ch.id] = { x: view.x, y: view.y, s: view.s };
  }
  function fitView() {
    const ch = activeChar();
    if (!ch || !el.stage) return;
    const b = charBounds(ch);
    const w = el.stage.clientWidth, h = el.stage.clientHeight;
    if (!w || !h) return;
    const sx = (w - 110) / Math.max(180, b.w);
    const sy = (h - 110) / Math.max(160, b.h);
    const s = clamp(Math.min(sx, sy, 1.25), 0.2, 1.25);
    view.s = s;
    view.x = (w - b.w * s) * 0.5 - b.minX * s;
    view.y = (h - b.h * s) * 0.5 - b.minY * s;
    applyView();
  }
  function screenToWorld(clientX, clientY) {
    if (!el.canvas) return { x: 0, y: 0 };
    const r = el.canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left - view.x) / view.s,
      y: (clientY - r.top - view.y) / view.s
    };
  }

  /* ---------------- 历史 / 保存 ---------------- */
  function remember() {
    undoStack.push(clone(design));
    if (undoStack.length > 60) undoStack.shift();
    redoStack.length = 0;
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(clone(design));
    if (redoStack.length > 60) redoStack.shift();
    design = undoStack.pop();
    ensureSelection();
    markDirty();
    renderAll();
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(clone(design));
    if (undoStack.length > 60) undoStack.shift();
    design = redoStack.pop();
    ensureSelection();
    markDirty();
    renderAll();
  }
  function markDirty() {
    dirty = true;
    updateStatus();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 650);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(KEY, JSON.stringify(design));
      dirty = false;
      lastSaved = nowTime();
      updateStatus();
      return true;
    } catch (e) {
      toast('保存失败：浏览器存储不可用', 'warn');
      return false;
    }
  }
  function ensureSelection() {
    if (!design) return;
    if (!charById(charId)) charId = design.characters[0] ? design.characters[0].id : '';
    const ch = activeChar();
    if (selection.id && !nodeById(ch, selection.id)) selection.id = null;
  }

  /* ---------------- 渲染：人物 / 工具 ---------------- */
  function renderChars() {
    if (!el.chars) return;
    el.chars.innerHTML = '';
    design.characters.forEach(function (ch) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tt-tree-tab' + (ch.id === charId ? ' on' : '');
      b.style.setProperty('--tc', ch.color);
      b.innerHTML = esc(ch.name) + '<span class="tt-tab-count">' + ch.nodes.length + '</span>';
      b.addEventListener('click', function () { switchChar(ch.id); });
      el.chars.appendChild(b);
    });
  }

  function toolDisabled(t) {
    if (t.id === 'delete') return !activeNode();
    return false;
  }

  function renderTools() {
    if (!el.tools) return;
    el.tools.innerHTML = '';
    TOOLS.forEach(function (t) {
      if (t.kind === 'sep') {
        const s = document.createElement('div');
        s.className = 'ed-tool-sep';
        el.tools.appendChild(s);
        return;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-tool' +
        ((t.kind === 'mode' && tool === t.id) ||
          (t.kind === 'toggle' &&
            ((t.id === 'snap' && snapOn) || (t.id === 'grid' && showGrid))) ? ' on' : '') +
        (toolDisabled(t) ? ' dis' : '');
      b.dataset.tool = t.id;
      b.title = t.name + (t.key ? ' (' + t.key + ')' : '');
      b.innerHTML = '<span class="ti">' + t.icon + '</span>' +
        '<span class="tn">' + t.name + '</span>' +
        '<span class="tk">' + t.key + '</span>';
      b.addEventListener('click', function () { runTool(t.id); });
      el.tools.appendChild(b);
    });
    const note = document.createElement('div');
    note.className = 'ed-tool-note';
    note.textContent = tool === 'newNode' ? '点击画布\n新增对话节点' : '空格拖拽\n平移画布';
    el.tools.appendChild(note);
  }

  function runTool(id) {
    const t = TOOLS.filter(function (x) { return x.id === id; })[0];
    if (!t || toolDisabled(t)) return;
    if (t.kind === 'mode') {
      tool = id;
      renderTools();
      updateHint();
      return;
    }
    if (t.kind === 'toggle') {
      if (id === 'snap') snapOn = !snapOn;
      else if (id === 'grid') showGrid = !showGrid;
      applyView();
      renderTools();
      updateHint();
      return;
    }
    if (id === 'delete') deleteSelectedNode();
    else if (id === 'undo') undo();
    else if (id === 'redo') redo();
    else if (id === 'arrange') arrangeChar();
    else if (id === 'fit') fitView();
    renderTools();
  }

  function updateHint() {
    if (!el.hint) return;
    const t = TOOLS.filter(function (x) { return x.id === tool; })[0];
    el.hint.textContent = t ? t.hint : '';
  }

  /* ---------------- 渲染：节点 / 连线 ---------------- */
  function nodeHtml(ch, node, index) {
    const firstLine = (node.lines || []).filter(Boolean)[0] || '（无台词，直接显示选项）';
    const options = node.options || [];
    const targets = nextTargets(ch, node);
    const start = index === 0;
    return '<div class="tt-node dlg-node' + (start ? ' start' : '') + (node.id === selection.id ? ' sel' : '') + '"' +
      ' data-node-id="' + esc(node.id) + '"' +
      ' style="left:' + node.x + 'px;top:' + node.y + 'px;--nc:' + esc(ch.color) + '"' +
      ' title="' + esc(node.title + ' · ' + node.id) + '">' +
      '<span class="dlg-badge">' + (start ? '开场' : '对话') + '</span>' +
      '<span class="dlg-title">' + esc(node.title || '对话节点') + '</span>' +
      '<span class="dlg-line">' + esc(firstLine) + '</span>' +
      '<span class="dlg-foot">' +
        '<span>台词 ' + (node.lines || []).length + '</span>' +
        '<span>选项 ' + options.length + '</span>' +
        (targets.length ? '<span>跳转 ' + targets.length + '</span>' : '') +
      '</span>' +
      '<span class="tt-anchor-dot"></span>' +
    '</div>';
  }

  function linkDefs() {
    return '<defs><marker id="deArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
      '<path d="M0,0 L10,5 L0,10 z" fill="rgba(240,236,226,.45)"></path></marker></defs>';
  }

  function linkMarkup(ch) {
    if (!ch) return linkDefs();
    let html = linkDefs();
    ch.nodes.forEach(function (node) {
      nextTargets(ch, node).forEach(function (target) {
        const x1 = node.x, y1 = node.y + nodeH(node);
        const x2 = target.x, y2 = target.y;
        const dy = Math.max(45, Math.abs(y2 - y1) * 0.45);
        const d = 'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + (y1 + dy) + ', ' + x2 + ' ' + (y2 - dy) + ', ' + x2 + ' ' + y2;
        html += '<path class="de-link" d="' + d + '"></path>';
      });
    });
    return html;
  }

  function renderCanvas() {
    const ch = activeChar();
    if (!ch || !el.nodes || !el.world) return;
    const b = charBounds(ch);
    const worldW = Math.max(1500, b.maxX + 480);
    const worldH = Math.max(1000, b.maxY + 480);
    el.world.style.width = worldW + 'px';
    el.world.style.height = worldH + 'px';
    if (el.links) {
      el.links.setAttribute('width', worldW);
      el.links.setAttribute('height', worldH);
      el.links.setAttribute('viewBox', '0 0 ' + worldW + ' ' + worldH);
    }
    el.nodes.innerHTML = ch.nodes.map(function (n, i) { return nodeHtml(ch, n, i); }).join('');
    if (el.links) el.links.innerHTML = linkMarkup(ch);
    if (el.empty) el.empty.classList.toggle('hidden', ch.nodes.length > 0);
    if (!viewByChar[ch.id]) {
      view = { x: 0, y: 0, s: 0.9 };
      applyView();
      fitView();
    } else {
      view = { x: viewByChar[ch.id].x, y: viewByChar[ch.id].y, s: viewByChar[ch.id].s };
      applyView();
    }
  }

  function renderLinksOnly() {
    const ch = activeChar();
    if (!ch || !el.links) return;
    el.links.innerHTML = linkMarkup(ch);
  }

  /* ---------------- 校验 ---------------- */
  function validateChar(ch) {
    const issues = [];
    if (!ch) return issues;
    if (!ch.nodes.length) issues.push({ level: 'error', text: '人物没有对话节点' });
    const start = ch.nodes[0];
    if (start && !(start.lines || []).filter(Boolean).length) {
      issues.push({ level: 'warn', text: '起始节点没有 NPC 台词' });
    }
    const reach = reachable(ch);
    ch.nodes.forEach(function (n) {
      if (!(n.options || []).length) issues.push({ level: 'warn', text: '节点没有玩家选项：' + n.id });
      (n.options || []).forEach(function (opt) {
        if (!String(opt.text || '').trim()) issues.push({ level: 'warn', text: '选项文本为空：' + n.id + '/' + opt.id });
        if (!opt.next || opt.next === 'back' || opt.next === 'end') return;
        if (!nodeById(ch, opt.next)) issues.push({ level: 'error', text: '下一步节点不存在：' + opt.next });
      });
      if (!reach[n.id]) issues.push({ level: 'warn', text: '节点从开场不可达：' + n.id });
    });
    return issues;
  }

  function issueHtml(ch) {
    const issues = validateChar(ch);
    if (!issues.length) return '<div class="ed-ok">检查通过</div>';
    return issues.slice(0, 12).map(function (it) {
      return '<div class="ed-issue ' + it.level + '"><i>' + (it.level === 'error' ? 'ERR' : 'WARN') + '</i><span>' + esc(it.text) + '</span></div>';
    }).join('');
  }

  /* ---------------- 渲染：属性 ---------------- */
  function renderInspector() {
    if (!el.inspector) return;
    const ch = activeChar();
    const node = activeNode();
    if (!ch) {
      el.inspector.innerHTML = '<div class="ed-empty">没有可编辑的人物。</div>';
      el.selKind.textContent = '人物';
      return;
    }
    el.selKind.textContent = node ? '对话节点' : '人物';
    if (!node) {
      let html = '<div class="tt-section-title">人物</div>';
      html += '<div class="tt-code">' + esc(ch.name) + ' · ' + esc(ch.role) + '\nID: ' + esc(ch.id) + '</div>';
      html += '<div class="ed-meta"><span>对话节点</span><b>' + ch.nodes.length + '</b></div>';
      html += '<div class="ed-meta"><span>起始节点</span><b>' + esc((ch.nodes[0] && ch.nodes[0].title) || '—') + '</b></div>';
      html += '<div class="tt-section-title">编辑方式</div>';
      html += '<div class="tt-code">一个节点 = 一轮对话\n节点内填写 NPC 台词变体和玩家选项\n选项可返回当前节点、结束或跳到其他节点</div>';
      html += '<div class="tt-section-title">检查</div>' + issueHtml(ch);
      html += '<div class="tt-section-title">操作</div>';
      html += '<div class="ed-btn-row">' +
        '<button type="button" class="ed-btn small" id="' + prefix('charAdd') + '">＋ 新增节点</button>' +
        '<button type="button" class="ed-btn small" id="' + prefix('charArrange') + '">自动整理</button>' +
        '<button type="button" class="ed-btn small" id="' + prefix('charFit') + '">适应视图</button>' +
      '</div>';
      el.inspector.innerHTML = html;
      const add = $(prefix('charAdd'));
      if (add) add.addEventListener('click', function () { addNodeAtWorld({ x: 0, y: 260 }); });
      const arrange = $(prefix('charArrange'));
      if (arrange) arrange.addEventListener('click', arrangeChar);
      const fit = $(prefix('charFit'));
      if (fit) fit.addEventListener('click', fitView);
      return;
    }

    const start = ch.nodes[0] && ch.nodes[0].id === node.id;
    let html = '<div class="tt-section-title">对话节点</div>';
    html += '<div class="tt-code">' + esc(node.id) + (start ? ' · 起始节点' : '') + '</div>';
    html += field('标题', '<input id="' + prefix('nodeTitle') + '" type="text" maxlength="48" value="' + esc(node.title) + '">');
    html += '<div class="tt-section-title">NPC 台词 <em>随机一句</em></div>';
    html += '<div class="de-list">';
    (node.lines || []).forEach(function (line, i) {
      html += '<div class="de-row">' +
        '<textarea data-line-index="' + i + '" maxlength="1200" placeholder="NPC 台词">' + esc(line) + '</textarea>' +
        '<button type="button" class="de-del" data-line-del="' + i + '" title="删除台词">×</button>' +
      '</div>';
    });
    html += '<button type="button" class="de-add" data-add-line>＋ 添加台词变体</button></div>';

    html += '<div class="tt-section-title">玩家选项</div>';
    (node.options || []).forEach(function (opt, oi) {
      html += '<div class="de-opt">';
      html += '<div class="de-opt-head"><b>选项 ' + (oi + 1) + '</b>' +
        '<button type="button" class="de-del" data-opt-del="' + oi + '" title="删除选项">×</button></div>';
      html += '<input data-opt-index="' + oi + '" data-opt-field="text" type="text" maxlength="240" value="' + esc(opt.text) + '" placeholder="玩家发送的文本">';
      html += '<select data-opt-index="' + oi + '" data-opt-field="next">' + nextSelectHtml(ch, node, opt) + '</select>';
      html += '<div class="de-sub">NPC 反应 <em>随机一条</em></div>';
      html += '<div class="de-reactions">';
      (opt.reactions || []).forEach(function (r, ri) {
        html += '<div class="de-row">' +
          '<textarea data-opt-index="' + oi + '" data-react-index="' + ri + '" maxlength="1200" placeholder="NPC 反应">' + esc(r) + '</textarea>' +
          '<button type="button" class="de-del" data-react-del="' + oi + ':' + ri + '" title="删除反应">×</button>' +
        '</div>';
      });
      html += '<button type="button" class="de-add small" data-add-react="' + oi + '">＋ 添加反应</button></div>';
      html += '</div>';
    });
    html += '<button type="button" class="de-add" data-add-option>＋ 添加选项</button>';

    html += '<div class="tt-section-title">操作</div>';
    html += '<div class="ed-btn-row"><button type="button" class="ed-btn small danger" id="' + prefix('delNode') + '">删除节点</button></div>';
    el.inspector.innerHTML = html;

    bindNodeInspector(ch, node);
  }

  function nextSelectHtml(ch, node, opt) {
    let html = '<option value="back"' + (opt.next === 'back' ? ' selected' : '') + '>返回当前选项</option>';
    html += '<option value="end"' + (opt.next === 'end' ? ' selected' : '') + '>结束对话</option>';
    let found = false;
    ch.nodes.forEach(function (n) {
      if (n.id === node.id) return;
      if (n.id === opt.next) found = true;
      html += '<option value="' + esc(n.id) + '"' + (opt.next === n.id ? ' selected' : '') + '>' +
        esc('跳转到：' + (n.title || n.id)) + '</option>';
    });
    if (opt.next && opt.next !== 'back' && opt.next !== 'end' && !found) {
      html += '<option value="' + esc(opt.next) + '" selected>' + esc('无效节点：' + opt.next) + '</option>';
    }
    return html;
  }

  function bindNodeInspector(ch, node) {
    bindText(prefix('nodeTitle'), function (v) { node.title = String(v).slice(0, 48); renderCanvas(); });

    const lines = el.inspector.querySelectorAll('[data-line-index]');
    for (let i = 0; i < lines.length; i++) {
      (function (ta) {
        const idx = parseInt(ta.getAttribute('data-line-index'), 10);
        bindEditor(ta, function (v) { node.lines[idx] = String(v).slice(0, 1200); renderCanvas(); });
      })(lines[i]);
    }
    const lineDels = el.inspector.querySelectorAll('[data-line-del]');
    for (let i = 0; i < lineDels.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          remember();
          node.lines.splice(parseInt(btn.getAttribute('data-line-del'), 10), 1);
          resetPreview();
          markDirty();
          renderAll();
        });
      })(lineDels[i]);
    }
    const addLine = el.inspector.querySelector('[data-add-line]');
    if (addLine) addLine.addEventListener('click', function () {
      remember();
      node.lines.push('');
      resetPreview();
      markDirty();
      renderAll();
      focusLast('[data-line-index]');
    });

    const fields = el.inspector.querySelectorAll('[data-opt-field]');
    for (let i = 0; i < fields.length; i++) {
      (function (input) {
        const oi = parseInt(input.getAttribute('data-opt-index'), 10);
        const fieldName = input.getAttribute('data-opt-field');
        if (fieldName === 'text') {
          bindEditor(input, function (v) {
            node.options[oi].text = String(v).slice(0, 240);
            renderCanvas();
          });
        } else {
          input.addEventListener('change', function () {
            remember();
            node.options[oi].next = input.value;
            resetPreview();
            markDirty();
            renderLinksOnly();
            renderCanvas();
            updateStatus();
          });
        }
      })(fields[i]);
    }

    const reactTexts = el.inspector.querySelectorAll('[data-react-index]');
    for (let i = 0; i < reactTexts.length; i++) {
      (function (ta) {
        const oi = parseInt(ta.getAttribute('data-opt-index'), 10);
        const ri = parseInt(ta.getAttribute('data-react-index'), 10);
        bindEditor(ta, function (v) { node.options[oi].reactions[ri] = String(v).slice(0, 1200); });
      })(reactTexts[i]);
    }
    const reactDels = el.inspector.querySelectorAll('[data-react-del]');
    for (let i = 0; i < reactDels.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          const parts = btn.getAttribute('data-react-del').split(':');
          remember();
          node.options[parseInt(parts[0], 10)].reactions.splice(parseInt(parts[1], 10), 1);
          resetPreview();
          markDirty();
          renderAll();
        });
      })(reactDels[i]);
    }
    const addReacts = el.inspector.querySelectorAll('[data-add-react]');
    for (let i = 0; i < addReacts.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          const oi = parseInt(btn.getAttribute('data-add-react'), 10);
          remember();
          node.options[oi].reactions.push('');
          resetPreview();
          markDirty();
          renderAll();
          focusLast('[data-opt-index="' + oi + '"][data-react-index]');
        });
      })(addReacts[i]);
    }
    const optDels = el.inspector.querySelectorAll('[data-opt-del]');
    for (let i = 0; i < optDels.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          remember();
          node.options.splice(parseInt(btn.getAttribute('data-opt-del'), 10), 1);
          resetPreview();
          markDirty();
          renderAll();
        });
      })(optDels[i]);
    }
    const addOpt = el.inspector.querySelector('[data-add-option]');
    if (addOpt) addOpt.addEventListener('click', function () {
      remember();
      node.options.push({
        id: uid(ch.id + '_o'),
        text: '新选项',
        reactions: ['新反应'],
        next: 'back'
      });
      resetPreview();
      markDirty();
      renderAll();
      focusLast('[data-opt-field="text"]');
    });
    const del = $(prefix('delNode'));
    if (del) del.addEventListener('click', deleteSelectedNode);
  }

  function bindText(id, fn) {
    const input = $(id);
    if (!input) return;
    bindEditor(input, fn);
  }

  function bindEditor(input, fn) {
    if (!input) return;
    let remembered = false;
    input.addEventListener('focus', function () {
      if (!remembered) { remember(); remembered = true; }
    });
    input.addEventListener('input', function () {
      fn(input.value);
      markDirty();
    });
    input.addEventListener('blur', function () {
      remembered = false;
      saveNow();
    });
  }

  function focusLast(selector) {
    setTimeout(function () {
      const list = el.inspector.querySelectorAll(selector);
      const last = list[list.length - 1];
      if (last) { last.focus(); if (last.select) last.select(); }
    }, 40);
  }

  /* ---------------- 试聊 ---------------- */
  function renderPreview() {
    if (!el.preview) return;
    const ch = activeChar();
    if (!preview) {
      el.previewState.textContent = '未开始';
      el.preview.innerHTML = '<div class="de-preview-empty">点击「重新开始」试聊当前人物。\n台词和反应会实际随机抽取。</div>';
      return;
    }
    el.previewState.textContent = preview.ended ? '已结束' : '进行中';
    let html = '';
    preview.log.forEach(function (entry) {
      html += '<div class="de-pv-line ' + (entry.from === 'you' ? 'you' : '') + (entry.random ? ' random' : '') + '"' +
        ' style="--nc:' + esc(ch.color) + '">' +
        '<em>' + esc(entry.tag || (entry.from === 'you' ? '你' : ch.name)) + '</em>' +
        '<p>' + esc(entry.text) + '</p>' +
      '</div>';
    });
    if (!preview.ended && preview.options.length) {
      if (preview.note) html += '<div class="de-pv-note">' + esc(preview.note) + '</div>';
      html += '<div class="de-pv-options">';
      preview.options.forEach(function (opt, i) {
        html += '<button type="button" class="de-pv-option' + (opt.next === 'end' ? ' exit' : '') + '" data-preview-opt="' + i + '">' +
          '<b>' + (i + 1) + '</b><span>' + esc(opt.text) + '</span>' +
        '</button>';
      });
      html += '</div>';
    }
    if (preview.ended) html += '<div class="de-pv-done">' + esc(preview.endText || '对话结束') + '</div>';
    el.preview.innerHTML = html;
    const btns = el.preview.querySelectorAll('[data-preview-opt]');
    for (let i = 0; i < btns.length; i++) {
      (function (b) {
        b.addEventListener('click', function () {
          choosePreview(parseInt(b.getAttribute('data-preview-opt'), 10));
        });
      })(btns[i]);
    }
    el.preview.scrollTop = el.preview.scrollHeight;
  }

  function resetPreview() {
    preview = null;
    renderPreview();
  }

  function startPreview() {
    const ch = activeChar();
    if (!ch || !ch.nodes.length) return;
    preview = { nodeId: ch.nodes[0].id, log: [], options: [], ended: false, endText: '', note: '' };
    showPreviewNode(ch.nodes[0], true);
  }

  function showPreviewNode(node, opening) {
    const ch = activeChar();
    const line = node.lines && node.lines.length
      ? node.lines[Math.floor(Math.random() * node.lines.length)]
      : '';
    if (line) {
      preview.log.push({
        from: 'npc',
        text: line,
        tag: (opening ? '随机开场 · ' : '对话 · ') + ch.name,
        random: opening && node.lines.length > 1
      });
    }
    preview.options = (node.options || []).slice();
    preview.note = '';
    preview.nodeId = node.id;
    if (!preview.options.length) {
      preview.ended = true;
      preview.endText = '这个节点没有玩家选项。';
    }
    renderPreview();
  }

  function choosePreview(index) {
    if (!preview || preview.ended) return;
    const ch = activeChar();
    const node = nodeById(ch, preview.nodeId);
    const opt = preview.options[index];
    if (!ch || !node || !opt) return;
    preview.log.push({ from: 'you', text: opt.text, tag: '你' });
    const reaction = opt.reactions && opt.reactions.length
      ? opt.reactions[Math.floor(Math.random() * opt.reactions.length)]
      : '';
    if (reaction) {
      preview.log.push({
        from: 'npc',
        text: reaction,
        tag: '随机反应 · ' + ch.name,
        random: opt.reactions.length > 1
      });
    }
    if (opt.next === 'end') {
      preview.ended = true;
      preview.endText = '对话结束。';
      preview.options = [];
      renderPreview();
      return;
    }
    let target = node;
    if (opt.next && opt.next !== 'back') target = nodeById(ch, opt.next);
    if (!target) {
      preview.ended = true;
      preview.endText = '下一步节点不存在。';
      preview.options = [];
      renderPreview();
      return;
    }
    if (opt.next === 'back') {
      preview.options = (node.options || []).slice();
      preview.note = '返回当前选项。';
      preview.nodeId = node.id;
      if (!preview.options.length) {
        preview.ended = true;
        preview.endText = '当前节点没有玩家选项。';
      }
      renderPreview();
      return;
    }
    preview.note = '';
    showPreviewNode(target, false);
  }

  /* ---------------- 状态 / 侧栏 ---------------- */
  function updateStatus() {
    const ch = activeChar();
    if (el.statusChar) el.statusChar.textContent = ch ? (ch.name + ' · ' + ch.role) : '—';
    if (el.statusCount) el.statusCount.textContent = ch ? (ch.nodes.length + ' 节点') : '0 节点';
    if (el.statusInfo) {
      const node = activeNode();
      el.statusInfo.textContent = node ? (node.title || node.id) : (ch && ch.nodes[0] ? ('起始：' + ch.nodes[0].title) : '');
    }
    if (el.statusSaved) {
      el.statusSaved.textContent = dirty ? '未保存' : (lastSaved ? ('已保存 ' + lastSaved) : '已保存');
      el.statusSaved.className = 'ed-status-right' + (dirty ? ' dirty' : '');
    }
  }

  function renderSideTabs() {
    if (el.sideTabs) {
      for (let i = 0; i < el.sideTabs.length; i++) {
        el.sideTabs[i].classList.toggle('on', el.sideTabs[i].getAttribute('data-side-tab') === sideTab);
      }
    }
    if (el.sidePanes) {
      for (let i = 0; i < el.sidePanes.length; i++) {
        el.sidePanes[i].classList.toggle('on', el.sidePanes[i].getAttribute('data-side-pane') === sideTab);
      }
    }
  }

  function renderAll() {
    renderChars();
    renderCanvas();
    renderInspector();
    renderTools();
    renderSideTabs();
    updateHint();
    updateStatus();
    renderPreview();
  }

  /* ---------------- 选择 / 切换 ---------------- */
  function switchChar(id) {
    if (!charById(id)) return;
    if (charId === id) return;
    charId = id;
    selection = { id: null };
    tool = 'select';
    preview = null;
    view = viewByChar[id] ? { x: viewByChar[id].x, y: viewByChar[id].y, s: viewByChar[id].s } : { x: 0, y: 0, s: 0.9 };
    renderAll();
    if (!viewByChar[id]) requestAnimationFrame(fitView);
  }

  function selectNode(id) {
    const ch = activeChar();
    const node = nodeById(ch, id);
    if (!node) return;
    selection = { id: id };
    if (sideTab === 'preview') sideTab = 'inspect';
    renderCanvas();
    renderInspector();
    renderSideTabs();
    updateStatus();
  }

  function selectNone() {
    selection = { id: null };
    if (sideTab === 'preview') sideTab = 'inspect';
    renderCanvas();
    renderInspector();
    renderSideTabs();
    updateStatus();
  }

  /* ---------------- 编辑 ---------------- */
  function addNodeAtWorld(world) {
    const ch = activeChar();
    if (!ch) return;
    remember();
    const p = world || { x: 0, y: 20 };
    const node = {
      id: uid(ch.id + '_node'),
      title: '新对话',
      lines: ['新台词'],
      options: [{
        id: uid(ch.id + '_o'),
        text: '新选项',
        reactions: ['新反应'],
        next: 'back'
      }],
      x: snapOn ? Math.round(p.x / SNAP) * SNAP : p.x,
      y: snapOn ? Math.round(p.y / SNAP) * SNAP : p.y
    };
    ch.nodes.push(node);
    selection = { id: node.id };
    resetPreview();
    markDirty();
    tool = 'select';
    renderAll();
    setTimeout(function () {
      const input = $(prefix('nodeTitle'));
      if (input) { input.focus(); input.select(); }
    }, 40);
  }

  function deleteSelectedNode() {
    const ch = activeChar();
    const node = activeNode();
    if (!ch || !node) return;
    if (ch.nodes.length <= 1) { toast('至少保留一个对话节点', 'warn'); return; }
    if (!confirm('删除对话节点「' + (node.title || node.id) + '」？\n指向它的选项会改为结束对话。')) return;
    remember();
    ch.nodes = ch.nodes.filter(function (n) { return n.id !== node.id; });
    ch.nodes.forEach(function (n) {
      (n.options || []).forEach(function (opt) {
        if (opt.next === node.id) opt.next = 'end';
      });
    });
    selection = { id: null };
    resetPreview();
    markDirty();
    renderAll();
  }

  function arrangeChar() {
    const ch = activeChar();
    if (!ch) return;
    remember();
    autoLayout(ch);
    resetPreview();
    markDirty();
    renderAll();
    fitView();
  }

  /* ---------------- 指针 / 键盘 ---------------- */
  function onNodeDown(e, dom) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const ch = activeChar();
    const node = nodeById(ch, dom.getAttribute('data-node-id'));
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    selectNode(node.id);
    if (tool === 'pan' || spaceDown) { startPan(e); return; }
    if (tool === 'newNode') return;
    const freshDom = el.nodes.querySelector('[data-node-id="' + node.id + '"]') || dom;
    drag = {
      type: 'node', node: node, dom: freshDom, id: e.pointerId,
      sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y,
      remembered: false
    };
    el.canvas.classList.add('moving-node');
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
  }

  function startPan(e) {
    if (!el.canvas) return;
    pan = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
    el.canvas.classList.add('panning');
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
  }

  function onWindowMove(e) {
    if (drag) {
      if (!drag.remembered) {
        remember();
        drag.remembered = true;
      }
      const dx = (e.clientX - drag.sx) / view.s;
      const dy = (e.clientY - drag.sy) / view.s;
      const x = drag.ox + dx;
      const y = drag.oy + dy;
      drag.node.x = x;
      drag.node.y = y;
      if (drag.dom) {
        drag.dom.style.left = x + 'px';
        drag.dom.style.top = y + 'px';
      }
      renderLinksOnly();
      updateStatus();
      return;
    }
    if (pan) {
      view.x = pan.ox + (e.clientX - pan.sx);
      view.y = pan.oy + (e.clientY - pan.sy);
      if (Math.abs(e.clientX - pan.sx) + Math.abs(e.clientY - pan.sy) > 3) pan.moved = true;
      applyView();
    }
  }

  function onWindowUp(e) {
    if (drag) {
      const dragged = drag.node;
      if (snapOn) {
        dragged.x = Math.round(dragged.x / SNAP) * SNAP;
        dragged.y = Math.round(dragged.y / SNAP) * SNAP;
      }
      drag = null;
      if (el.canvas) el.canvas.classList.remove('moving-node');
      markDirty();
      renderCanvas();
    }
    if (pan) {
      const moved = pan.moved;
      pan = null;
      if (el.canvas) el.canvas.classList.remove('panning');
      if (!moved) selectNone();
    }
    window.removeEventListener('pointermove', onWindowMove);
    window.removeEventListener('pointerup', onWindowUp);
  }

  function onCanvasDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.tt-node')) return;
    if (spaceDown) { startPan(e); return; }
    if (tool === 'newNode') {
      addNodeAtWorld(screenToWorld(e.clientX, e.clientY));
      return;
    }
    startPan(e);
  }

  function onWheel(e) {
    e.preventDefault();
    const r = el.canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const wx = (mx - view.x) / view.s;
    const wy = (my - view.y) / view.s;
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    const ns = clamp(view.s * factor, 0.2, 2.4);
    view.s = ns;
    view.x = mx - wx * ns;
    view.y = my - wy * ns;
    applyView();
  }

  function onPointerInfo(e) {
    if (!el.statusCursor) return;
    const p = screenToWorld(e.clientX, e.clientY);
    el.statusCursor.textContent = 'x ' + Math.round(p.x) + ' · y ' + Math.round(p.y);
  }

  function typing() {
    const a = document.activeElement;
    if (!a) return false;
    const tag = String(a.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function onKeyDown(e) {
    if (typing()) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        saveNow();
        toast('已保存', 'good');
      }
      return;
    }
    if (e.code === 'Space') { spaceDown = true; return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undo(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveNow(); toast('已保存', 'good'); return; }
    if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); deleteSelectedNode(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const k = String(e.key || '').toLowerCase();
    if (k === 'v') { tool = 'select'; renderTools(); updateHint(); }
    else if (k === 'n') { tool = 'newNode'; renderTools(); updateHint(); }
    else if (k === 'a') arrangeChar();
    else if (k === 'f') fitView();
    else if (k === 'g') { showGrid = !showGrid; applyView(); renderTools(); }
    else if (k === 's') { snapOn = !snapOn; renderTools(); }
    else if (e.key === 'Escape') {
      tool = 'select';
      selectNone();
      renderTools();
      updateHint();
    }
  }

  function onKeyUp(e) {
    if (e.code === 'Space') spaceDown = false;
  }

  /* ---------------- 导入 / 导出 ---------------- */
  function buildExport() {
    const out = clone(design);
    out.schema = SCHEMA;
    out.version = VERSION;
    out.revision = REVISION;
    out.exportedAt = new Date().toISOString();
    out.runtime = { attachTo: 'comms+dialogue' };
    out.summary = {
      characters: out.characters.length,
      nodes: out.characters.reduce(function (s, c) { return s + c.nodes.length; }, 0),
      lines: out.characters.reduce(function (s, c) {
        return s + c.nodes.reduce(function (n, node) { return n + (node.lines || []).length; }, 0);
      }, 0),
      options: out.characters.reduce(function (s, c) {
        return s + c.nodes.reduce(function (n, node) { return n + (node.options || []).length; }, 0);
      }, 0),
      reactions: out.characters.reduce(function (s, c) {
        return s + c.nodes.reduce(function (n, node) {
          return n + (node.options || []).reduce(function (o, opt) { return o + (opt.reactions || []).length; }, 0);
        }, 0);
      }, 0)
    };
    return out;
  }

  function downloadJson() {
    const data = buildExport();
    const text = JSON.stringify(data, null, 2);
    const d = new Date();
    const stamp = d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0') + '-' +
      String(d.getHours()).padStart(2, '0') +
      String(d.getMinutes()).padStart(2, '0');
    const filename = 'dialoguedesign-' + stamp + '.json';
    if (typeof EditorSave === 'undefined') {
      legacyDownload(filename, text);
      toast('已导出对话 JSON', 'good');
      return;
    }
    EditorSave.save({ dir: 'r2d_dialogue', filename: filename, text: text }).then(function (res) {
      if (res.ok) toast('已保存到 ' + res.path, 'good');
      else toast('已下载 ' + filename + '（未连接本地保存服务，重启 start_server 可直写仓库）', 'warn');
    });
  }

  function legacyDownload(filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function importFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        design = normalizeDesign(JSON.parse(String(reader.result || '')));
        charId = design.characters[0].id;
        selection = { id: null };
        preview = null;
        undoStack = [];
        redoStack = [];
        dirty = true;
        saveNow();
        el.name.value = design.name;
        renderAll();
        requestAnimationFrame(fitView);
        toast('已导入对话设计稿', 'good');
      } catch (err) {
        toast('导入失败：' + (err && err.message ? err.message : 'JSON 无效'), 'warn');
      }
    };
    reader.readAsText(file);
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    el.app = $('edApp');
    el.name = $('deName');
    el.save = $('deSave');
    el.import = $('deImport');
    el.export = $('deExport');
    el.reset = $('deReset');
    el.sideToggle = $('deSideToggle');
    el.tools = $('deTools');
    el.chars = $('deChars');
    el.stage = $('deStage');
    el.canvas = $('deCanvas');
    el.grid = $('deGrid');
    el.world = $('deWorld');
    el.links = $('deLinks');
    el.nodes = $('deNodes');
    el.empty = $('deEmpty');
    el.hint = $('deHint');
    el.zoomOut = $('deZoomOut');
    el.zoomIn = $('deZoomIn');
    el.zoomLabel = $('deZoomLabel');
    el.fit = $('deFit');
    el.side = $('deSide');
    el.sideTabs = document.querySelectorAll('[data-side-tab]');
    el.sidePanes = document.querySelectorAll('[data-side-pane]');
    el.inspector = $('deInspector');
    el.selKind = $('deSelKind');
    el.preview = $('dePreview');
    el.previewState = $('dePreviewState');
    el.previewStart = $('dePreviewStart');
    el.statusChar = $('deStatusChar');
    el.statusCursor = $('deStatusCursor');
    el.statusCount = $('deStatusCount');
    el.statusInfo = $('deStatusInfo');
    el.statusSaved = $('deStatusSaved');
    el.file = $('deFile');
    el.toast = $('deToast');

    let raw = null;
    let needSave = false;
    let outdated = false;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (raw) {
      try {
        const saved = JSON.parse(raw);
        if (saved && saved.revision === REVISION) {
          design = normalizeDesign(saved);
        } else {
          try { localStorage.setItem(KEY + '.backup', raw); } catch (e) {}
          design = builtinDesign();
          needSave = true;
          outdated = true;
        }
      } catch (e) {
        design = builtinDesign();
        needSave = true;
        outdated = true;
      }
    } else {
      design = builtinDesign();
    }
    charId = design.characters[0].id;
    selection = { id: null };
    undoStack = [];
    redoStack = [];
    el.name.value = design.name;

    el.name.addEventListener('input', function () {
      design.name = String(el.name.value).slice(0, 48);
      markDirty();
    });
    el.save.addEventListener('click', function () { saveNow(); toast('已保存', 'good'); });
    el.import.addEventListener('click', function () { el.file.click(); });
    el.export.addEventListener('click', downloadJson);
    el.reset.addEventListener('click', function () {
      if (!confirm('恢复为内置对话？当前设计会被覆盖。')) return;
      design = builtinDesign();
      charId = design.characters[0].id;
      selection = { id: null };
      preview = null;
      undoStack = [];
      redoStack = [];
      dirty = true;
      saveNow();
      el.name.value = design.name;
      renderAll();
      requestAnimationFrame(fitView);
      toast('已恢复内置对话', 'good');
    });
    el.sideToggle.addEventListener('click', function () { el.app.classList.toggle('side-open'); });
    el.zoomOut.addEventListener('click', function () { view.s = clamp(view.s * 0.9, 0.2, 2.4); applyView(); });
    el.zoomIn.addEventListener('click', function () { view.s = clamp(view.s * 1.1, 0.2, 2.4); applyView(); });
    el.fit.addEventListener('click', fitView);
    el.previewStart.addEventListener('click', startPreview);
    el.file.addEventListener('change', function () {
      const f = el.file.files && el.file.files[0];
      importFile(f);
      el.file.value = '';
    });
    for (let i = 0; i < el.sideTabs.length; i++) {
      el.sideTabs[i].addEventListener('click', function () {
        sideTab = el.sideTabs[i].getAttribute('data-side-tab') === 'preview' ? 'preview' : 'inspect';
        renderSideTabs();
        if (sideTab === 'preview' && !preview) startPreview();
      });
    }
    el.canvas.addEventListener('pointerdown', onCanvasDown);
    el.canvas.addEventListener('pointermove', onPointerInfo);
    el.canvas.addEventListener('wheel', onWheel, { passive: false });
    el.nodes.addEventListener('pointerdown', function (e) {
      const dom = e.target.closest('.tt-node');
      if (dom) onNodeDown(e, dom);
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointercancel', onWindowUp);
    window.addEventListener('beforeunload', function () { if (dirty) saveNow(); });
    window.addEventListener('resize', function () { if (el.canvas) applyView(); });

    renderAll();
    if (!raw || needSave) saveNow();
    if (outdated) toast('对话设计稿已更新，旧数据已备份', 'good');
    requestAnimationFrame(function () {
      fitView();
      if (!viewByChar[charId]) fitView();
    });
  }

  window.addEventListener('DOMContentLoaded', init);

  return {
    init: init,
    exportJson: function () { return buildExport(); },
    get design() { return design; }
  };
})();
