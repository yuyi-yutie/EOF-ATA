'use strict';

/* ============================================================
   EOFATA 科技树编辑器
   - 独立设计稿编辑器，不直接修改游戏运行数据
   - 六棵树：声 / 光 / 热 / 力 / 电 / 躯体
   - 可拖动节点、增删节点、改消耗 / 效果 / 阶段 / 父子关系
   - 自动判定效果键是否已实现，也可手动覆盖
   - 导出单份 JSON：设计稿 + 未实现任务 + 代码定位锚点
   ============================================================ */

const TechEditor = (function () {
  const KEY = 'eofata3d.techdesign.v1';
  const QUEST_KEY = 'eofata3d.questdesign.v1';
  const SCHEMA = 'eofata3d.techdesign';
  const VERSION = 1;
  const REVISION = '20261201-1052';
  const SNAP = 20;
  const NODE_W = 224, NODE_H = 110, ROOT_W = 174, ROOT_H = 66;
  const COLORS = ['#f0b04c', '#e2604f', '#6fd8ef', '#b491f0', '#5ad46a', '#9fe6ff'];

  const COLOR_OPTIONS = [
    { name: '声学琥珀', value: '#ffb648' },
    { name: '光学冰蓝', value: '#9fe6ff' },
    { name: '热学橙红', value: '#ff7043' },
    { name: '力学银白', value: '#e8e8e8' },
    { name: '电学紫', value: '#b28cff' },
    { name: '躯体金', value: '#f0b04c' },
    { name: '敌对红', value: '#e2604f' },
    { name: '生命绿', value: '#5ad46a' },
    { name: '护盾青', value: '#6fd8ef' },
    { name: '神经紫', value: '#b491f0' },
    { name: '钢灰', value: '#9aa4ad' }
  ];

  const KICKER_OPTIONS = [
    'CLASS ORIGIN',
    'WEAPON BRANCH',
    'BODY ORIGIN',
    'BODY BRANCH',
    'BODY SOMA',
    'BODY CIRC',
    'BODY NEUR',
    'BODY META',
    'STAGE I',
    'STAGE II',
    'STAGE III',
    'STAGE IV',
    'TECH NODE',
    'ORIGIN'
  ];

  const TOOLS = [
    { id: 'select', kind: 'mode', icon: '↖', name: '选择', key: 'V', hint: '点击节点编辑；拖动节点移动；拖动空白平移；滚轮缩放。' },
    { id: 'pan', kind: 'mode', icon: '✋', name: '平移', key: '空格', hint: '拖动画布平移。任意工具下按住空格也可以平移。' },
    { id: 'add', kind: 'mode', icon: '＋', name: '放置', key: 'N', hint: '点击画布放置科技节点；新节点会挂到当前选中节点下方。' },
    { sep: true },
    { id: 'child', kind: 'action', icon: '↳', name: '子节点', key: 'C', hint: '在当前选中节点下新增一个科技节点。' },
    { id: 'weapon', kind: 'action', icon: '⌁', name: '武器', key: 'W', hint: '在武器系原点下新增一个具体武器分支（初始激活）。' },
    { id: 'branch', kind: 'action', icon: '✚', name: '躯体', key: 'B', hint: '在躯体原点下新增一条躯体分支（初始激活）。' },
    { id: 'delete', kind: 'action', icon: '⌫', name: '删除', key: 'Del', hint: '删除当前节点及其全部子节点。' },
    { sep: true },
    { id: 'undo', kind: 'action', icon: '↶', name: '撤销', key: 'CtrlZ', hint: '撤销上一步编辑。' },
    { id: 'redo', kind: 'action', icon: '↷', name: '重做', key: 'CtrlY', hint: '重做被撤销的编辑。' },
    { id: 'arrange', kind: 'action', icon: '▦', name: '整理', key: 'A', hint: '按父子层级重新排列当前树。' },
    { id: 'fit', kind: 'action', icon: '⤢', name: '适应', key: 'F', hint: '把当前树完整放进画布。' },
    { sep: true },
    { id: 'snap', kind: 'toggle', icon: '⌗', name: '吸附', key: 'S', hint: '拖动节点时吸附到 20 像素网格。' },
    { id: 'grid', kind: 'toggle', icon: '▦', name: '网格', key: 'G', hint: '显示 / 隐藏背景网格。' },
    { id: 'todo', kind: 'toggle', icon: '⚠', name: '未实现', key: 'U', hint: '压暗已实现节点，突出未实现 / 部分实现节点。' }
  ];

  const el = {};
  let design = null;
  let treeId = '';
  let selection = { treeId: '', nodeId: null };
  let tool = 'select';
  let sideTab = 'inspect';
  let view = { x: 0, y: 0, s: 0.8 };
  const viewByTree = {};
  let drag = null;
  let spaceDown = false;
  let snapOn = true;
  let showGrid = true;
  let onlyTodo = false;
  let dirty = false;
  let saveTimer = 0;
  let history = [];
  let future = [];
  let fieldHistory = null;
  let toastTimer = 0;
  let mouseWorld = { x: 0, y: 0 };
  let issues = [];
  let tasks = [];
  let lastSaved = '';

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) {
    const n = Number(v);
    return isFinite(n) ? n : (d === undefined ? 0 : d);
  }
  function int(v, d) { return Math.round(num(v, d || 0)); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function uid(prefix) {
    return (prefix || 'n') + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e5).toString(36);
  }
  function toast(text, type) {
    if (!el.toast) return;
    el.toast.textContent = text;
    el.toast.className = 'ed-toast show' + (type ? ' ' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 2200);
  }

  /* ================= 数据 ================= */
  function seedDesign() {
    /* 优先使用内置当前科技树，保留设计稿里的 x / y 布局与芯片槽配置 */
    if (typeof BUILTIN_TECH_DESIGN !== 'undefined' && BUILTIN_TECH_DESIGN) {
      return normalizeDesign(BUILTIN_TECH_DESIGN);
    }
    if (typeof Progression !== 'undefined' && Progression.designSnapshot) {
      return normalizeDesign(Progression.designSnapshot());
    }
    return normalizeDesign(blankDesign());
  }

  function blankOrigin(name, color) {
    return {
      id: uid('origin'),
      kind: 'origin', name: name || '原点', kicker: 'ORIGIN',
      desc: '科技树原点', parents: [], x: 0, y: 20,
      initial: true, color: color || '#f0b04c',
      reqLevel: 0, cost: { data: 0, elements: {} }, effects: [],
      implOverride: '', implNote: '', aiHint: '', questReq: ''
    };
  }

  function blankDesign() {
    const classes = (typeof Progression !== 'undefined' && Progression.WEAPON_CLASS_DEFS) || [];
    const trees = classes.map(function (c) {
      return {
        id: c.id, name: c.name, kind: 'weapon', color: c.color,
        masteryId: c.id, xpMul: c.xpMul, maxLevel: 20,
        description: c.name + '武器科技树',
        nodes: [blankOrigin(c.name + '系', c.color)]
      };
    });
    trees.push({
      id: 'body', name: '躯体', kind: 'body', color: '#f0b04c',
      masteryId: 'body', maxLevel: 30, description: '躯体打印机科技树',
      nodes: [blankOrigin('躯体', '#f0b04c')]
    });
    return {
      schema: SCHEMA, version: VERSION, name: 'EOFATA 科技树设计稿',
      runtime: { unimplemented: 'hide' }, trees: trees
    };
  }

  function sanitizeEffects(raw) {
    let list = raw;
    if (!Array.isArray(list) && list && typeof list === 'object') {
      list = Object.keys(list).map(function (key) { return { key: key, value: list[key] }; });
    }
    if (!Array.isArray(list)) return [];
    return list.map(function (e) {
      if (!e || typeof e !== 'object') return null;
      return { key: String(e.key || ''), value: num(e.value, 0), custom: !!e.custom };
    }).filter(Boolean);
  }

  function sanitizeCost(raw) {
    const out = { data: 0, elements: {} };
    if (!raw || typeof raw !== 'object') return out;
    out.data = Math.max(0, num(raw.data, 0));
    const list = raw.elements;
    if (list && typeof list === 'object') {
      for (const id in list) {
        if (!list[id]) continue;
        out.elements[id] = Math.max(0, num(list[id], 0));
      }
    }
    return out;
  }

  function sanitizeNode(raw, tree, index, idCount) {
    if (!raw || typeof raw !== 'object') raw = {};
    let id = String(raw.id || '').trim();
    if (!id) id = (tree.id || 'tree') + '_n' + (index + 1);
    if (idCount[id]) {
      const base = id;
      let k = 2;
      while (idCount[base + '_' + k]) k++;
      id = base + '_' + k;
    }
    idCount[id] = true;
    const kind = ['origin', 'weapon', 'branch', 'tech'].indexOf(raw.kind) >= 0 ? raw.kind : 'tech';
    const srcParents = Array.isArray(raw.parents) ? raw.parents : (raw.parent ? [raw.parent] : []);
    const parents = [];
    srcParents.forEach(function (p) {
      const pid = String(p == null ? '' : p);
      if (pid && pid !== id && parents.indexOf(pid) < 0) parents.push(pid);
    });
    const out = {
      id: id,
      kind: kind,
      name: String(raw.name || (kind === 'origin' ? (tree.name || '原点') : '新科技')).slice(0, 48),
      kicker: String(raw.kicker || (kind === 'origin' ? 'ORIGIN' : (kind === 'weapon' ? 'WEAPON BRANCH' : (kind === 'branch' ? 'BODY BRANCH' : 'TECH NODE')))).slice(0, 40),
      desc: String(raw.desc || '').slice(0, 240),
      parents: parents,
      x: isFinite(Number(raw.x)) ? Number(raw.x) : NaN,
      y: isFinite(Number(raw.y)) ? Number(raw.y) : NaN,
      initial: !!raw.initial,
      color: String(raw.color || tree.color || '#f0b04c'),
      reqLevel: Math.max(0, int(raw.reqLevel, 0)),
      stage: Math.max(0, int(raw.stage, 0)),
      maxStage: Math.max(1, int(raw.maxStage, 4)),
      cost: sanitizeCost(raw.cost),
      effects: sanitizeEffects(raw.effects),
      implOverride: (raw.implOverride === 'done' || raw.implOverride === 'todo') ? raw.implOverride : '',
      implNote: String(raw.implNote || '').slice(0, 800),
      aiHint: String(raw.aiHint || '').slice(0, 800),
      questReq: String(raw.questReq || '').trim().slice(0, 120),
      weaponId: raw.weaponId === null || raw.weaponId === undefined ? null : int(raw.weaponId, -1),
      branchId: String(raw.branchId || '').slice(0, 48),
      chipSlots: kind === 'weapon'
        ? Math.max(0, Math.min(3, int(raw.chipSlots, 3)))
        : undefined,
      classId: raw.classId ? String(raw.classId) : undefined
    };
    if (out.weaponId !== null && (!isFinite(out.weaponId) || !WEAPONS[out.weaponId])) out.weaponId = null;
    /* 科技节点只要有手动门槛或 stage>1，就不能再初始激活，避免绕过等级限制 */
    if (out.kind === 'tech' && (out.stage > 1 || out.reqLevel > 0 || out.questReq)) out.initial = false;
    return out;
  }

  function normalizeDesign(raw) {
    if (raw && raw.design && !raw.trees) raw = raw.design;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.trees) || !raw.trees.length) {
      throw new Error('设计稿缺少 trees 数组');
    }
    const treeIds = {};
    const out = {
      schema: SCHEMA,
      version: VERSION,
      revision: REVISION,
      name: String(raw.name || '未命名科技树设计稿').slice(0, 48),
      runtime: { unimplemented: 'hide' },
      generatedFrom: raw.generatedFrom || 'editor',
      generatedAt: raw.generatedAt || new Date().toISOString(),
      trees: []
    };
    raw.trees.forEach(function (t, ti) {
      if (!t || typeof t !== 'object') return;
      let id = String(t.id || ('tree_' + (ti + 1))).trim() || ('tree_' + (ti + 1));
      if (treeIds[id]) {
        let k = 2;
        while (treeIds[id + '_' + k]) k++;
        id = id + '_' + k;
      }
      treeIds[id] = true;
      const tree = {
        id: id,
        name: String(t.name || ('科技树 ' + (ti + 1))).slice(0, 32),
        kind: t.kind === 'body' ? 'body' : 'weapon',
        color: String(t.color || COLORS[ti % COLORS.length]),
        masteryId: String(t.masteryId || (t.kind === 'body' ? 'body' : id)),
        xpMul: Math.max(0.1, num(t.xpMul, 1)),
        maxLevel: Math.max(1, int(t.maxLevel, t.kind === 'body' ? 30 : 20)),
        description: String(t.description || '').slice(0, 240),
        nodes: []
      };
      const idCount = {};
      const list = Array.isArray(t.nodes) ? t.nodes : [];
      list.forEach(function (n, ni) { tree.nodes.push(sanitizeNode(n, tree, ni, idCount)); });
      /* 至少保留一个原点 */
      let origin = tree.nodes.filter(function (n) { return n.kind === 'origin'; })[0];
      if (!origin) {
        origin = sanitizeNode(blankOrigin(tree.name + '系', tree.color), tree, 0, idCount);
        tree.nodes.unshift(origin);
      }
      const ids = {};
      tree.nodes.forEach(function (n) { ids[n.id] = n; });
      tree.nodes.forEach(function (n) {
        if (n.kind === 'origin') { n.parents = []; return; }
        n.parents = (n.parents || []).filter(function (pid) {
          return pid && pid !== n.id && !!ids[pid];
        }).filter(function (pid, i, all) { return all.indexOf(pid) === i; });
        /* 不再自动挂到原点：无父节点由校验器报错，避免静默修正设计稿 */
      });
      if (tree.nodes.some(function (n) { return !isFinite(n.x) || !isFinite(n.y); })) {
        autoLayout(tree);
      }
      out.trees.push(tree);
    });
    if (!out.trees.length) throw new Error('设计稿没有有效科技树');
    return out;
  }

  function activeTree() {
    if (!design) return null;
    return design.trees.filter(function (t) { return t.id === treeId; })[0] || design.trees[0] || null;
  }

  function nodeById(tree, id) {
    if (!tree) return null;
    return tree.nodes.filter(function (n) { return n.id === id; })[0] || null;
  }

  function parentsOf(node) {
    return node && Array.isArray(node.parents) ? node.parents : [];
  }

  function activeNode() {
    const tree = activeTree();
    const node = tree && selection.nodeId ? nodeById(tree, selection.nodeId) : null;
    return node && node.kind !== 'origin' ? node : null;
  }

  function allNodesFlat() {
    const out = [];
    design.trees.forEach(function (tree) {
      tree.nodes.forEach(function (n) { out.push({ tree: tree, node: n }); });
    });
    return out;
  }

  function parentOf(tree, node) {
    const parents = parentsOf(node);
    return parents.length ? nodeById(tree, parents[0]) : null;
  }

  function childrenOf(tree, node) {
    if (!tree || !node) return [];
    return tree.nodes.filter(function (n) { return parentsOf(n).indexOf(node.id) >= 0; });
  }

  function descendantsOf(tree, node) {
    const out = {};
    if (!tree || !node) return out;
    const walk = function (id) {
      tree.nodes.forEach(function (n) {
        if (parentsOf(n).indexOf(id) >= 0 && !out[n.id]) { out[n.id] = true; walk(n.id); }
      });
    };
    walk(node.id);
    return out;
  }

  function nodePath(tree, node) {
    const names = [];
    const seen = {};
    let cur = node;
    while (cur && !seen[cur.id]) {
      seen[cur.id] = true;
      names.unshift(cur.name);
      cur = parentOf(tree, cur);
    }
    return names;
  }

  /* ================= 实现状态 ================= */
  function effectDef(key) {
    return (typeof techEffectDef === 'function') ? techEffectDef(key) : null;
  }

  function isUnknownEffect(effect) {
    const def = effectDef(effect.key);
    return !def || !def.implemented;
  }

  function nodeImpl(tree, node) {
    const effects = node.effects || [];
    const unknown = effects.filter(isUnknownEffect);
    let auto = 'done';
    let reason = '';
    if (node.kind === 'weapon' && (node.weaponId == null || !WEAPONS[node.weaponId])) {
      auto = 'todo';
      reason = '武器分支尚未绑定代码武器';
    } else if (node.kind === 'tech') {
      if (!effects.length) { auto = 'todo'; reason = '没有绑定效果'; }
      else if (unknown.length === effects.length) { auto = 'todo'; reason = '效果键尚未实现'; }
      else if (unknown.length) { auto = 'partial'; reason = '部分效果键尚未实现'; }
    }
    let status = auto;
    let overridden = false;
    if (node.implOverride === 'done') {
      status = 'done';
      overridden = true;
      reason = unknown.length ? '手动标记已实现，但仍有未知效果' : '手动标记已实现';
    } else if (node.implOverride === 'todo') {
      status = 'todo';
      overridden = true;
      reason = '手动标记未实现';
    }
    return {
      status: status,
      auto: auto,
      overridden: overridden,
      reason: reason,
      unknown: unknown,
      known: effects.filter(function (e) { return !isUnknownEffect(e); })
    };
  }

  function statusLabel(info, node) {
    if (node.kind !== 'tech' && info.status === 'done') return '结构';
    if (info.status === 'done') return info.overridden ? '已实现*' : '已实现';
    if (info.status === 'partial') return info.overridden ? '部分实现*' : '部分实现';
    return info.overridden ? '未实现*' : '未实现';
  }

  function statusClass(info) { return info.status; }

  function countTreeTodo(tree) {
    let n = 0;
    tree.nodes.forEach(function (node) {
      const info = nodeImpl(tree, node);
      if (info.status !== 'done' || info.unknown.length) n++;
    });
    return n;
  }

  /* ================= 视图 / 布局 ================= */
  function nodeW(node) {
    return (node.kind === 'origin' || node.kind === 'weapon' || node.kind === 'branch') ? ROOT_W : NODE_W;
  }
  function nodeH(node) {
    return (node.kind === 'origin' || node.kind === 'weapon' || node.kind === 'branch') ? ROOT_H : NODE_H;
  }

  function effectiveReqLevel(tree, node) {
    if (!node || node.kind !== 'tech') return 0;
    if (node.reqLevel > 0) return node.reqLevel;
    if (typeof Progression !== 'undefined' && Progression.stageReqLevel) {
      return Progression.stageReqLevel(tree.kind, node.stage || 1);
    }
    return 0;
  }

  /* ---------------- 任务线联动 ----------------
     questReq 保存「任务线ID/节点ID」，例如 dicai/dicai_arm。
     任务线设计来自 quest_editor.html 保存的 eofata3d.questdesign.v1。
     当前只做设计期字段，运行时暂不拦截科技节点。 */
  let questCacheRaw = null;
  let questCacheLines = [];

  function questDesignLines() {
    let raw = '';
    try { raw = localStorage.getItem(QUEST_KEY) || ''; } catch (e) {}
    if (raw === questCacheRaw) return questCacheLines;
    questCacheRaw = raw;
    questCacheLines = [];
    if (!raw) return questCacheLines;
    try {
      const data = JSON.parse(raw);
      const list = data && Array.isArray(data.questlines) ? data.questlines : [];
      questCacheLines = list.filter(function (line) {
        return line && Array.isArray(line.nodes);
      });
    } catch (e) {
      questCacheLines = [];
    }
    return questCacheLines;
  }

  function questCatalog() {
    const out = [];
    questDesignLines().forEach(function (line) {
      line.nodes.forEach(function (node) {
        if (!node || !node.id) return;
        out.push({
          id: String(line.id) + '/' + String(node.id),
          lineId: String(line.id),
          lineName: String(line.name || line.id),
          nodeId: String(node.id),
          nodeTitle: String(node.title || node.id)
        });
      });
    });
    return out;
  }

  function questReqInfo(value) {
    const id = String(value || '').trim();
    const cut = id.indexOf('/');
    const lineId = cut > 0 ? id.slice(0, cut) : '';
    const nodeId = cut > 0 ? id.slice(cut + 1) : '';
    const line = lineId ? questDesignLines().filter(function (l) {
      return String(l.id) === lineId;
    })[0] : null;
    const node = line && nodeId ? line.nodes.filter(function (n) {
      return n && String(n.id) === nodeId;
    })[0] : null;
    if (!line || !node) {
      return { id: id, exists: false, lineName: '', nodeTitle: '', label: id };
    }
    return {
      id: id,
      exists: true,
      lineName: String(line.name || line.id),
      nodeTitle: String(node.title || node.id),
      label: String(line.name || line.id) + ' · ' + String(node.title || node.id)
    };
  }

  function questReqHint(value) {
    const info = questReqInfo(value);
    const hasDesign = questDesignLines().length > 0;
    if (!info.id) {
      return hasDesign
        ? '留空表示没有任务要求。点击输入框可从任务线编辑器读取的任务中选择，或直接填写 ID。'
        : '尚未找到任务线设计；先打开任务线编辑器保存，或手动填写「任务线ID/节点ID」。';
    }
    if (info.exists) return '当前：' + info.label + '（运行时接入后生效）';
    return '找不到该任务，请检查任务线 ID / 节点 ID。';
  }

  function questDatalistHtml() {
    const list = questCatalog();
    if (!list.length) return '';
    let html = '<datalist id="' + prefix('questList') + '">';
    list.forEach(function (q) {
      html += '<option value="' + esc(q.id) + '" label="' + esc(q.lineName + ' · ' + q.nodeTitle) + '"></option>';
    });
    return html + '</datalist>';
  }

  function linkStatusRank(status) {
    if (status === 'done') return 0;
    if (status === 'partial') return 1;
    return 2;
  }

  function verticalClearNode(x, y1, y2, nodes, ignoreId) {
    const margin = 14;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.id === ignoreId) continue;
      const top = n.y;
      const bottom = n.y + nodeH(n);
      if (bottom <= y1 + 0.5 || top >= y2 - 0.5) continue;
      const left = n.x - nodeW(n) * 0.5;
      const right = n.x + nodeW(n) * 0.5;
      if (x > left - margin && x < right + margin) return false;
    }
    return true;
  }

  function chooseTrunkXNode(parent, y1, y2, nodes) {
    const candidates = [parent.x];
    const centers = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.id === parent.id) continue;
      const top = n.y;
      const bottom = n.y + nodeH(n);
      if (bottom <= y1 + 0.5 || top >= y2 - 0.5) continue;
      centers.push(n.x);
      candidates.push(n.x - nodeW(n) * 0.5 - 14);
      candidates.push(n.x + nodeW(n) * 0.5 + 14);
      candidates.push(n.x);
    }
    centers.sort(function (a, b) { return a - b; });
    for (let i = 1; i < centers.length; i++) candidates.push((centers[i - 1] + centers[i]) * 0.5);
    const seen = {};
    const uniq = [];
    for (let i = 0; i < candidates.length; i++) {
      const key = Math.round(candidates[i] * 10);
      if (seen[key]) continue;
      seen[key] = true;
      uniq.push(candidates[i]);
    }
    uniq.sort(function (a, b) { return Math.abs(a - parent.x) - Math.abs(b - parent.x); });
    for (let i = 0; i < uniq.length; i++) {
      if (verticalClearNode(uniq[i], y1, y2, nodes, parent.id)) return uniq[i];
    }
    return parent.x;
  }

  function buildLinkPaths(links, nodes) {
    const out = [];
    const byParent = {};
    links.forEach(function (l) {
      const pid = l.parent.id;
      (byParent[pid] || (byParent[pid] = [])).push(l);
    });
    const drops = {};
    function addDrop(child, busY, status) {
      let d = drops[child.id];
      if (!d) {
        d = drops[child.id] = { x: child.x, y: child.y, ys: [], status: status, rank: linkStatusRank(status) };
      }
      d.ys.push(busY);
      const r = linkStatusRank(status);
      if (r < d.rank) { d.rank = r; d.status = status; }
    }
    Object.keys(byParent).forEach(function (pid) {
      const list = byParent[pid];
      const parent = list[0].parent;
      const y1 = parent.y + nodeH(parent);
      const rows = {};
      list.forEach(function (l) {
        const key = Math.round(l.child.y);
        (rows[key] || (rows[key] = [])).push(l);
      });
      const rowList = [];
      let maxBusY = y1;
      let stemStatus = list[0].info.status;
      let stemRank = linkStatusRank(stemStatus);
      Object.keys(rows).forEach(function (key) {
        const group = rows[key];
        const childY = group[0].child.y;
        const busY = Math.min(childY - 6, Math.max(y1 + 18, childY - 20));
        let status = group[0].info.status;
        let rank = linkStatusRank(status);
        for (let i = 1; i < group.length; i++) {
          const r = linkStatusRank(group[i].info.status);
          if (r < rank) { rank = r; status = group[i].info.status; }
        }
        if (busY > maxBusY) maxBusY = busY;
        if (rank < stemRank) { stemRank = rank; stemStatus = status; }
        rowList.push({ group: group, busY: busY, status: status });
      });
      const trunkX = chooseTrunkXNode(parent, y1, maxBusY, nodes);
      if (maxBusY > y1 + 0.5) {
        out.push({
          d: trunkX === parent.x
            ? 'M ' + parent.x + ' ' + y1 + ' V ' + maxBusY
            : 'M ' + parent.x + ' ' + y1 + ' H ' + trunkX + ' V ' + maxBusY,
          status: stemStatus
        });
      }
      rowList.forEach(function (row) {
        const group = row.group;
        const xs = [trunkX];
        group.forEach(function (l) { xs.push(l.child.x); });
        const minX = Math.min.apply(null, xs);
        const maxX = Math.max.apply(null, xs);
        if (maxX - minX > 0.5) {
          out.push({ d: 'M ' + minX + ' ' + row.busY + ' H ' + maxX, status: row.status });
        }
        group.forEach(function (l) { addDrop(l.child, row.busY, l.info.status); });
      });
    });
    Object.keys(drops).forEach(function (cid) {
      const d = drops[cid];
      const startY = Math.min.apply(null, d.ys);
      if (d.y > startY + 0.5) {
        out.push({ d: 'M ' + d.x + ' ' + startY + ' V ' + d.y, status: d.status });
      }
    });
    return out;
  }

  function treeBounds(tree) {
    if (!tree || !tree.nodes.length) return { minX: 0, maxX: 1, minY: 0, maxY: 1, w: 1, h: 1 };
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    let count = 0;
    tree.nodes.forEach(function (n) {
      if (n.kind === 'origin') return;
      const w = nodeW(n), h = nodeH(n);
      minX = Math.min(minX, n.x - w * 0.5);
      maxX = Math.max(maxX, n.x + w * 0.5);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y + h);
      count++;
    });
    if (!count) return { minX: 0, maxX: 1, minY: 0, maxY: 1, w: 1, h: 1 };
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY, w: maxX - minX, h: maxY - minY };
  }

  function autoLayout(tree) {
    if (!tree || !tree.nodes.length) return;
    const map = {};
    tree.nodes.forEach(function (n) { map[n.id] = n; });
    const origin = tree.nodes.filter(function (n) { return n.kind === 'origin'; })[0] || tree.nodes[0];
    const depth = {};
    function depthOf(node, stack) {
      if (!node) return 0;
      if (depth[node.id] !== undefined) return depth[node.id];
      if (stack[node.id]) return 0;
      stack[node.id] = true;
      let d = 0;
      parentsOf(node).forEach(function (pid) {
        const parent = map[pid];
        if (parent && parent.id !== node.id && parent.kind !== 'origin') {
          d = Math.max(d, depthOf(parent, stack) + 1);
        }
      });
      delete stack[node.id];
      depth[node.id] = d;
      return d;
    }
    tree.nodes.forEach(function (n) { if (n.kind !== 'origin') depthOf(n, {}); });
    if (origin) depth[origin.id] = 0;
    const groups = {};
    tree.nodes.forEach(function (n) {
      if (n.kind === 'origin') return;
      const d = Math.max(0, depth[n.id] || 0);
      (groups[d] || (groups[d] = [])).push(n);
    });
    Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) {
      const list = groups[d].sort(function (a, b) {
        return (a.x || 0) - (b.x || 0);
      });
      const gap = 260;
      list.forEach(function (n, i) {
        n.x = Math.round((i - (list.length - 1) * 0.5) * gap);
        n.y = 40 + d * 154;
      });
    });
  }

  function applyView() {
    const tree = activeTree();
    if (!el.world || !tree) return;
    el.world.style.transform = 'translate(' + view.x.toFixed(1) + 'px,' + view.y.toFixed(1) + 'px) scale(' + view.s.toFixed(3) + ')';
    if (el.zoomLabel) el.zoomLabel.textContent = Math.round(view.s * 100) + '%';
    if (el.grid) {
      const big = 80 * view.s, small = 20 * view.s;
      el.grid.style.backgroundSize = big + 'px ' + big + 'px,' + big + 'px ' + big + 'px,' + small + 'px ' + small + 'px,' + small + 'px ' + small + 'px';
      el.grid.style.backgroundPosition = view.x + 'px ' + view.y + 'px';
      el.grid.style.display = showGrid ? 'block' : 'none';
    }
    viewByTree[tree.id] = { x: view.x, y: view.y, s: view.s };
  }

  function fitView() {
    const tree = activeTree();
    if (!tree || !el.stage) return;
    const b = treeBounds(tree);
    const w = el.stage.clientWidth, h = el.stage.clientHeight;
    if (!w || !h) return;
    const sx = (w - 90) / Math.max(80, b.w);
    const sy = (h - 90) / Math.max(80, b.h);
    const s = clamp(Math.min(sx, sy, 1.2), 0.22, 1.2);
    view.s = s;
    view.x = (w - b.w * s) * 0.5 - b.minX * s;
    view.y = (h - b.h * s) * 0.5 - b.minY * s;
    applyView();
  }

  function centerNode(tree, node) {
    if (!tree || !node || !el.stage) return;
    view.s = clamp(view.s || 0.9, 0.5, 1.2);
    view.x = el.stage.clientWidth * 0.5 - node.x * view.s;
    view.y = el.stage.clientHeight * 0.5 - (node.y + nodeH(node) * 0.5) * view.s;
    applyView();
  }

  function s2w(px, py) {
    return { x: (px - view.x) / view.s, y: (py - view.y) / view.s };
  }
  function snapVal(v) {
    return snapOn ? Math.round(v / SNAP) * SNAP : Math.round(v);
  }

  /* ================= 历史 / 保存 ================= */
  function remember() {
    if (!design) return;
    try {
      history.push(JSON.stringify(design));
      if (history.length > 90) history.shift();
      future.length = 0;
    } catch (e) {}
  }

  function beginFieldEdit() {
    if (!fieldHistory) fieldHistory = JSON.stringify(design);
  }

  function commitFieldEdit() {
    if (!fieldHistory) return;
    try {
      const before = fieldHistory;
      fieldHistory = null;
      if (before !== JSON.stringify(design)) {
        history.push(before);
        if (history.length > 90) history.shift();
        future.length = 0;
      }
    } catch (e) { fieldHistory = null; }
  }

  function markDirty() {
    dirty = true;
    updateStatus();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 650);
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      design.updatedAt = Date.now();
      localStorage.setItem(KEY, JSON.stringify(design));
      dirty = false;
      lastSaved = new Date().toLocaleTimeString();
      updateStatus();
    } catch (e) {
      toast('保存失败：浏览器存储不可用', 'warn');
    }
  }

  function undo() {
    if (!history.length) { toast('没有可撤销的操作'); return; }
    try {
      future.push(JSON.stringify(design));
      const raw = JSON.parse(history.pop());
      design = normalizeDesign(raw);
      if (!design.trees.some(function (t) { return t.id === treeId; })) treeId = design.trees[0].id;
      if (selection.nodeId && !nodeById(activeTree(), selection.nodeId)) selection.nodeId = null;
      fieldHistory = null;
      markDirty();
      renderAll();
      toast('已撤销');
    } catch (e) { toast('撤销失败', 'warn'); }
  }

  function redo() {
    if (!future.length) { toast('没有可重做的操作'); return; }
    try {
      history.push(JSON.stringify(design));
      design = normalizeDesign(JSON.parse(future.pop()));
      if (!design.trees.some(function (t) { return t.id === treeId; })) treeId = design.trees[0].id;
      if (selection.nodeId && !nodeById(activeTree(), selection.nodeId)) selection.nodeId = null;
      fieldHistory = null;
      markDirty();
      renderAll();
      toast('已重做');
    } catch (e) { toast('重做失败', 'warn'); }
  }

  /* ================= 状态 / 效果格式 ================= */
  function fmtNum(v) {
    const n = Math.round(v * 100) / 100;
    return String(n);
  }

  function formatValue(value, unit) {
    if (unit === 'pct') return (value > 0 ? '+' : '') + fmtNum(value * 100) + '%';
    if (unit === 'sec') return (value > 0 ? '+' : '') + fmtNum(value) + 's';
    if (unit === 'count' || unit === 'int' || unit === 'flat') return (value > 0 ? '+' : '') + fmtNum(value);
    return fmtNum(value);
  }

  function formatEffect(effect) {
    const def = effectDef(effect.key);
    if (!def) return effect.key + ' ' + fmtNum(effect.value);
    return def.label + ' ' + formatValue(effect.value, def.unit);
  }

  function elementSummary(elements) {
    if (!elements) return '';
    const parts = [];
    (typeof ELEMENTS !== 'undefined' ? ELEMENTS : []).forEach(function (e) {
      if (elements[e.id]) parts.push(e.name + ' ' + elements[e.id]);
    });
    return parts.join(' · ');
  }

  function costText(node) {
    const parts = [];
    if (node.cost && node.cost.data) parts.push(node.cost.data + ' NB');
    const el = elementSummary(node.cost && node.cost.elements);
    if (el) parts.push(el);
    return parts.join(' · ');
  }

  /* ================= AI 任务 JSON ================= */
  function collectTaskRefs(tree, node, unknown) {
    const files = {};
    const fns = {};
    const search = {};
    search[node.id] = true;
    search[tree.masteryId || tree.id] = true;
    const defaults = tree.kind === 'body'
      ? [
          { file: 'js/mastery.js', fn: 'bodyEffect' },
          { file: 'js/store.js', fn: 'maxHp' },
          { file: 'js/game.js', fn: 'update' }
        ]
      : [
          { file: 'js/mastery.js', fn: 'weaponMods' },
          { file: 'js/game.js', fn: 'fire' }
        ];
    function addRef(ref) {
      if (!ref) return;
      if (ref.file) files[ref.file] = true;
      if (ref.fn) fns[ref.fn] = true;
    }
    unknown.forEach(function (e) {
      search[e.key] = true;
      const def = effectDef(e.key);
      if (def && def.codeRefs) def.codeRefs.forEach(addRef);
      else defaults.forEach(addRef);
    });
    if (!unknown.length) defaults.forEach(addRef);
    if (node.kind === 'weapon' && (node.weaponId == null || !WEAPONS[node.weaponId])) {
      files['js/config.js'] = true;
      files['js/items.js'] = true;
      files['js/weaponmodels.js'] = true;
      fns.WEAPONS = true;
      fns.makeWeaponItem = true;
      fns.craftWeapon = true;
      search.WEAPONS = true;
      search.makeWeaponItem = true;
    }
    defaultMessages(tree).forEach(function (m) { search[m] = true; });
    return {
      files: Object.keys(files),
      functions: Object.keys(fns),
      searchKeys: Object.keys(search)
    };
  }

  function taskAcceptance(tree, node, unknown) {
    const list = [];
    if (node.kind === 'weapon' && (node.weaponId == null || !WEAPONS[node.weaponId])) {
      list.push('在 js/config.js 的 WEAPONS 中新增武器定义，并接入 js/items.js 的制造物品与 js/weaponmodels.js 的模型。');
      list.push('在武器箱 / 制造台 / 训练配装中加入该武器后，编辑器重新绑定武器 ID，节点应自动变为已实现。');
    } else if (!unknown.length) {
      list.push('按实现备注补全该节点缺失的代码与数值逻辑。');
      list.push('编辑器重新导入该 JSON 后，节点应自动显示为已实现。');
    } else {
      list.push('效果键在 js/techcatalog.js 中登记；如已实现，将 implemented 设为 true。');
      list.push('在 suggestedFiles / suggestedFunctions 对应逻辑中读取该效果，数值按节点 value 生效。');
      list.push('编辑器重新载入该 JSON 后，节点应自动显示为已实现。');
    }
    list.push('未实现节点在游戏侧按 runtime.unimplemented = "hide" 隐藏，不消耗玩家资源。');
    if (node.kind === 'tech' && node.questReq) {
      const qInfo = questReqInfo(node.questReq);
      list.push('节点激活前需完成前置任务：' + (qInfo.exists ? qInfo.label : node.questReq) + '。');
    }
    return list;
  }

  function defaultMessages(tree) {
    return tree.kind === 'body'
      ? ['bodyEffect', 'bodyDamageMul', 'maxHp', 'maxShield']
      : ['weaponMods', 'weaponMag', 'damageEnemy'];
  }

  function buildAiTasks() {
    const out = [];
    design.trees.forEach(function (tree) {
      tree.nodes.forEach(function (node) {
        const info = nodeImpl(tree, node);
        const needsTask = info.status !== 'done' || info.unknown.length > 0;
        if (!needsTask) return;
        const refs = collectTaskRefs(tree, node, info.unknown);
        const effects = (node.effects || []).map(function (e) {
          const def = effectDef(e.key);
          return {
            key: e.key,
            value: e.value,
            label: def ? def.label : '自定义效果',
            unit: def ? def.unit : '',
            implemented: !!(def && def.implemented)
          };
        });
        const unknownEffects = info.unknown.map(function (e) {
          const def = effectDef(e.key);
          return {
            key: e.key,
            value: e.value,
            label: def ? def.label : '自定义效果',
            unit: def ? def.unit : '',
            reason: def ? '效果键存在但实现标记为未完成' : '效果键不在 js/techcatalog.js 中'
          };
        });
        out.push({
          taskId: tree.id + '/' + node.id,
          treeId: tree.id,
          treeName: tree.name,
          treeKind: tree.kind,
          nodeId: node.id,
          nodeName: node.name,
          nodePath: nodePath(tree, node),
          nodeKind: node.kind,
          resolvedStatus: info.status,
          manualOverride: node.implOverride || 'auto',
          reason: info.reason || '',
          implNote: node.implNote || '',
          aiHint: node.aiHint || '',
          questReq: node.questReq || '',
          questReqLabel: node.questReq ? questReqInfo(node.questReq).label : '',
          parentIds: parentsOf(node).slice(),
          parentNames: parentsOf(node).map(function (pid) {
            const p = nodeById(tree, pid);
            return p ? p.name : pid;
          }),
          parentId: parentsOf(node)[0] || null,
          reqLevel: effectiveReqLevel(tree, node),
          cost: clone(node.cost || { data: 0, elements: {} }),
          effects: effects,
          unknownEffects: unknownEffects,
          suggestedFiles: refs.files,
          suggestedFunctions: refs.functions,
          searchKeys: refs.searchKeys,
          suggestedCommands: refs.searchKeys.slice(0, 8).map(function (k) {
            return 'rg -n "' + k + '" dev_web3d/js';
          }),
          acceptance: taskAcceptance(tree, node, info.unknown)
        });
      });
    });
    return out;
  }

  function buildCodeAnchors() {
    const out = {};
    if (typeof TECH_EFFECT_CATALOG === 'undefined') return out;
    TECH_EFFECT_CATALOG.forEach(function (e) {
      out[e.key] = {
        label: e.label,
        scope: e.scope,
        unit: e.unit,
        implemented: !!e.implemented,
        files: (e.codeRefs || []).map(function (r) { return r.file; }),
        functions: (e.codeRefs || []).map(function (r) { return r.fn; }),
        note: e.note || ''
      };
    });
    return out;
  }

  function buildExport() {
    const out = clone(design);
    out.schema = SCHEMA;
    out.version = VERSION;
    out.revision = REVISION;
    out.name = design.name;
    out.exportedAt = new Date().toISOString();
    out.runtime = { unimplemented: 'hide' };
    const taskList = buildAiTasks();
    const summary = { trees: design.trees.length, nodes: 0, done: 0, partial: 0, todo: 0, questGated: 0, tasks: taskList.length };
    design.trees.forEach(function (tree) {
      tree.nodes.forEach(function (node) {
        summary.nodes++;
        if (node.questReq) summary.questGated++;
        const info = nodeImpl(tree, node);
        summary[info.status] = (summary[info.status] || 0) + 1;
      });
    });
    out.trees.forEach(function (tree) {
      tree.todoCount = countTreeTodo(tree);
    });
    out.implementation = {
      catalogVersion: 1,
      runtimePolicy: 'hide-unimplemented',
      effectCatalog: typeof TECH_EFFECT_CATALOG !== 'undefined' ? TECH_EFFECT_CATALOG : [],
      codeAnchors: buildCodeAnchors(),
      summary: summary,
      instructions: [
        '优先阅读 implementation.tasks；每个 task 已包含树、节点、父节点、效果键、数值、建议文件 / 函数、搜索键与 rg 搜索命令。',
        '若为未知效果键，先在 js/techcatalog.js 注册，再在 js/mastery.js 的 weaponMods / bodyEffect 或对应游戏系统读取。',
        '实现后重新导入该 JSON，节点应自动通过效果目录判定为已实现。',
        '任务门槛 questReq 保存「任务线ID/节点ID」；当前只保留设计数据，运行时接入后应在激活检查中读取任务完成状态。',
        '游戏侧按 runtimePolicy 隐藏未实现节点，避免玩家花费资源后无效。'
      ],
      tasks: taskList
    };
    return out;
  }

  function copyText(text, message) {
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(message || '已复制', 'good'); }
      catch (e) { toast('复制失败，请手动导出 JSON', 'warn'); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(message || '已复制', 'good');
      }).catch(fallback);
    } else {
      fallback();
    }
  }

  /* ================= 渲染：树标签 / 工具 ================= */
  function renderTreeTabs() {
    if (!el.trees) return;
    el.trees.innerHTML = '';
    design.trees.forEach(function (tree) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tt-tree-tab' + (tree.id === treeId ? ' on' : '');
      b.style.setProperty('--tc', tree.color);
      const todo = countTreeTodo(tree);
      const visible = tree.nodes.filter(function (n) { return n.kind !== 'origin'; }).length;
      b.innerHTML = esc(tree.name) +
        '<span class="tt-tab-count">' + visible + '</span>' +
        (todo ? '<span class="tt-tab-count tt-tab-todo">⚠' + todo + '</span>' : '');
      b.addEventListener('click', function () { switchTree(tree.id); });
      el.trees.appendChild(b);
    });
  }

  function toolDisabled(t) {
    const tree = activeTree();
    const node = activeNode();
    if (t.id === 'weapon') return !tree || tree.kind !== 'weapon';
    if (t.id === 'branch') return !tree || tree.kind !== 'body';
    if (t.id === 'delete') return !node || node.kind === 'origin';
    if (t.id === 'child') return !tree;
    return false;
  }

  function renderTools() {
    if (!el.tools) return;
    el.tools.innerHTML = '';
    TOOLS.forEach(function (t) {
      if (t.sep) {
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
            ((t.id === 'snap' && snapOn) || (t.id === 'grid' && showGrid) || (t.id === 'todo' && onlyTodo))) ? ' on' : '') +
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
    note.textContent = tool === 'add' ? '点击画布\n放置节点' : '空格拖拽\n平移画布';
    el.tools.appendChild(note);
    if (el.onlyBtn) el.onlyBtn.classList.toggle('on', onlyTodo);
  }

  function runTool(id) {
    const t = TOOLS.filter(function (x) { return x.id === id; })[0];
    if (!t || toolDisabled(t)) return;
    if (t.kind === 'mode') {
      tool = id;
      updateHint();
      renderTools();
      return;
    }
    if (t.kind === 'toggle') {
      if (id === 'snap') snapOn = !snapOn;
      else if (id === 'grid') showGrid = !showGrid;
      else if (id === 'todo') { onlyTodo = !onlyTodo; renderCanvas(); renderTodoList(); }
      applyView();
      renderTools();
      updateHint();
      return;
    }
    if (id === 'child') addTechNode(activeNode() ? activeNode().id : null);
    else if (id === 'weapon') addWeaponBranch();
    else if (id === 'branch') addBodyBranch();
    else if (id === 'delete') deleteSelectedNode();
    else if (id === 'undo') undo();
    else if (id === 'redo') redo();
    else if (id === 'arrange') arrangeTree();
    else if (id === 'fit') fitView();
    renderTools();
  }

  function updateHint() {
    if (!el.hint) return;
    const t = TOOLS.filter(function (x) { return x.id === tool; })[0];
    el.hint.textContent = t ? t.hint : '';
  }

  /* ================= 渲染：画布 ================= */
  function linkMarkup(tree) {
    const map = {};
    tree.nodes.forEach(function (n) { map[n.id] = n; });
    const links = [];
    tree.nodes.forEach(function (n) {
      if (n.kind === 'origin') return;
      const info = nodeImpl(tree, n);
      parentsOf(n).forEach(function (pid) {
        if (!pid || pid === n.id) return;
        const p = map[pid];
        if (!p || p.kind === 'origin') return;
        links.push({ parent: p, child: n, info: info });
      });
    });
    const visibleNodes = tree.nodes.filter(function (n) { return n.kind !== 'origin'; });
    return buildLinkPaths(links, visibleNodes).map(function (l) {
      return '<path class="tt-link ' + l.status + '" d="' + l.d + '"></path>';
    }).join('');
  }

  function renderLinks(tree) {
    if (!el.links) return;
    el.links.innerHTML = linkMarkup(tree);
  }

  function nodeHtml(tree, node) {
    const info = nodeImpl(tree, node);
    const w = nodeW(node), h = nodeH(node);
    const effects = node.effects || [];
    const questInfo = node.questReq ? questReqInfo(node.questReq) : null;
    const singleFx = effects.length === 1 ? formatEffect(effects[0]) : '';
    const showDesc = !!node.desc && !(node.kind === 'tech' && node.desc === singleFx);
    let fx = '';
    effects.slice(0, 4).forEach(function (e) {
      fx += '<span class="' + (isUnknownEffect(e) ? 'tt-unknown' : '') + '">' + esc(formatEffect(e)) + '</span>';
    });
    if (effects.length > 4) fx += '<span>+' + (effects.length - 4) + '</span>';
    const unknownKeys = info.unknown.map(function (e) { return e.key; }).filter(Boolean);
    const foot = [];
    if (node.kind === 'tech') {
      const req = effectiveReqLevel(tree, node);
      if (req) foot.push('Lv.' + req);
      if (node.cost && node.cost.data) foot.push(node.cost.data + ' NB');
      const elText = elementSummary(node.cost && node.cost.elements);
      if (elText) foot.push(elText);
    } else if (node.kind === 'weapon') {
      foot.push(node.weaponId != null && WEAPONS[node.weaponId] ? WEAPONS[node.weaponId].name : '未绑定武器');
    } else if (node.kind === 'branch') {
      foot.push(node.branchId || '未设置分支 ID');
    } else {
      foot.push('原点');
    }
    const children = childrenOf(tree, node).length;
    if (children) foot.push('子 ' + children);
    const questFoot = questInfo
      ? '<span class="tt-quest-req" title="' + esc('前置任务：' + (questInfo.exists ? questInfo.label : node.questReq)) + '">' +
        esc('任务 ' + (questInfo.exists ? questInfo.nodeTitle : '?')) + '</span>'
      : '';
    const cls = 'tt-node kind-' + node.kind + ' status-' + statusClass(info) +
      (node.id === selection.nodeId ? ' sel' : '') +
      (onlyTodo && info.status === 'done' && !info.unknown.length ? ' dim' : '');
    return '<div class="' + cls + '" data-node-id="' + esc(node.id) + '"' +
      ' style="left:' + node.x + 'px;top:' + node.y + 'px;--nc:' + esc(node.color || tree.color) + '"' +
      ' title="' + esc(node.name + ' · ' + node.id + (questInfo ? ' · 前置任务：' + (questInfo.exists ? questInfo.label : node.questReq) : '')) + '">' +
      '<span class="tt-status-badge">' + statusLabel(info, node) + '</span>' +
      '<span class="tt-kicker">' + esc(node.kicker || (node.kind === 'tech' ? 'TECH NODE' : node.kind.toUpperCase())) +
        (node.initial && node.kind !== 'origin' ? ' · INITIAL' : '') + '</span>' +
      '<span class="tt-name">' + esc(node.name) + '</span>' +
      (showDesc ? '<span class="tt-desc">' + esc(node.desc) + '</span>' : '') +
      (fx ? '<span class="tt-effects">' + fx + '</span>' : '') +
      (unknownKeys.length ? '<span class="tt-unknown">? ' + esc(unknownKeys.join(', ')) + '</span>' : '') +
      '<span class="tt-foot">' + questFoot + foot.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</span>' +
      '<span class="tt-anchor-dot"></span>' +
    '</div>';
  }

  function renderCanvas() {
    const tree = activeTree();
    if (!tree || !el.nodes || !el.world) return;
    const b = treeBounds(tree);
    const worldW = Math.max(1400, b.maxX + 420);
    const worldH = Math.max(900, b.maxY + 420);
    el.world.style.width = worldW + 'px';
    el.world.style.height = worldH + 'px';
    if (el.links) {
      el.links.setAttribute('width', worldW);
      el.links.setAttribute('height', worldH);
      el.links.setAttribute('viewBox', '0 0 ' + worldW + ' ' + worldH);
    }
    const visible = tree.nodes.filter(function (n) { return n.kind !== 'origin'; });
    el.nodes.innerHTML = visible.map(function (n) { return nodeHtml(tree, n); }).join('');
    renderLinks(tree);
    if (el.empty) el.empty.classList.toggle('hidden', visible.length > 0);
    if (!viewByTree[tree.id]) {
      view = { x: 0, y: 0, s: 0.8 };
      applyView();
      fitView();
    } else {
      view = { x: viewByTree[tree.id].x, y: viewByTree[tree.id].y, s: viewByTree[tree.id].s };
      applyView();
    }
  }

  /* ================= 渲染：属性面板 ================= */
  function field(label, body, id) {
    return '<div class="tt-field-row"><label' + (id ? ' for="' + id + '"' : '') + '>' + esc(label) + '</label><div>' + body + '</div></div>';
  }

  function parentOptionsHtml(tree, node, current) {
    const banned = descendantsOf(tree, node);
    const used = parentsOf(node);
    let opts = '<option value="">— 选择 —</option>';
    tree.nodes.forEach(function (n) {
      if (n.id === node.id || banned[n.id]) return;
      const usedElsewhere = used.indexOf(n.id) >= 0 && n.id !== current;
      opts += '<option value="' + esc(n.id) + '"' +
        (usedElsewhere ? ' disabled' : '') +
        (current === n.id ? ' selected' : '') + '>' +
        esc(n.kind === 'origin' ? n.name + ' · 根节点（隐藏 · 不连线）' : n.name + ' · ' + n.id) + '</option>';
    });
    return opts;
  }

  function parentRowsHtml(tree, node) {
    const ps = parentsOf(node);
    let html = '<div class="tt-parent-list">';
    if (!ps.length) html += '<div class="tt-parent-empty">没有父节点</div>';
    ps.forEach(function (pid, i) {
      html += '<div class="tt-parent-item">' +
        '<select data-parent-index="' + i + '">' + parentOptionsHtml(tree, node, pid) + '</select>' +
        '<button type="button" class="tt-parent-del" data-parent-del="' + i + '" title="移除父节点">×</button>' +
      '</div>';
    });
    html += '<button type="button" class="tt-add-parent" data-add-parent>＋ 添加父节点</button></div>';
    return html;
  }

  function prefix(id) { return 'ttF_' + id; }

  function colorSelectHtml(id, current) {
    const list = COLOR_OPTIONS.slice();
    if (current && !list.some(function (c) { return c.value.toLowerCase() === String(current).toLowerCase(); })) {
      list.unshift({ name: '当前颜色', value: current });
    }
    let opts = '';
    list.forEach(function (c) {
      opts += '<option value="' + esc(c.value) + '"' + (String(current).toLowerCase() === c.value.toLowerCase() ? ' selected' : '') + '>' +
        esc(c.name + ' · ' + c.value) + '</option>';
    });
    return '<div class="tt-color-pick"><i style="--c:' + esc(current || '#f0b04c') + '"></i>' +
      '<select id="' + id + '">' + opts + '</select></div>';
  }

  function kickerSelectHtml(id, current) {
    const list = KICKER_OPTIONS.slice();
    if (current && list.indexOf(current) < 0) list.unshift(current);
    let opts = '';
    list.forEach(function (k) {
      opts += '<option value="' + esc(k) + '"' + (current === k ? ' selected' : '') + '>' + esc(k) + '</option>';
    });
    return '<select id="' + id + '">' + opts + '</select>';
  }

  function renderInspector() {
    if (!el.inspector) return;
    const tree = activeTree();
    const node = activeNode();
    if (!tree) {
      el.inspector.innerHTML = '<div class="ed-empty">没有可编辑的科技树。</div>';
      el.selKind.textContent = '设计稿';
      return;
    }
    el.selKind.textContent = node ? ('节点 · ' + node.kind) : '科技树';
    if (!node) {
      const todo = countTreeTodo(tree);
      let html = '<div class="tt-section-title">科技树</div>';
      html += field('名称', '<input id="' + prefix('treeName') + '" type="text" maxlength="32" value="' + esc(tree.name) + '">');
      html += field('类型', '<span class="tt-readonly">' + (tree.kind === 'body' ? '躯体打印机' : '军械库') + ' · ' + esc(tree.kind) + '</span>');
      html += field('颜色', colorSelectHtml(prefix('treeColor'), tree.color));
      html += field('熟练度键', '<input id="' + prefix('treeMastery') + '" type="text" maxlength="32" value="' + esc(tree.masteryId) + '">');
      if (tree.kind === 'weapon') {
        html += field('经验乘算', '<input id="' + prefix('treeXp') + '" type="number" step="0.01" min="0.1" value="' + tree.xpMul + '">');
      }
      html += field('最高等级', '<input id="' + prefix('treeMax') + '" type="number" min="1" max="99" value="' + tree.maxLevel + '">');
      html += field('说明', '<textarea id="' + prefix('treeDesc') + '">' + esc(tree.description) + '</textarea>');
      html += '<div class="ed-meta"><span>节点</span><b>' +
        tree.nodes.filter(function (n) { return n.kind !== 'origin'; }).length + '</b></div>';
      html += '<div class="ed-meta"><span>未实现</span><b style="color:var(--red)">' + todo + '</b></div>';
      html += '<div class="tt-section-title">运行策略</div>';
      html += '<div class="tt-code">未实现节点：游戏内隐藏（不会消耗玩家资源）\n导出字段：runtime.unimplemented = "hide"\n保存后重载游戏页面即可看到已实现节点</div>';
      html += '<div class="tt-section-title">操作</div>';
      html += '<div class="ed-btn-row"><button type="button" class="ed-btn small" id="' + prefix('treeAddChild') + '">＋ 原点下科技</button>' +
        (tree.kind === 'weapon' ? '<button type="button" class="ed-btn small" id="' + prefix('treeAddWeapon') + '">＋ 武器分支</button>' : '') +
        (tree.kind === 'body' ? '<button type="button" class="ed-btn small" id="' + prefix('treeAddBranch') + '">＋ 躯体分支</button>' : '') +
      '</div>';
      html += '<div class="ed-btn-row"><button type="button" class="ed-btn small" id="' + prefix('treeArrange') + '">自动整理</button><button type="button" class="ed-btn small" id="' + prefix('treeFit') + '">适应视图</button></div>';
      el.inspector.innerHTML = html;
      bindTreeInspector(tree);
      return;
    }

    const info = nodeImpl(tree, node);
    let html = '<div class="tt-section-title">节点标识</div>';
    html += '<div class="tt-code">' + esc(node.id) +
      '\nparents: ' + esc(parentsOf(node).join(', ') || '—') + '</div>';
    html += '<div class="tt-section-title">基础</div>';
    html += field('名称', '<input id="' + prefix('nodeName') + '" type="text" maxlength="48" value="' + esc(node.name) + '">');
    html += field('Kicker', kickerSelectHtml(prefix('nodeKicker'), node.kicker));
    html += field('描述', '<textarea id="' + prefix('nodeDesc') + '">' + esc(node.desc) + '</textarea>');
    if (node.kind !== 'origin') {
      html += field('父节点', parentRowsHtml(tree, node));
    }
    html += field('颜色', colorSelectHtml(prefix('nodeColor'), node.color || tree.color));
    if (node.kind === 'weapon') {
      let wopts = '<option value="">— 选择武器 —</option>';
      WEAPONS.forEach(function (w, wi) {
        wopts += '<option value="' + wi + '"' + (node.weaponId === wi ? ' selected' : '') + '>' + esc(w.name + ' · ' + w.tag) + '</option>';
      });
      html += field('武器绑定', '<select id="' + prefix('nodeWeapon') + '">' + wopts + '</select>');
      html += field('芯片槽', '<input id="' + prefix('nodeChipSlots') + '" type="number" min="0" max="3" value="' + (node.chipSlots === undefined ? 3 : node.chipSlots) + '">');
    }
    if (node.kind === 'branch') {
      html += field('分支 ID', '<input id="' + prefix('nodeBranch') + '" type="text" maxlength="48" value="' + esc(node.branchId) + '">');
    }
    if (node.kind !== 'origin') {
      html += '<label class="tt-cb"><input id="' + prefix('nodeInitial') + '" type="checkbox"' + (node.initial ? ' checked' : '') + '> 初始激活（不消耗资源）</label>';
    }

    if (node.kind === 'tech') {
      html += '<div class="tt-section-title">阶段 / 消耗</div>';
      html += '<div class="ed-row2">' + field('阶段', '<input id="' + prefix('nodeStage') + '" type="number" min="1" max="99" value="' + (node.stage || 1) + '">') +
        field('总阶段', '<input id="' + prefix('nodeMaxStage') + '" type="number" min="1" max="99" value="' + (node.maxStage || 4) + '">') + '</div>';
      html += field('熟练度门槛', '<input id="' + prefix('nodeReq') + '" type="number" min="0" max="' + tree.maxLevel + '" value="' + node.reqLevel + '" title="0 = 按阶段自动换算">');
      html += '<div class="tt-code" id="' + prefix('nodeReqAuto') + '">当前阶段：Lv.' + effectiveReqLevel(tree, node) +
        (node.reqLevel > 0 ? '（手动覆盖）' : '（按阶段自动）') + '</div>';
      html += field('数据消耗', '<input id="' + prefix('nodeData') + '" type="number" min="0" step="10" value="' + (node.cost.data || 0) + '">');
      html += '<div class="tt-section-title">元素消耗</div><div class="tt-element-grid">';
      (typeof ELEMENTS !== 'undefined' ? ELEMENTS : []).forEach(function (e) {
        html += '<label style="--ec:' + e.color + '"><i></i>' + esc(e.name) +
          '<input data-el="' + e.id + '" type="number" min="0" value="' + (node.cost.elements[e.id] || 0) + '"></label>';
      });
      html += '</div>';
      html += '<div class="tt-section-title">效果绑定</div>';
      html += '<div class="tt-fx-list" id="' + prefix('fxList') + '">' + effectListHtml(node) + '</div>';
      html += '<button type="button" class="tt-add-fx" id="' + prefix('fxAdd') + '">＋ 添加效果</button>';
      html += '<div class="tt-section-title">任务门槛</div>';
      html += field('前置任务', '<input id="' + prefix('nodeQuestReq') + '" type="text" maxlength="120" list="' + prefix('questList') + '" value="' + esc(node.questReq || '') + '" placeholder="留空 = 无任务要求；格式：任务线ID/节点ID">');
      html += questDatalistHtml();
      html += '<div class="tt-code" id="' + prefix('nodeQuestHint') + '">' + esc(questReqHint(node.questReq)) + '</div>';
    }

    html += '<div class="tt-section-title">实现状态</div>';
    html += '<div class="tt-status-line ' + info.status + '"><b>' + statusLabel(info, node) + '</b><span>' +
      (info.reason ? esc(info.reason) : '自动判定') + '</span><span class="tt-status-note">' + (info.overridden ? '手动覆盖' : '自动') + '</span></div>';
    const unknownKeys = info.unknown.map(function (e) { return e.key; }).filter(Boolean);
    if (unknownKeys.length) html += '<div class="tt-code">未知效果：' + esc(unknownKeys.join(', ')) + '</div>';
    html += field('判定', '<select id="' + prefix('implOverride') + '">' +
      '<option value=""' + (!node.implOverride ? ' selected' : '') + '>自动（按效果目录）</option>' +
      '<option value="done"' + (node.implOverride === 'done' ? ' selected' : '') + '>强制已实现</option>' +
      '<option value="todo"' + (node.implOverride === 'todo' ? ' selected' : '') + '>强制未实现</option>' +
      '</select>');
    html += field('实现备注', '<textarea id="' + prefix('implNote') + '" maxlength="800" placeholder="给程序 / AI 的补充说明">' + esc(node.implNote) + '</textarea>');
    html += field('AI 提示', '<textarea id="' + prefix('aiHint') + '" maxlength="800" placeholder="例如：伤害应加在 fire() 的 dmgMul，不要改 NPC">' + esc(node.aiHint) + '</textarea>');

    html += '<div class="tt-section-title">操作</div>';
    html += '<div class="ed-btn-row"><button type="button" class="ed-btn small" id="' + prefix('nodeAddChild') + '">＋ 子节点</button>' +
      '<button type="button" class="ed-btn small" id="' + prefix('nodeAddSibling') + '">＋ 同级</button>' +
      '<button type="button" class="ed-btn small danger" id="' + prefix('nodeDelete') + '">删除</button></div>';
    el.inspector.innerHTML = html;
    bindNodeInspector(tree, node);
  }

  function effectListHtml(node) {
    const catalog = (typeof TECH_EFFECT_CATALOG !== 'undefined') ? TECH_EFFECT_CATALOG : [];
    let html = '';
    (node.effects || []).forEach(function (e, i) {
      const def = effectDef(e.key);
      const known = !!def;
      const selected = known ? def.key : ((e.custom || e.key) ? '__custom__' : '');
      let opts = '<option value="">— 选择效果 —</option>';
      catalog.forEach(function (c) {
        const tag = c.scope === 'body' ? '[躯体]' : (c.scope === 'weapon' ? '[武器]' : '[通用]');
        opts += '<option value="' + esc(c.key) + '"' + (selected === c.key ? ' selected' : '') + '>' +
          esc(tag + ' ' + c.label + ' · ' + c.key + (c.implemented ? '' : ' [未实现]')) + '</option>';
      });
      opts += '<option value="__custom__"' + (selected === '__custom__' ? ' selected' : '') + '>自定义效果键…</option>';
      html += '<div class="tt-fx-row" data-fx="' + i + '">' +
        '<select data-fx-key>' + opts + '</select>' +
        '<input data-fx-value type="number" step="0.01" value="' + e.value + '" title="效果数值">' +
        '<button type="button" class="tt-fx-del" data-fx-del title="删除效果">×</button>' +
      '</div>';
      if (selected === '__custom__') {
        html += '<div class="tt-fx-row" data-fx-custom-row data-fx-index="' + i + '"><input class="tt-fx-custom" data-fx-custom type="text" maxlength="48" placeholder="自定义效果键，例如 shieldDelay2" value="' + esc(e.key) + '"></div>';
      }
      if (def) {
        const refs = (def.codeRefs || []).map(function (r) { return r.file + ':' + r.fn; }).join(' · ');
        html += '<div class="tt-fx-note">' + esc(def.label) + ' · ' + (def.implemented ? '已实现' : '未实现') +
          ' · ' + esc(def.note || '') + (refs ? ' · ' + esc(refs) : '') + '</div>';
      } else if (e.key) {
        html += '<div class="tt-fx-note" style="color:var(--red)">未在 js/techcatalog.js 中登记 → 自动标记为未实现</div>';
      }
    });
    return html;
  }

  function bindTreeInspector(tree) {
    bindText(prefix('treeName'), function (v) {
      tree.name = String(v).slice(0, 32);
      renderTreeTabs();
    }, { structural: true });
    bindSelect(prefix('treeColor'), function (v) { tree.color = v; });
    bindText(prefix('treeMastery'), function (v) { tree.masteryId = String(v).slice(0, 32); }, {});
    bindText(prefix('treeXp'), function (v) { tree.xpMul = Math.max(0.1, num(v, 1)); }, {});
    bindText(prefix('treeMax'), function (v) { tree.maxLevel = Math.max(1, int(v, 20)); }, {});
    bindText(prefix('treeDesc'), function (v) { tree.description = String(v).slice(0, 240); }, {});
    const addChild = $(prefix('treeAddChild'));
    if (addChild) addChild.addEventListener('click', function () {
      const origin = tree.nodes.filter(function (n) { return n.kind === 'origin'; })[0];
      addTechNode(origin ? origin.id : null);
    });
    const addWeapon = $(prefix('treeAddWeapon'));
    if (addWeapon) addWeapon.addEventListener('click', addWeaponBranch);
    const addBranch = $(prefix('treeAddBranch'));
    if (addBranch) addBranch.addEventListener('click', addBodyBranch);
    const arrange = $(prefix('treeArrange'));
    if (arrange) arrange.addEventListener('click', arrangeTree);
    const fit = $(prefix('treeFit'));
    if (fit) fit.addEventListener('click', fitView);
  }

  function bindNodeInspector(tree, node) {
    bindText(prefix('nodeName'), function (v) { node.name = String(v).slice(0, 48); renderCanvas(); renderTodoList(); }, { structural: true });
    bindSelect(prefix('nodeKicker'), function (v) { node.kicker = v; });
    bindText(prefix('nodeDesc'), function (v) { node.desc = String(v).slice(0, 240); renderCanvas(); }, {});
    bindSelect(prefix('nodeColor'), function (v) { node.color = v; });
    bindParentRows(tree, node);
    bindSelect(prefix('nodeWeapon'), function (v) {
      node.weaponId = v === '' ? null : int(v, -1);
      renderAll();
    });
    bindText(prefix('nodeChipSlots'), function (v) { node.chipSlots = Math.max(0, Math.min(3, int(v, 3))); renderCanvas(); }, {});
    bindText(prefix('nodeBranch'), function (v) { node.branchId = String(v).slice(0, 48); renderCanvas(); }, {});
    bindCheck(prefix('nodeInitial'), function (v) {
      if (v && node.kind === 'tech' && (node.stage > 1 || node.reqLevel > 0 || node.questReq)) {
        toast('有熟练度或任务门槛的科技节点不能初始激活', 'warn');
        node.initial = false;
        const cb = $(prefix('nodeInitial'));
        if (cb) cb.checked = false;
        return;
      }
      node.initial = !!v;
      renderCanvas();
      renderTreeTabs();
    });
    bindText(prefix('nodeStage'), function (v) {
      node.stage = Math.max(1, int(v, 1));
      if (node.kind === 'tech' && (node.stage > 1 || node.reqLevel > 0 || node.questReq)) {
        node.initial = false;
        const cb = $(prefix('nodeInitial'));
        if (cb) cb.checked = false;
      }
      const auto = $(prefix('nodeReqAuto'));
      if (auto) {
        auto.textContent = '当前阶段：Lv.' + effectiveReqLevel(tree, node) +
          (node.reqLevel > 0 ? '（手动覆盖）' : '（按阶段自动）');
      }
      renderCanvas();
    }, {});
    bindText(prefix('nodeMaxStage'), function (v) { node.maxStage = Math.max(1, int(v, 1)); renderCanvas(); }, {});
    bindText(prefix('nodeReq'), function (v) {
      node.reqLevel = Math.max(0, int(v, 0));
      if (node.kind === 'tech' && (node.stage > 1 || node.reqLevel > 0 || node.questReq)) {
        node.initial = false;
        const cb = $(prefix('nodeInitial'));
        if (cb) cb.checked = false;
      }
      const auto = $(prefix('nodeReqAuto'));
      if (auto) {
        auto.textContent = '当前阶段：Lv.' + effectiveReqLevel(tree, node) +
          (node.reqLevel > 0 ? '（手动覆盖）' : '（按阶段自动）');
      }
      renderCanvas();
    }, {});
    bindText(prefix('nodeQuestReq'), function (v) {
      node.questReq = String(v).trim().slice(0, 120);
      if (node.questReq) {
        node.initial = false;
        const cb = $(prefix('nodeInitial'));
        if (cb) cb.checked = false;
      }
      const hint = $(prefix('nodeQuestHint'));
      if (hint) hint.textContent = questReqHint(node.questReq);
      renderCanvas();
    }, { live: true });
    bindText(prefix('nodeData'), function (v) { node.cost.data = Math.max(0, num(v, 0)); renderCanvas(); }, {});
    const elGrid = el.inspector.querySelectorAll('[data-el]');
    for (let i = 0; i < elGrid.length; i++) {
      (function (input) {
        const id = input.getAttribute('data-el');
        bindInputElement(input, function (v) {
          node.cost.elements[id] = Math.max(0, num(v, 0));
          renderCanvas();
          renderTodoList();
          validateAndRender();
        }, false);
      })(elGrid[i]);
    }
    bindEffectRows(node);
    const addFx = $(prefix('fxAdd'));
    if (addFx) addFx.addEventListener('click', function () {
      remember();
      node.effects.push({ key: '', value: 0, custom: false });
      markDirty();
      renderInspector();
      renderCanvas();
      renderTodoList();
      validateAndRender();
    });
    bindSelect(prefix('implOverride'), function (v) {
      node.implOverride = (v === 'done' || v === 'todo') ? v : '';
      renderAll();
    });
    bindText(prefix('implNote'), function (v) { node.implNote = String(v).slice(0, 800); }, {});
    bindText(prefix('aiHint'), function (v) { node.aiHint = String(v).slice(0, 800); }, {});
    const addChild = $(prefix('nodeAddChild'));
    if (addChild) addChild.addEventListener('click', function () { addTechNode(node.id); });
    const addSibling = $(prefix('nodeAddSibling'));
    if (addSibling) addSibling.addEventListener('click', function () { addTechNode(parentsOf(node), node); });
    const del = $(prefix('nodeDelete'));
    if (del) del.addEventListener('click', deleteSelectedNode);
  }

  function bindParentRows(tree, node) {
    const rows = el.inspector.querySelectorAll('[data-parent-index]');
    for (let i = 0; i < rows.length; i++) {
      (function (select) {
        const index = int(select.getAttribute('data-parent-index'), 0);
        select.addEventListener('change', function () {
          remember();
          const value = select.value;
          const list = parentsOf(node).slice();
          if (!value) list.splice(index, 1);
          else list[index] = value;
          node.parents = list.filter(function (pid, k, all) {
            return pid && pid !== node.id && all.indexOf(pid) === k;
          });
          markDirty();
          renderAll();
        });
      })(rows[i]);
    }
    const delButtons = el.inspector.querySelectorAll('[data-parent-del]');
    for (let i = 0; i < delButtons.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          const index = int(btn.getAttribute('data-parent-del'), 0);
          remember();
          const list = parentsOf(node).slice();
          list.splice(index, 1);
          node.parents = list;
          markDirty();
          renderAll();
        });
      })(delButtons[i]);
    }
    const add = el.inspector.querySelector('[data-add-parent]');
    if (add) add.addEventListener('click', function () {
      const banned = descendantsOf(tree, node);
      const used = parentsOf(node);
      const candidate = tree.nodes.filter(function (n) {
        return n.id !== node.id && !banned[n.id] && used.indexOf(n.id) < 0;
      })[0];
      if (!candidate) { toast('没有可添加的父节点'); return; }
      remember();
      node.parents = used.concat(candidate.id);
      markDirty();
      renderAll();
    });
  }

  function bindInputElement(input, apply, structural) {
    if (!input) return;
    input.addEventListener('focus', beginFieldEdit);
    input.addEventListener('input', function () {
      apply(input.value);
      markDirty();
      renderCanvas();
      renderTodoList();
      validateAndRender();
      updateStatus();
    });
    input.addEventListener('change', function () {
      apply(input.value);
      commitFieldEdit();
      if (structural) renderAll();
      else {
        renderTreeTabs();
        renderCanvas();
        renderTodoList();
        validateAndRender();
        updateStatus();
      }
    });
  }

  function bindText(id, apply, opts) {
    const input = $(id);
    if (!input) return;
    opts = opts || {};
    input.addEventListener('focus', beginFieldEdit);
    input.addEventListener('input', function () {
      apply(input.value);
      markDirty();
      if (opts.live) renderCanvas();
      updateStatus();
    });
    input.addEventListener('change', function () {
      apply(input.value);
      commitFieldEdit();
      if (opts.structural) renderAll();
      else {
        renderTreeTabs();
        renderCanvas();
        renderTodoList();
        validateAndRender();
        updateStatus();
      }
    });
  }

  function bindSelect(id, apply) {
    const input = $(id);
    if (!input) return;
    input.addEventListener('change', function () {
      remember();
      apply(input.value);
      markDirty();
      renderAll();
    });
  }

  function bindCheck(id, apply) {
    const input = $(id);
    if (!input) return;
    input.addEventListener('change', function () {
      remember();
      apply(input.checked);
      markDirty();
      renderAll();
    });
  }

  function bindEffectRows(node) {
    const list = $(prefix('fxList'));
    if (!list) return;
    const rows = list.querySelectorAll('[data-fx]');
    for (let i = 0; i < rows.length; i++) {
      (function (row, index) {
        const sel = row.querySelector('[data-fx-key]');
        const val = row.querySelector('[data-fx-value]');
        const del = row.querySelector('[data-fx-del]');
        if (sel) sel.addEventListener('change', function () {
          remember();
          if (sel.value === '__custom__') {
            node.effects[index].key = '';
            node.effects[index].custom = true;
          } else {
            node.effects[index].key = sel.value;
            node.effects[index].custom = false;
          }
          markDirty();
          renderInspector();
          renderCanvas();
          renderTodoList();
          validateAndRender();
        });
        if (val) {
          val.addEventListener('focus', beginFieldEdit);
          val.addEventListener('input', function () {
            node.effects[index].value = num(val.value, 0);
            markDirty();
            renderCanvas();
            renderTodoList();
            validateAndRender();
          });
          val.addEventListener('change', function () { commitFieldEdit(); renderTreeTabs(); renderCanvas(); renderTodoList(); validateAndRender(); updateStatus(); });
        }
        if (del) del.addEventListener('click', function () {
          remember();
          node.effects.splice(index, 1);
          markDirty();
          renderInspector();
          renderCanvas();
          renderTodoList();
          validateAndRender();
        });
      })(rows[i], i);
    }
    const custom = list.querySelector('[data-fx-custom]');
    if (custom) {
      const customRow = custom.closest('[data-fx-custom-row]');
      const target = customRow ? int(customRow.getAttribute('data-fx-index'), 0) : 0;
      custom.addEventListener('focus', beginFieldEdit);
      custom.addEventListener('input', function () {
        if (node.effects[target]) {
          node.effects[target].key = custom.value;
          node.effects[target].custom = true;
        }
        markDirty();
        renderCanvas();
        renderTodoList();
        validateAndRender();
      });
      custom.addEventListener('change', function () {
        commitFieldEdit();
        renderInspector();
        renderCanvas();
        renderTodoList();
        validateAndRender();
      });
    }
  }

  /* ================= 渲染：未实现 / 校验 / 状态 ================= */
  function renderTodoList() {
    if (!el.todoList) return;
    tasks = buildAiTasks();
    if (el.todoCount) el.todoCount.textContent = tasks.length;
    if (el.todoTabCount) el.todoTabCount.textContent = tasks.length;
    el.todoList.innerHTML = '';
    if (!tasks.length) {
      el.todoList.innerHTML = '<div class="tt-todo-empty">✓ 所有科技效果都已实现</div>';
      updateStatus();
      return;
    }
    tasks.forEach(function (t) {
      const r = document.createElement('div');
      r.className = 'tt-todo-row' + (t.resolvedStatus === 'partial' ? ' partial' : '');
      const unknown = t.unknownEffects.map(function (e) { return e.key; }).filter(Boolean);
      const statusZh = t.resolvedStatus === 'partial' ? '部分实现' : (t.resolvedStatus === 'todo' ? '未实现' : '已实现');
      r.innerHTML = '<span class="tt-todo-name">' + esc(t.treeName + ' · ' + t.nodeName) + '</span>' +
        '<span class="tt-todo-meta">' + esc(t.nodeId) + ' · <b>' + statusZh + '</b>' +
          (unknown.length ? ' · ' + esc(unknown.join(', ')) : (t.manualOverride === 'todo' ? ' · 手动标记' : '')) + '</span>' +
        (t.implNote ? '<span class="tt-todo-note">' + esc(t.implNote) + '</span>' : '');
      r.addEventListener('click', function () {
        switchTree(t.treeId);
        selectNode(t.treeId, t.nodeId, true);
        centerNode(activeTree(), nodeById(activeTree(), t.nodeId));
      });
      el.todoList.appendChild(r);
    });
    updateStatus();
  }

  function validate() {
    issues = [];
    const globalIds = {};
    design.trees.forEach(function (tree) {
      const roots = tree.nodes.filter(function (n) { return n.kind === 'origin'; });
      if (roots.length !== 1) {
        issues.push({ level: 'error', treeId: tree.id, nodeId: null, text: '原点数量应为 1，当前 ' + roots.length });
      }
      const branchIds = {};
      const weaponIds = {};
      tree.nodes.forEach(function (n) {
        if (globalIds[n.id]) {
          issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '节点 ID 重复：' + n.id });
        }
        globalIds[n.id] = true;
        if (n.kind === 'origin') return;
        const parentIds = parentsOf(n);
        if (!parentIds.length) {
          issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '缺少父节点' });
        } else {
          parentIds.forEach(function (pid) {
            if (pid === n.id) {
              issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '不能以自己为父节点' });
            } else if (!nodeById(tree, pid)) {
              issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '父节点不存在：' + pid });
            }
          });
        }
        const parentNodes = parentIds.map(function (pid) { return nodeById(tree, pid); }).filter(Boolean);
        if (n.kind === 'weapon') {
          if (n.weaponId == null || !WEAPONS[n.weaponId]) {
            issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '武器分支没有绑定有效武器' });
          } else if (weaponIds[n.weaponId]) {
            issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '同一把武器绑定了多个分支' });
          } else {
            const cls = (typeof Progression !== 'undefined' && Progression.CLASS_BY_ID)
              ? Progression.CLASS_BY_ID[tree.masteryId || tree.id] : null;
            if (cls && cls.weapons && cls.weapons.indexOf(n.weaponId) < 0) {
              issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '武器「' + WEAPONS[n.weaponId].name + '」不属于当前武器系' });
            }
          }
          weaponIds[n.weaponId] = true;
          if (parentNodes.length && !parentNodes.some(function (p) { return p.kind === 'origin'; })) {
            issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '武器分支通常应挂在原点下' });
          }
        }
        if (n.kind === 'branch') {
          if (!n.branchId) issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '躯体分支缺少 branchId' });
          else if (branchIds[n.branchId]) issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '躯体分支 ID 重复：' + n.branchId });
          branchIds[n.branchId] = true;
          if (parentNodes.length && !parentNodes.some(function (p) { return p.kind === 'origin'; })) {
            issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '躯体分支通常应挂在原点下' });
          }
        }
        if (n.kind === 'tech') {
          if (tree.kind !== 'body' && parentNodes.length && parentNodes.every(function (p) { return p.kind === 'origin'; })) {
            issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '科技节点直接挂在原点下，通常应先建立分支' });
          }
          if (!n.effects.length) issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '科技节点没有效果绑定，会被标记未实现' });
          if (effectiveReqLevel(tree, n) > tree.maxLevel) issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '熟练度门槛超过树最高等级' });
          if (n.questReq) {
            const qInfo = questReqInfo(n.questReq);
            if (!qInfo.exists) issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '前置任务不存在于任务线设计：' + n.questReq });
          }
          if (n.cost.data < 0) issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '数据消耗不能为负' });
          if (n.effects.length) {
            const seen = {};
            n.effects.forEach(function (e) {
              if (!e.key) issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '存在空效果键' });
              else {
                if (seen[e.key]) issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '重复效果键：' + e.key });
                seen[e.key] = true;
                const def = effectDef(e.key);
                if (!def) issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '未登记效果键：' + e.key });
                else if (def.scope !== 'both' && def.scope !== tree.kind) {
                  issues.push({ level: 'warn', treeId: tree.id, nodeId: n.id, text: '效果 ' + e.key + ' 适用于 ' + def.scope + '，当前是 ' + tree.kind });
                }
              }
            });
          }
        }
      });
      /* cycle detection：沿父节点方向遍历 */
      const state = {};
      function visitParents(n) {
        if (!n) return;
        if (state[n.id] === 2) return;
        if (state[n.id] === 1) {
          issues.push({ level: 'error', treeId: tree.id, nodeId: n.id, text: '父子关系存在循环' });
          return;
        }
        state[n.id] = 1;
        parentsOf(n).forEach(function (pid) {
          visitParents(nodeById(tree, pid));
        });
        state[n.id] = 2;
      }
      tree.nodes.forEach(function (n) { visitParents(n); });
    });
    return issues;
  }

  function validateAndRender() {
    validate();
    renderIssues();
    updateStatus();
  }

  function renderIssues() {
    if (!el.issues) return;
    el.issues.innerHTML = '';
    if (!issues.length) {
      el.issues.innerHTML = '<div class="ed-ok">校验通过</div>';
      if (el.validState) el.validState.textContent = 'OK';
      return;
    }
    const errors = issues.filter(function (i) { return i.level === 'error'; }).length;
    const warns = issues.filter(function (i) { return i.level === 'warn'; }).length;
    if (el.validState) el.validState.textContent = errors ? (errors + ' 错误') : (warns + ' 警告');
    issues.slice(0, 80).forEach(function (it) {
      const d = document.createElement('div');
      d.className = 'ed-issue ' + it.level;
      d.innerHTML = '<i>' + (it.level === 'error' ? 'ERR' : 'WARN') + '</i><span>' + esc(it.text) + '</span>';
      d.addEventListener('click', function () {
        if (it.treeId) switchTree(it.treeId);
        if (it.nodeId) selectNode(it.treeId, it.nodeId, true);
      });
      el.issues.appendChild(d);
    });
  }

  function updateStatus() {
    const tree = activeTree();
    if (el.statusTree) el.statusTree.textContent = tree ? tree.name : '—';
    if (el.statusCount) {
      const visible = tree ? tree.nodes.filter(function (n) { return n.kind !== 'origin'; }).length : 0;
      el.statusCount.textContent = visible + ' 节点 · ' +
        issues.filter(function (i) { return i.level === 'error'; }).length + ' 错误';
    }
    if (el.statusTodo) el.statusTodo.textContent = tasks.length + ' 未实现';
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
    if (el.todoTabCount) el.todoTabCount.textContent = tasks.length;
  }

  function setSideTab(tab) {
    sideTab = tab === 'todo' ? 'todo' : 'inspect';
    renderSideTabs();
  }

  function renderAll() {
    renderTreeTabs();
    renderCanvas();
    renderInspector();
    renderTodoList();
    validateAndRender();
    renderSideTabs();
    renderTools();
    updateHint();
    updateStatus();
  }

  /* ================= 选择 / 树切换 ================= */
  function switchTree(id) {
    if (!design.trees.some(function (t) { return t.id === id; })) return;
    if (treeId === id) return;
    treeId = id;
    selection = { treeId: id, nodeId: null };
    tool = 'select';
    view = viewByTree[id] ? { x: viewByTree[id].x, y: viewByTree[id].y, s: viewByTree[id].s } : { x: 0, y: 0, s: 0.8 };
    renderAll();
    if (!viewByTree[id]) requestAnimationFrame(fitView);
  }

  function clearNodeSelectionDom() {
    if (!el.nodes) return;
    const sel = el.nodes.querySelectorAll('.tt-node.sel');
    for (let i = 0; i < sel.length; i++) sel[i].classList.remove('sel');
  }

  function selectNode(tid, nid, keepView) {
    const tree = design.trees.filter(function (t) { return t.id === tid; })[0];
    if (!tree) return;
    const node = nodeById(tree, nid);
    if (!node || node.kind === 'origin') return;
    setSideTab('inspect');
    if (tid !== treeId) {
      treeId = tid;
      view = viewByTree[tid] ? { x: viewByTree[tid].x, y: viewByTree[tid].y, s: viewByTree[tid].s } : { x: 0, y: 0, s: 0.8 };
      selection = { treeId: tid, nodeId: nid };
      renderAll();
    } else {
      selection = { treeId: tid, nodeId: nid };
      clearNodeSelectionDom();
      const dom = el.nodes.querySelector('[data-node-id="' + cssEscape(nid) + '"]');
      if (dom) dom.classList.add('sel');
      renderInspector();
      updateStatus();
    }
    if (!keepView) updateHint();
  }

  function selectTreeOnly() {
    selection = { treeId: treeId, nodeId: null };
    clearNodeSelectionDom();
    setSideTab('inspect');
    renderInspector();
    updateStatus();
  }

  function cssEscape(s) {
    if (window.CSS && CSS.escape) return CSS.escape(s);
    return String(s).replace(/["\\]/g, '\\$&');
  }

  /* ================= 编辑操作 ================= */
  function switchToTreeForNode(tree) {
    if (treeId !== tree.id) {
      treeId = tree.id;
      view = viewByTree[tree.id] ? { x: viewByTree[tree.id].x, y: viewByTree[tree.id].y, s: viewByTree[tree.id].s } : { x: 0, y: 0, s: 0.8 };
    }
  }

  function addTechNode(parentIds, afterNode) {
    const tree = activeTree();
    if (!tree) return;
    const origin = tree.nodes.filter(function (n) { return n.kind === 'origin'; })[0];
    let ids = Array.isArray(parentIds) ? parentIds.slice() : (parentIds ? [parentIds] : []);
    ids = ids.filter(function (pid) { return !!nodeById(tree, pid); });
    if (!ids.length && origin) ids = [origin.id];
    const parent = nodeById(tree, ids[0]) || origin;
    remember();
    const siblings = parent ? childrenOf(tree, parent) : [];
    const node = {
      id: (tree.id || 'tree') + '_n' + Date.now().toString(36),
      kind: 'tech',
      name: '新科技',
      kicker: 'STAGE I',
      desc: '',
      parents: ids,
      x: parent ? parent.x + (siblings.length % 2 ? 90 : -90) : 0,
      y: parent ? parent.y + 154 : 40,
      initial: false,
      color: tree.color,
      reqLevel: 0,
      stage: 1,
      maxStage: 4,
      cost: { data: 0, elements: {} },
      effects: [],
      implOverride: '',
      implNote: '',
      aiHint: '',
      questReq: ''
    };
    tree.nodes.push(node);
    selection = { treeId: tree.id, nodeId: node.id };
    setSideTab('inspect');
    markDirty();
    renderAll();
    setTimeout(function () {
      const input = $(prefix('nodeName'));
      if (input) { input.focus(); input.select(); }
    }, 40);
  }

  function addNodeAtWorld(x, y) {
    const tree = activeTree();
    if (!tree) return;
    const origin = tree.nodes.filter(function (n) { return n.kind === 'origin'; })[0];
    const parent = activeNode() || origin;
    remember();
    const node = {
      id: (tree.id || 'tree') + '_n' + Date.now().toString(36),
      kind: 'tech',
      name: '新科技',
      kicker: 'STAGE I',
      desc: '',
      parents: parent ? [parent.id] : [],
      x: snapVal(x),
      y: snapVal(y),
      initial: false,
      color: tree.color,
      reqLevel: 0,
      stage: 1,
      maxStage: 4,
      cost: { data: 0, elements: {} },
      effects: [],
      implOverride: '',
      implNote: '',
      aiHint: '',
      questReq: ''
    };
    tree.nodes.push(node);
    selection = { treeId: tree.id, nodeId: node.id };
    setSideTab('inspect');
    markDirty();
    renderAll();
    setTimeout(function () {
      const input = $(prefix('nodeName'));
      if (input) { input.focus(); input.select(); }
    }, 40);
  }

  function addWeaponBranch() {
    const tree = activeTree();
    if (!tree || tree.kind !== 'weapon') return;
    const origin = tree.nodes.filter(function (n) { return n.kind === 'origin'; })[0];
    if (!origin) { toast('缺少原点', 'warn'); return; }
    const used = {};
    tree.nodes.forEach(function (n) { if (n.kind === 'weapon' && n.weaponId != null) used[n.weaponId] = true; });
    const cls = (typeof Progression !== 'undefined' && Progression.CLASS_BY_ID)
      ? Progression.CLASS_BY_ID[tree.masteryId || tree.id] : null;
    const allowed = cls && cls.weapons ? cls.weapons : WEAPONS.map(function (_, i) { return i; });
    let wi = -1;
    for (let k = 0; k < allowed.length; k++) {
      const i = allowed[k];
      if (!used[i]) { wi = i; break; }
    }
    remember();
    const w = wi >= 0 ? WEAPONS[wi] : null;
    const branches = tree.nodes.filter(function (n) { return n.kind === 'weapon'; });
    const node = {
      id: 'wroot:' + (wi >= 0 ? wi : 'future') + '_' + Date.now().toString(36),
      kind: 'weapon',
      name: w ? w.name : '新武器分支',
      kicker: 'WEAPON BRANCH',
      desc: w ? '已激活 · 可在制造台制造' : '待实现：未来武器分支',
      parents: [origin.id],
      x: origin.x + (branches.length % 2 ? -1 : 1) * (180 + Math.floor(branches.length / 2) * 220),
      y: origin.y + 154,
      initial: true,
      color: w ? w.color : tree.color,
      weaponId: wi >= 0 ? wi : null,
      reqLevel: 0,
      stage: 0,
      maxStage: 0,
      cost: { data: 0, elements: {} },
      effects: [],
      implOverride: '',
      implNote: '',
      aiHint: w ? '' : '该分支尚未绑定代码中的武器，需要新增武器定义 / 制造台条目 / 武器模型后才能实现。',
      questReq: ''
    };
    tree.nodes.push(node);
    selection = { treeId: tree.id, nodeId: node.id };
    setSideTab('inspect');
    markDirty();
    renderAll();
    fitView();
  }

  function addBodyBranch() {
    const tree = activeTree();
    if (!tree || tree.kind !== 'body') return;
    const origin = tree.nodes.filter(function (n) { return n.kind === 'origin'; })[0];
    if (!origin) { toast('缺少原点', 'warn'); return; }
    remember();
    const count = tree.nodes.filter(function (n) { return n.kind === 'branch'; }).length;
    const node = {
      id: 'broot_' + Date.now().toString(36),
      kind: 'branch',
      name: '新躯体分支',
      kicker: 'BODY BRANCH',
      desc: '已激活 · 新的生体改造方向',
      parents: [origin.id],
      x: origin.x + (count - 1) * 140,
      y: origin.y + 154,
      initial: true,
      color: COLORS[count % COLORS.length],
      branchId: 'branch_' + (count + 1),
      reqLevel: 0,
      stage: 0,
      maxStage: 0,
      cost: { data: 0, elements: {} },
      effects: [],
      implOverride: '',
      implNote: '',
      aiHint: '',
      questReq: ''
    };
    tree.nodes.push(node);
    selection = { treeId: tree.id, nodeId: node.id };
    setSideTab('inspect');
    markDirty();
    renderAll();
    fitView();
  }

  function deleteSelectedNode() {
    const tree = activeTree();
    const node = activeNode();
    if (!tree || !node) return;
    if (node.kind === 'origin') { toast('原点不能删除', 'warn'); return; }
    const desc = descendantsOf(tree, node);
    const count = Object.keys(desc).length;
    if (!confirm('删除「' + node.name + '」' + (count ? '及其 ' + count + ' 个子节点' : '') + '？')) return;
    remember();
    const remove = {};
    remove[node.id] = true;
    Object.keys(desc).forEach(function (id) { remove[id] = true; });
    tree.nodes = tree.nodes.filter(function (n) { return !remove[n.id]; });
    const next = nodeById(tree, parentsOf(node)[0]);
    selection = { treeId: tree.id, nodeId: next && next.kind !== 'origin' ? next.id : null };
    markDirty();
    renderAll();
  }

  function arrangeTree() {
    const tree = activeTree();
    if (!tree) return;
    remember();
    autoLayout(tree);
    markDirty();
    renderAll();
    fitView();
  }

  /* ================= 鼠标 / 键盘 ================= */
  function onNodeDown(e, dom) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const tree = activeTree();
    const node = nodeById(tree, dom.getAttribute('data-node-id'));
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    selectNode(treeId, node.id, true);
    if (tool === 'pan' || spaceDown) { startPan(e); return; }
    if (tool === 'add') return;
    drag = {
      type: 'node', node: node, id: e.pointerId,
      sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y,
      historyDone: false
    };
    el.canvas.classList.add('moving-node');
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
  }

  function startPan(e) {
    if (!el.canvas) return;
    drag = { type: 'pan', id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y };
    el.canvas.classList.add('panning');
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
  }

  function onCanvasDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    if (e.button === 1 || spaceDown || tool === 'pan') { e.preventDefault(); startPan(e); return; }
    if (tool === 'add' && e.button === 0) {
      const r = el.canvas.getBoundingClientRect();
      const p = s2w(e.clientX - r.left, e.clientY - r.top);
      addNodeAtWorld(p.x, p.y);
      return;
    }
    if (e.button === 0) {
      const r = el.canvas.getBoundingClientRect();
      const p = s2w(e.clientX - r.left, e.clientY - r.top);
      selectTreeOnly();
      /* 空白左键也允许拖动平移 */
      drag = { type: 'pan', id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
      el.canvas.classList.add('panning');
      window.addEventListener('pointermove', onWindowMove);
      window.addEventListener('pointerup', onWindowUp);
    }
  }

  function onWindowMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.type === 'node') {
      const dx = (e.clientX - drag.sx) / view.s;
      const dy = (e.clientY - drag.sy) / view.s;
      if (!drag.historyDone && (Math.abs(dx) + Math.abs(dy) > 2)) { remember(); drag.historyDone = true; }
      drag.node.x = snapVal(drag.ox + dx);
      drag.node.y = snapVal(drag.oy + dy);
      const dom = el.nodes.querySelector('[data-node-id="' + cssEscape(drag.node.id) + '"]');
      if (dom) { dom.style.left = drag.node.x + 'px'; dom.style.top = drag.node.y + 'px'; }
      renderLinks(activeTree());
      markDirty();
    } else if (drag.type === 'pan') {
      view.x = drag.ox + (e.clientX - drag.sx);
      view.y = drag.oy + (e.clientY - drag.sy);
      if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 2) drag.moved = true;
      applyView();
    }
  }

  function onWindowUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    window.removeEventListener('pointermove', onWindowMove);
    window.removeEventListener('pointerup', onWindowUp);
    const d = drag;
    drag = null;
    if (el.canvas) el.canvas.classList.remove('panning', 'moving-node');
    if (d.type === 'node') {
      markDirty();
      if (d.historyDone) saveNow();
      renderCanvas();
      renderTodoList();
      validateAndRender();
    } else if (d.type === 'pan') {
      applyView();
    }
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
    if (!el.canvas) return;
    const r = el.canvas.getBoundingClientRect();
    const p = s2w(e.clientX - r.left, e.clientY - r.top);
    mouseWorld = p;
    if (el.statusCursor) el.statusCursor.textContent = 'x ' + Math.round(p.x) + ' · y ' + Math.round(p.y);
  }

  function onKeyDown(e) {
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    const editing = tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button';
    if (e.ctrlKey || e.metaKey) {
      if (e.code === 'KeyS') { e.preventDefault(); saveNow(); }
      else if (e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (e.code === 'KeyY') { e.preventDefault(); redo(); }
      return;
    }
    if (editing) return;
    if (e.code === 'Space') { spaceDown = true; e.preventDefault(); return; }
    if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); deleteSelectedNode(); return; }
    if (e.code === 'Escape') {
      e.preventDefault();
      tool = 'select';
      selectTreeOnly();
      renderTools();
      updateHint();
      return;
    }
    if (e.code === 'KeyV') { tool = 'select'; renderTools(); updateHint(); }
    else if (e.code === 'KeyN') { tool = 'add'; renderTools(); updateHint(); }
    else if (e.code === 'KeyC') { addTechNode(activeNode() ? activeNode().id : null); }
    else if (e.code === 'KeyW') { addWeaponBranch(); }
    else if (e.code === 'KeyB') { addBodyBranch(); }
    else if (e.code === 'KeyF') { fitView(); }
    else if (e.code === 'KeyA') { arrangeTree(); }
    else if (e.code === 'KeyS') { snapOn = !snapOn; renderTools(); }
    else if (e.code === 'KeyG') { showGrid = !showGrid; applyView(); renderTools(); }
    else if (e.code === 'KeyU') { onlyTodo = !onlyTodo; renderCanvas(); renderTodoList(); renderTools(); }
  }

  /* ================= 导入 / 导出 / 初始化 ================= */
  function downloadJson() {
    const data = buildExport();
    const text = JSON.stringify(data, null, 2);
    const date = new Date();
    const pad = function (n) { return String(n).padStart(2, '0'); };
    const filename = 'techdesign-' + date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) +
      '-' + pad(date.getHours()) + pad(date.getMinutes()) + '.json';
    if (typeof EditorSave === 'undefined') {
      legacyDownload(filename, text);
      toast('已导出 JSON（含未实现任务）', 'good');
      return;
    }
    EditorSave.save({ dir: 'r2d_techtree', filename: filename, text: text }).then(function (res) {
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
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function importFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const raw = JSON.parse(String(reader.result || '{}'));
        design = normalizeDesign(raw);
        history = [];
        future = [];
        treeId = design.trees[0].id;
        selection = { treeId: treeId, nodeId: null };
        Object.keys(viewByTree).forEach(function (k) { delete viewByTree[k]; });
        if (el.name) el.name.value = design.name;
        saveNow();
        renderAll();
        fitView();
        toast('已导入设计稿', 'good');
      } catch (err) {
        toast('导入失败：' + (err && err.message ? err.message : 'JSON 无效'), 'warn');
      }
    };
    reader.readAsText(file);
  }

  function resetToGame() {
    if (!confirm('恢复为当前游戏内科技树？当前设计稿会被覆盖。')) return;
    try {
      design = seedDesign();
      history = [];
      future = [];
      treeId = design.trees[0].id;
      selection = { treeId: treeId, nodeId: null };
      Object.keys(viewByTree).forEach(function (k) { delete viewByTree[k]; });
      if (el.name) el.name.value = design.name;
      saveNow();
      renderAll();
      fitView();
      toast('已恢复当前游戏科技树', 'good');
    } catch (e) {
      toast('恢复失败：' + (e && e.message ? e.message : '未知错误'), 'warn');
    }
  }

  function bindStatic() {
    el.name.addEventListener('focus', beginFieldEdit);
    el.name.addEventListener('input', function () {
      design.name = String(el.name.value).slice(0, 48);
      markDirty();
    });
    el.name.addEventListener('change', function () { design.name = String(el.name.value).slice(0, 48); commitFieldEdit(); markDirty(); });
    $('ttSave').addEventListener('click', saveNow);
    $('ttImport').addEventListener('click', function () { el.file.click(); });
    $('ttExport').addEventListener('click', downloadJson);
    $('ttCopyAi').addEventListener('click', function () { copyText(JSON.stringify(buildExport(), null, 2), '已复制完整 JSON'); });
    $('ttReset').addEventListener('click', resetToGame);
    $('ttFit').addEventListener('click', fitView);
    $('ttZoomIn').addEventListener('click', function () {
      const r = el.canvas.getBoundingClientRect();
      const mx = r.width * 0.5, my = r.height * 0.5;
      const wx = (mx - view.x) / view.s, wy = (my - view.y) / view.s;
      view.s = clamp(view.s * 1.15, 0.2, 2.4);
      view.x = mx - wx * view.s; view.y = my - wy * view.s; applyView();
    });
    $('ttZoomOut').addEventListener('click', function () {
      const r = el.canvas.getBoundingClientRect();
      const mx = r.width * 0.5, my = r.height * 0.5;
      const wx = (mx - view.x) / view.s, wy = (my - view.y) / view.s;
      view.s = clamp(view.s / 1.15, 0.2, 2.4);
      view.x = mx - wx * view.s; view.y = my - wy * view.s; applyView();
    });
    $('ttOnlyTodo').addEventListener('click', function () {
      onlyTodo = !onlyTodo;
      $('ttOnlyTodo').classList.toggle('on', onlyTodo);
      renderCanvas();
      renderTodoList();
      renderTools();
    });
    $('ttCopyTodo').addEventListener('click', function () {
      copyText(JSON.stringify(buildExport().implementation, null, 2), '已复制未实现任务 JSON');
    });
    $('ttSideToggle').addEventListener('click', function () { $('edApp').classList.toggle('side-open'); });
    for (let i = 0; i < el.sideTabs.length; i++) {
      el.sideTabs[i].addEventListener('click', function () {
        setSideTab(el.sideTabs[i].getAttribute('data-side-tab'));
      });
    }
    el.file.addEventListener('change', function () {
      const f = el.file.files && el.file.files[0];
      importFile(f);
      el.file.value = '';
    });
    el.canvas.addEventListener('pointerdown', onCanvasDown);
    el.canvas.addEventListener('pointermove', onPointerInfo);
    el.canvas.addEventListener('wheel', onWheel, { passive: false });
    el.nodes.addEventListener('pointerdown', function (e) {
      const dom = e.target.closest('.tt-node');
      if (dom) onNodeDown(e, dom);
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', function (e) { if (e.code === 'Space') spaceDown = false; });
    window.addEventListener('pointercancel', onWindowUp);
    window.addEventListener('beforeunload', function () { if (dirty) saveNow(); });
    window.addEventListener('resize', function () { if (el.canvas) applyView(); });
  }

  function init() {
    el.app = $('edApp');
    el.name = $('ttName');
    el.tools = $('ttTools');
    el.trees = $('ttTrees');
    el.stage = $('ttStage');
    el.canvas = $('ttCanvas');
    el.grid = $('ttGrid');
    el.world = $('ttWorld');
    el.links = $('ttLinks');
    el.nodes = $('ttNodes');
    el.empty = $('ttEmpty');
    el.hint = $('ttHint');
    el.zoomLabel = $('ttZoomLabel');
    el.inspector = $('ttInspector');
    el.selKind = $('ttSelKind');
    el.todoCount = $('ttTodoCount');
    el.todoList = $('ttTodoList');
    el.issues = $('ttIssues');
    el.validState = $('ttValidState');
    el.statusTree = $('ttStatusTree');
    el.statusCursor = $('ttStatusCursor');
    el.statusCount = $('ttStatusCount');
    el.statusTodo = $('ttStatusTodo');
    el.statusSaved = $('ttStatusSaved');
    el.toast = $('ttToast');
    el.file = $('ttFile');
    el.onlyBtn = $('ttOnlyTodo');
    el.sideTabs = document.querySelectorAll('[data-side-tab]');
    el.sidePanes = document.querySelectorAll('[data-side-pane]');
    el.todoTabCount = $('ttTodoTabCount');

    if (el.app) el.app.classList.add('tool-select');
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (raw) {
      try {
        const saved = JSON.parse(raw);
        /* 只载入当前修订版；旧设计稿回退到内置当前科技树 */
        design = saved && saved.revision === REVISION ? normalizeDesign(saved) : seedDesign();
      } catch (e) { design = seedDesign(); }
    } else {
      design = seedDesign();
    }
    el.name.value = design.name;
    treeId = design.trees[0].id;
    selection = { treeId: treeId, nodeId: null };
    bindStatic();
    renderAll();
    requestAnimationFrame(fitView);
    if (!raw) saveNow();
  }

  window.addEventListener('DOMContentLoaded', init);

  return {
    init: init,
    exportJson: function () { return buildExport(); },
    get design() { return design; }
  };
})();
