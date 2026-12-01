'use strict';

/* ============================================================
   EOFATA 任务线编辑器
   - 多条任务线；每条任务线是一张节点画布
   - 任务节点支持多个前置节点，可形成分支 / 汇合
   - 每个节点有独立的 AI 描述，并导出 AI 任务 JSON
   - 数据保存在 localStorage，可导入 / 导出
   ============================================================ */

const QuestEditor = (function () {
  const KEY = 'eofata3d.questdesign.v1';
  const SCHEMA = 'eofata3d.questdesign';
  const VERSION = 1;
  const REVISION = '20261201-quest1';
  const SNAP = 20;
  const NODE_W = 260;
  const NODE_H = 118;
  const COLORS = [
    { name: '琥珀', value: '#f0b04c' },
    { name: '冰蓝', value: '#6fd8ef' },
    { name: '珊瑚红', value: '#e2604f' },
    { name: '荧光绿', value: '#5ad46a' },
    { name: '紫罗兰', value: '#b491f0' },
    { name: '旧纸白', value: '#d9d3c6' }
  ];

  const TOOLS = [
    { id: 'select', kind: 'mode', icon: '↖', name: '选择', key: 'V', hint: '选择节点：拖动移动，拖空白平移画布。' },
    { id: 'pan', kind: 'mode', icon: '✋', name: '平移', key: '空格', hint: '拖动画布；也可按住空格拖动。' },
    { id: 'add', kind: 'mode', icon: '＋', name: '放置任务', key: 'N', hint: '点击画布放置任务节点；选中节点时会自动成为前置。' },
    { kind: 'sep' },
    { id: 'child', kind: 'action', icon: '↳', name: '子任务', key: 'C', hint: '在当前任务下追加一个子任务。' },
    { id: 'sibling', kind: 'action', icon: '↔', name: '同级任务', key: 'B', hint: '追加与当前任务同前置的任务。' },
    { id: 'delete', kind: 'action', icon: '✕', name: '删除', key: 'Del', hint: '删除当前任务，保留后继节点并解除前置。' },
    { kind: 'sep' },
    { id: 'undo', kind: 'action', icon: '↶', name: '撤销', key: 'CtrlZ', hint: '撤销上一次编辑。' },
    { id: 'redo', kind: 'action', icon: '↷', name: '重做', key: 'CtrlY', hint: '重做上一次撤销。' },
    { id: 'arrange', kind: 'action', icon: '⌗', name: '整理', key: 'A', hint: '按前置关系自动整理当前任务线。' },
    { id: 'fit', kind: 'action', icon: '⌞', name: '适应', key: 'F', hint: '把当前任务线缩放到窗口。' },
    { kind: 'sep' },
    { id: 'snap', kind: 'toggle', icon: '⊞', name: '吸附', key: 'S', hint: '拖动节点时吸附到 20 像素网格。' },
    { id: 'grid', kind: 'toggle', icon: '▦', name: '网格', key: 'G', hint: '显示 / 隐藏网格。' }
  ];

  const el = {};
  let design = null;
  let lineId = '';
  let selection = { lineId: '', nodeId: null };
  let tool = 'select';
  let sideTab = 'inspect';
  let view = { x: 0, y: 0, s: 0.8 };
  const viewByLine = {};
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
  let issues = [];

  /* ---------------- 小工具 ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { const n = Number(v); return isFinite(n) ? n : (d === undefined ? 0 : d); }
  function int(v, d) { return Math.round(num(v, d || 0)); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid(prefix) {
    return (prefix || 'q') + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e5).toString(36);
  }
  function $(id) { return document.getElementById(id); }
  function prefix(id) { return 'qeF_' + id; }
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
  function colorOptions(current) {
    const list = COLORS.slice();
    if (current && !list.some(function (c) { return c.value.toLowerCase() === String(current).toLowerCase(); })) {
      list.unshift({ name: '当前颜色', value: current });
    }
    return list;
  }
  function colorSelect(id, current) {
    let opts = '';
    colorOptions(current).forEach(function (c) {
      opts += '<option value="' + esc(c.value) + '"' +
        (String(current || '').toLowerCase() === c.value.toLowerCase() ? ' selected' : '') + '>' +
        esc(c.name + ' · ' + c.value) + '</option>';
    });
    return '<div class="tt-color-pick"><i style="--c:' + esc(current || '#f0b04c') + '"></i>' +
      '<select id="' + id + '">' + opts + '</select></div>';
  }
  function field(label, body, id) {
    return '<div class="tt-field-row"><label' + (id ? ' for="' + id + '"' : '') + '>' + esc(label) + '</label><div>' + body + '</div></div>';
  }

  /* ---------------- 默认设计 ---------------- */
  function makeNode(id, title, desc, reward, parents, x, y, aiPrompt) {
    return {
      id: id,
      title: title,
      desc: desc || '',
      reward: reward || 0,
      parents: (parents || []).slice(),
      x: x,
      y: y,
      aiPrompt: aiPrompt || ''
    };
  }

  function sampleDesign() {
    const dicaiAi = '在 js/comms.js 的 NPCS.dicai.tasks 中接入这条任务；按任务线顺序解锁，奖励通过现有任务领取逻辑发放。';
    const lunziAi = '在 js/comms.js 的 NPCS.lunzi.tasks 中接入这条任务；按任务线顺序解锁，奖励通过现有任务领取逻辑发放。';
    const daoyouAi = '在 js/comms.js 的 NPCS.daoyou.tasks 中接入这条任务；按任务线顺序解锁，奖励通过现有任务领取逻辑发放。';
    const laobingAi = '在 js/comms.js 的 NPCS.laobing.tasks 中接入这条任务；按任务线顺序解锁，奖励通过现有任务领取逻辑发放。';
    const ataAi = '在 js/comms.js 的 NPCS.ata.tasks 中接入这条任务；按任务线顺序解锁，奖励通过现有任务领取逻辑发放。';
    return {
      schema: SCHEMA,
      version: VERSION,
      revision: REVISION,
      name: 'EOFATA 任务线设计稿',
      runtime: { attachTo: 'comms' },
      generatedFrom: 'quest_editor',
      generatedAt: new Date().toISOString(),
      questlines: [
        {
          id: 'dicai',
          name: '地才',
          color: '#f0b04c',
          description: '芯片发明家的固定任务线',
          nodes: [
            makeNode('dicai_arm', '旧机械臂里的芯片', '从废弃机械臂的关节控制器里拆一枚还能读写的芯片，别把针脚掰断。', 420, [], 0, 20, dicaiAi + ' 任务目标：取回机械臂控制器里的芯片。'),
            makeNode('dicai_core', '核心芯片取样', '带一枚完好的核心控制芯片回来，我要做稳定性测试。', 320, ['dicai_arm'], 0, 200, dicaiAi + ' 任务目标：取回核心控制芯片。'),
            makeNode('dicai_chip', '芯片校准', '找三块同型号的校准芯片，烧坏的别拿来糊弄我。', 260, ['dicai_core'], 0, 380, dicaiAi + ' 任务目标：收集三块校准芯片。')
          ]
        },
        {
          id: 'lunzi',
          name: '轮子',
          color: '#6fd8ef',
          description: '拾荒者的固定任务线',
          nodes: [
            makeNode('lunzi_route', '踩一条新路线', '替我在东区踩一条能绕开清剿队的小路，别走太宽的大街。', 240, [], 0, 20, lunziAi + ' 任务目标：完成路线踩点。'),
            makeNode('lunzi_supply', '补给单', '把一箱压缩饼干和两罐净水带到联络台，路上别自己先吃了。', 180, ['lunzi_route'], 0, 200, lunziAi + ' 任务目标：交付补给。'),
            makeNode('lunzi_probe', '失踪的探测器', '我的探测器丢在旧地铁口了，帮我捡回来，上面的划痕好认。', 360, ['lunzi_supply'], 0, 380, lunziAi + ' 任务目标：找回探测器。')
          ]
        },
        {
          id: 'daoyou',
          name: '导游',
          color: '#5ad46a',
          description: '地图测绘员的固定任务线',
          nodes: [
            makeNode('daoyou_map_edge', '边界测绘', '去西区断桥附近记录地形，把能走和不能走的边界标在地图上。', 220, [], 0, 20, daoyouAi + ' 任务目标：记录西区断桥附近的可通行边界。'),
            makeNode('daoyou_beacon', '信标复核', '检查三座旧信标是否还亮着，坏掉的做记号，别自己拆。', 260, ['daoyou_map_edge'], 0, 200, daoyouAi + ' 任务目标：复核三座旧信标。'),
            makeNode('daoyou_shortcut', '撤离捷径', '找一条从旧商场到撤离点的捷径，要求能背着货跑通。', 340, ['daoyou_beacon'], 0, 380, daoyouAi + ' 任务目标：找到并跑通一条撤离捷径。')
          ]
        },
        {
          id: 'laobing',
          name: '老兵',
          color: '#e2604f',
          description: '退役教官的枪械与躯体训练任务线',
          nodes: [
            makeNode('laobing_rifle', '枪械保养', '把一支旧步枪拆到零件状态再装回去，少一个销钉都算不合格。', 300, [], 0, 20, laobingAi + ' 任务目标：完成步枪拆装与保养。'),
            makeNode('laobing_body', '躯体耐力测试', '背着标准负重跑完训练路线，中途别把装备扔了。', 360, ['laobing_rifle'], 0, 200, laobingAi + ' 任务目标：完成负重耐力测试。'),
            makeNode('laobing_drill', '实弹校准', '在靶场打出稳定弹着点，顺便记录这把枪的后坐力。', 420, ['laobing_body'], 0, 380, laobingAi + ' 任务目标：完成实弹校准并记录后坐力。')
          ]
        },
        {
          id: 'ata',
          name: 'ATA',
          color: '#b491f0',
          description: 'ATA 的主线任务线',
          nodes: [
            makeNode('ata_signal', '接入旧信号', '在废弃中继站接入 ATA 的旧信道，确认还能收到来自设施深处的广播。', 500, [], 0, 20, ataAi + ' 任务目标：接入旧信道并确认广播。'),
            makeNode('ata_core', '取回设施数据', '进入旧设施取回一块数据核心，不要接入未知终端。', 650, ['ata_signal'], 0, 200, ataAi + ' 任务目标：取回设施数据核心。'),
            makeNode('ata_truth', '继续深入', '沿着 ATA 标记的路线深入封锁区，确认信号源是否仍然存在。', 800, ['ata_core'], 0, 380, ataAi + ' 任务目标：深入封锁区确认信号源。')
          ]
        }
      ]
    };
  }

  /* ---------------- 数据规范化 ---------------- */
  function sanitizeNode(raw, line, index, ids) {
    if (!raw || typeof raw !== 'object') raw = {};
    let id = String(raw.id || '').trim();
    if (!id) id = (line.id || 'quest') + '_n' + (index + 1);
    if (ids[id]) {
      const base = id;
      let k = 2;
      while (ids[base + '_' + k]) k++;
      id = base + '_' + k;
    }
    ids[id] = true;
    return {
      id: id,
      title: String(raw.title || ('任务 ' + (index + 1))).slice(0, 80),
      desc: String(raw.desc || '').slice(0, 500),
      reward: Math.max(0, int(raw.reward, 0)),
      parents: Array.isArray(raw.parents) ? raw.parents.map(String) : (raw.parent ? [String(raw.parent)] : []),
      x: isFinite(Number(raw.x)) ? Number(raw.x) : NaN,
      y: isFinite(Number(raw.y)) ? Number(raw.y) : NaN,
      aiPrompt: String(raw.aiPrompt || '').slice(0, 3000)
    };
  }

  function normalizeDesign(raw) {
    if (raw && raw.design && !raw.questlines) raw = raw.design;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.questlines) || !raw.questlines.length) {
      throw new Error('设计稿缺少 questlines 数组');
    }
    const lineIds = {};
    const out = {
      schema: SCHEMA,
      version: VERSION,
      revision: REVISION,
      name: String(raw.name || '未命名任务线设计稿').slice(0, 48),
      runtime: { attachTo: 'comms' },
      generatedFrom: raw.generatedFrom || 'quest_editor',
      generatedAt: raw.generatedAt || new Date().toISOString(),
      questlines: []
    };
    raw.questlines.forEach(function (line, li) {
      if (!line || typeof line !== 'object') return;
      let id = String(line.id || ('line_' + (li + 1))).trim() || ('line_' + (li + 1));
      if (lineIds[id]) {
        let k = 2;
        while (lineIds[id + '_' + k]) k++;
        id = id + '_' + k;
      }
      lineIds[id] = true;
      const lineOut = {
        id: id,
        name: String(line.name || ('任务线 ' + (li + 1))).slice(0, 32),
        color: String(line.color || COLORS[li % COLORS.length].value),
        description: String(line.description || '').slice(0, 240),
        nodes: []
      };
      const ids = {};
      const list = Array.isArray(line.nodes) ? line.nodes : [];
      list.forEach(function (n, ni) { lineOut.nodes.push(sanitizeNode(n, lineOut, ni, ids)); });
      lineOut.nodes.forEach(function (n) {
        n.parents = n.parents.filter(function (pid) {
          return pid && pid !== n.id && !!ids[pid];
        }).filter(function (pid, i, all) { return all.indexOf(pid) === i; });
      });
      if (lineOut.nodes.some(function (n) { return !isFinite(n.x) || !isFinite(n.y); })) {
        autoLayout(lineOut);
      }
      out.questlines.push(lineOut);
    });
    if (!out.questlines.length) throw new Error('设计稿没有有效任务线');
    return out;
  }

  function autoLayout(line) {
    if (!line || !line.nodes.length) return;
    const map = {};
    line.nodes.forEach(function (n) { map[n.id] = n; });
    const depth = {};
    function depthOf(node, stack) {
      if (!node) return 0;
      if (depth[node.id] !== undefined) return depth[node.id];
      if (stack[node.id]) return 0;
      stack[node.id] = true;
      let d = 0;
      parentsOf(node).forEach(function (pid) {
        const p = map[pid];
        if (p && p.id !== node.id) d = Math.max(d, depthOf(p, stack) + 1);
      });
      delete stack[node.id];
      depth[node.id] = d;
      return d;
    }
    line.nodes.forEach(function (n) { depthOf(n, {}); });
    const groups = {};
    line.nodes.forEach(function (n) {
      const d = Math.max(0, depth[n.id] || 0);
      (groups[d] || (groups[d] = [])).push(n);
    });
    Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) {
      const list = groups[d].sort(function (a, b) { return (a.x || 0) - (b.x || 0); });
      const gap = 300;
      list.forEach(function (n, i) {
        n.x = Math.round((i - (list.length - 1) * 0.5) * gap);
        n.y = 40 + d * 190;
      });
    });
  }

  /* ---------------- 查询 ---------------- */
  function activeLine() {
    if (!design) return null;
    return design.questlines.filter(function (l) { return l.id === lineId; })[0] || design.questlines[0] || null;
  }
  function lineById(id) {
    if (!design) return null;
    return design.questlines.filter(function (l) { return l.id === id; })[0] || null;
  }
  function nodeById(line, id) {
    if (!line) return null;
    return line.nodes.filter(function (n) { return n.id === id; })[0] || null;
  }
  function activeNode() {
    const line = activeLine();
    return line && selection.nodeId ? nodeById(line, selection.nodeId) : null;
  }
  function parentsOf(node) {
    return node && Array.isArray(node.parents) ? node.parents : [];
  }
  function childrenOf(line, node) {
    if (!line || !node) return [];
    return line.nodes.filter(function (n) { return parentsOf(n).indexOf(node.id) >= 0; });
  }
  function descendantsOf(line, node) {
    const out = {};
    if (!line || !node) return out;
    const walk = function (id) {
      line.nodes.forEach(function (n) {
        if (parentsOf(n).indexOf(id) >= 0 && !out[n.id]) { out[n.id] = true; walk(n.id); }
      });
    };
    walk(node.id);
    return out;
  }

  /* ---------------- 历史 / 保存 ---------------- */
  function remember() {
    undoStack.push(clone(design));
    if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0;
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(clone(design));
    if (redoStack.length > 80) redoStack.shift();
    design = undoStack.pop();
    ensureSelection();
    markDirty();
    renderAll();
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(clone(design));
    if (undoStack.length > 80) undoStack.shift();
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
    if (!lineById(lineId)) lineId = design.questlines[0] ? design.questlines[0].id : '';
    const line = activeLine();
    if (selection.nodeId && !nodeById(line, selection.nodeId)) selection.nodeId = null;
    selection.lineId = lineId;
  }

  /* ---------------- AI 任务 ---------------- */
  function buildAiTasks() {
    const tasks = [];
    design.questlines.forEach(function (line) {
      line.nodes.forEach(function (node) {
        const parents = parentsOf(node).map(function (pid) { return nodeById(line, pid); }).filter(Boolean);
        tasks.push({
          taskId: line.id + '/' + node.id,
          questlineId: line.id,
          questlineName: line.name,
          nodeId: node.id,
          title: node.title,
          desc: node.desc,
          reward: node.reward,
          parentIds: parentsOf(node).slice(),
          parentTitles: parents.map(function (p) { return p.title; }),
          aiPrompt: node.aiPrompt || '',
          suggestedFiles: ['js/comms.js', 'js/store.js'],
          suggestedFunctions: ['Comms.init', 'Comms.refresh', 'Store.load', 'Store.save'],
          acceptance: [
            '任务节点按前置关系解锁',
            '奖励数值与设计稿一致',
            'AI 描述中的目标 / 限制条件被实现',
            '不破坏现有联络台与合约逻辑'
          ]
        });
      });
    });
    return tasks;
  }

  function buildExport() {
    const out = clone(design);
    out.schema = SCHEMA;
    out.version = VERSION;
    out.revision = REVISION;
    out.name = design.name;
    out.exportedAt = new Date().toISOString();
    out.runtime = { attachTo: 'comms' };
    const tasks = buildAiTasks();
    out.implementation = {
      target: 'js/comms.js',
      runtime: 'comms',
      tasks: tasks,
      summary: {
        questlines: design.questlines.length,
        nodes: design.questlines.reduce(function (s, l) { return s + l.nodes.length; }, 0),
        tasks: tasks.length,
        withAiPrompt: tasks.filter(function (t) { return t.aiPrompt.trim(); }).length
      }
    };
    return out;
  }

  function copyText(text, okMsg) {
    const done = function () { toast(okMsg || '已复制', 'good'); };
    const fail = function () { toast('复制失败，请手动选择文本', 'warn'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fail);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { fail(); }
      document.body.removeChild(ta);
    }
  }

  function copyAllAi() {
    copyText(JSON.stringify(buildExport().implementation, null, 2), '已复制 AI 任务 JSON');
  }

  function copyNodeAi(node) {
    const task = buildAiTasks().filter(function (t) {
      return t.questlineId === lineId && t.nodeId === node.id;
    })[0];
    if (!task) { toast('找不到该节点的 AI 任务', 'warn'); return; }
    copyText(JSON.stringify(task, null, 2), '已复制该节点的 AI 任务');
  }

  /* ---------------- 校验 ---------------- */
  function validate() {
    issues = [];
    const lineIds = {};
    design.questlines.forEach(function (line) {
      if (lineIds[line.id]) issues.push({ level: 'error', lineId: line.id, nodeId: null, text: '任务线 ID 重复：' + line.id });
      lineIds[line.id] = true;
      if (!line.nodes.length) {
        issues.push({ level: 'warn', lineId: line.id, nodeId: null, text: '任务线没有节点' });
        return;
      }
      const ids = {};
      let starts = 0;
      line.nodes.forEach(function (n) {
        if (ids[n.id]) issues.push({ level: 'error', lineId: line.id, nodeId: n.id, text: '节点 ID 重复：' + n.id });
        ids[n.id] = true;
        if (!n.title.trim()) issues.push({ level: 'warn', lineId: line.id, nodeId: n.id, text: '节点标题为空' });
        if (n.reward < 0) issues.push({ level: 'error', lineId: line.id, nodeId: n.id, text: '奖励不能为负数' });
        if (!n.aiPrompt.trim()) issues.push({ level: 'warn', lineId: line.id, nodeId: n.id, text: '缺少 AI 描述' });
        if (!parentsOf(n).length) starts++;
      });
      if (!starts) issues.push({ level: 'error', lineId: line.id, nodeId: null, text: '没有起始节点（无前置节点）' });
      line.nodes.forEach(function (n) {
        parentsOf(n).forEach(function (pid) {
          if (pid === n.id) issues.push({ level: 'error', lineId: line.id, nodeId: n.id, text: '不能以自己为前置节点' });
          else if (!ids[pid]) issues.push({ level: 'error', lineId: line.id, nodeId: n.id, text: '前置节点不存在：' + pid });
        });
      });
      const state = {};
      function visit(n) {
        if (!n || state[n.id] === 2) return;
        if (state[n.id] === 1) {
          issues.push({ level: 'error', lineId: line.id, nodeId: n.id, text: '任务前置关系存在循环' });
          return;
        }
        state[n.id] = 1;
        parentsOf(n).forEach(function (pid) { visit(nodeById(line, pid)); });
        state[n.id] = 2;
      }
      line.nodes.forEach(visit);
    });
    return issues;
  }

  /* ---------------- 布局 / 画布 ---------------- */
  function nodeW() { return NODE_W; }
  function nodeH() { return NODE_H; }

  function lineBounds(line) {
    if (!line || !line.nodes.length) return { minX: 0, maxX: 1, minY: 0, maxY: 1, w: 1, h: 1 };
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    line.nodes.forEach(function (n) {
      minX = Math.min(minX, n.x - NODE_W * 0.5);
      maxX = Math.max(maxX, n.x + NODE_W * 0.5);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y + NODE_H);
    });
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY, w: maxX - minX, h: maxY - minY };
  }

  function applyView() {
    const line = activeLine();
    if (!el.world || !line) return;
    el.world.style.transform = 'translate(' + view.x.toFixed(1) + 'px,' + view.y.toFixed(1) + 'px) scale(' + view.s.toFixed(3) + ')';
    if (el.zoomLabel) el.zoomLabel.textContent = Math.round(view.s * 100) + '%';
    if (el.grid) {
      const big = 80 * view.s, small = 20 * view.s;
      el.grid.style.backgroundSize = big + 'px ' + big + 'px,' + big + 'px ' + big + 'px,' + small + 'px ' + small + 'px,' + small + 'px ' + small + 'px';
      el.grid.style.backgroundPosition = view.x + 'px ' + view.y + 'px';
      el.grid.style.display = showGrid ? 'block' : 'none';
    }
    viewByLine[line.id] = { x: view.x, y: view.y, s: view.s };
  }

  function fitView() {
    const line = activeLine();
    if (!line || !el.stage) return;
    const b = lineBounds(line);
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

  function screenToWorld(clientX, clientY) {
    if (!el.canvas) return { x: 0, y: 0 };
    const r = el.canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left - view.x) / view.s,
      y: (clientY - r.top - view.y) / view.s
    };
  }

  /* ---------------- 连线 ---------------- */
  function verticalClear(x, y1, y2, nodes, ignoreId) {
    const margin = 14;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.id === ignoreId) continue;
      const top = n.y, bottom = n.y + NODE_H;
      if (bottom <= y1 + 0.5 || top >= y2 - 0.5) continue;
      const left = n.x - NODE_W * 0.5, right = n.x + NODE_W * 0.5;
      if (x > left - margin && x < right + margin) return false;
    }
    return true;
  }

  function chooseTrunkX(parent, y1, y2, nodes) {
    const candidates = [parent.x];
    const centers = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.id === parent.id) continue;
      const top = n.y, bottom = n.y + NODE_H;
      if (bottom <= y1 + 0.5 || top >= y2 - 0.5) continue;
      centers.push(n.x);
      candidates.push(n.x - NODE_W * 0.5 - 14);
      candidates.push(n.x + NODE_W * 0.5 + 14);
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
      if (verticalClear(uniq[i], y1, y2, nodes, parent.id)) return uniq[i];
    }
    return parent.x;
  }

  function buildLinkPaths(line) {
    const links = [];
    line.nodes.forEach(function (child) {
      parentsOf(child).forEach(function (pid) {
        const parent = nodeById(line, pid);
        if (parent) links.push({ parent: parent, child: child });
      });
    });
    const out = [];
    const byParent = {};
    links.forEach(function (l) { (byParent[l.parent.id] || (byParent[l.parent.id] = [])).push(l); });
    const drops = {};
    function addDrop(child, y) {
      let d = drops[child.id];
      if (!d) d = drops[child.id] = { x: child.x, y: child.y, ys: [] };
      d.ys.push(y);
    }
    Object.keys(byParent).forEach(function (pid) {
      const list = byParent[pid];
      const parent = list[0].parent;
      const y1 = parent.y + NODE_H;
      const rows = {};
      list.forEach(function (l) { (rows[Math.round(l.child.y)] || (rows[Math.round(l.child.y)] = [])).push(l); });
      const rowList = [];
      let maxY = y1;
      Object.keys(rows).forEach(function (key) {
        const group = rows[key];
        const childY = group[0].child.y;
        const busY = Math.min(childY - 6, Math.max(y1 + 18, childY - 20));
        if (busY > maxY) maxY = busY;
        rowList.push({ group: group, busY: busY });
      });
      const trunkX = chooseTrunkX(parent, y1, maxY, line.nodes);
      if (maxY > y1 + 0.5) {
        out.push({
          d: trunkX === parent.x
            ? 'M ' + parent.x + ' ' + y1 + ' V ' + maxY
            : 'M ' + parent.x + ' ' + y1 + ' H ' + trunkX + ' V ' + maxY
        });
      }
      rowList.forEach(function (row) {
        const xs = [trunkX];
        row.group.forEach(function (l) { xs.push(l.child.x); });
        const minX = Math.min.apply(null, xs);
        const maxX = Math.max.apply(null, xs);
        if (maxX - minX > 0.5) out.push({ d: 'M ' + minX + ' ' + row.busY + ' H ' + maxX });
        row.group.forEach(function (l) { addDrop(l.child, row.busY); });
      });
    });
    Object.keys(drops).forEach(function (cid) {
      const d = drops[cid];
      const startY = Math.min.apply(null, d.ys);
      if (d.y > startY + 0.5) out.push({ d: 'M ' + d.x + ' ' + startY + ' V ' + d.y });
    });
    return out;
  }

  function linkMarkup(line) {
    return buildLinkPaths(line).map(function (p) {
      return '<path class="tt-link quest-link" d="' + p.d + '"></path>';
    }).join('');
  }

  /* ---------------- 渲染：树标签 / 工具 ---------------- */
  function renderLines() {
    if (!el.lines) return;
    el.lines.innerHTML = '';
    design.questlines.forEach(function (line) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tt-tree-tab' + (line.id === lineId ? ' on' : '');
      b.style.setProperty('--tc', line.color);
      b.innerHTML = esc(line.name) + '<span class="tt-tab-count">' + line.nodes.length + '</span>';
      b.addEventListener('click', function () { switchLine(line.id); });
      el.lines.appendChild(b);
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'tt-tree-tab qe-add-line';
    add.innerHTML = '＋ 任务线';
    add.addEventListener('click', addLine);
    el.lines.appendChild(add);
  }

  function toolDisabled(t) {
    const node = activeNode();
    if (t.id === 'child' || t.id === 'sibling' || t.id === 'delete') return !node;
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
    note.textContent = tool === 'add' ? '点击画布\n放置任务' : '空格拖拽\n平移画布';
    el.tools.appendChild(note);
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
      applyView();
      renderTools();
      updateHint();
      return;
    }
    if (id === 'child') addNode(activeNode() ? [activeNode().id] : []);
    else if (id === 'sibling') addNode(activeNode() ? parentsOf(activeNode()).slice() : []);
    else if (id === 'delete') deleteSelectedNode();
    else if (id === 'undo') undo();
    else if (id === 'redo') redo();
    else if (id === 'arrange') arrangeLine();
    else if (id === 'fit') fitView();
    renderTools();
  }

  function updateHint() {
    if (!el.hint) return;
    const t = TOOLS.filter(function (x) { return x.id === tool; })[0];
    el.hint.textContent = t ? t.hint : '';
  }

  /* ---------------- 渲染：节点 / 画布 ---------------- */
  function nodeHtml(line, node) {
    const ai = (node.aiPrompt || '').trim();
    const parents = parentsOf(node).length;
    const sel = node.id === selection.nodeId ? ' sel' : '';
    return '<div class="tt-node quest-node' + sel + '" data-node-id="' + esc(node.id) + '"' +
      ' style="left:' + node.x + 'px;top:' + node.y + 'px;--nc:' + esc(line.color) + '"' +
      ' title="' + esc(node.title + ' · ' + node.id) + '">' +
      '<span class="tt-status-badge">任务</span>' +
      '<span class="tt-kicker">QUEST NODE</span>' +
      '<span class="tt-name">' + esc(node.title) + '</span>' +
      '<span class="tt-desc">' + esc(node.desc || '（还没有描述）') + '</span>' +
      '<span class="tt-foot">' +
        '<span>+' + esc(node.reward) + ' NB</span>' +
        '<span>前置 ' + parents + '</span>' +
        '<span class="qe-ai-tag' + (ai ? '' : ' empty') + '">' + (ai ? 'AI ✓' : 'AI —') + '</span>' +
      '</span>' +
      '<span class="tt-anchor-dot"></span>' +
    '</div>';
  }

  function renderCanvas() {
    const line = activeLine();
    if (!line || !el.nodes || !el.world) return;
    const b = lineBounds(line);
    const worldW = Math.max(1400, b.maxX + 420);
    const worldH = Math.max(900, b.maxY + 420);
    el.world.style.width = worldW + 'px';
    el.world.style.height = worldH + 'px';
    if (el.links) {
      el.links.setAttribute('width', worldW);
      el.links.setAttribute('height', worldH);
      el.links.setAttribute('viewBox', '0 0 ' + worldW + ' ' + worldH);
      el.links.innerHTML = linkMarkup(line);
    }
    el.nodes.innerHTML = line.nodes.map(function (n) { return nodeHtml(line, n); }).join('');
    if (el.empty) el.empty.classList.toggle('hidden', line.nodes.length > 0);
    if (!viewByLine[line.id]) {
      view = { x: 0, y: 0, s: 0.8 };
      applyView();
      fitView();
    } else {
      view = { x: viewByLine[line.id].x, y: viewByLine[line.id].y, s: viewByLine[line.id].s };
      applyView();
    }
  }

  function renderLinksOnly() {
    const line = activeLine();
    if (!line || !el.links) return;
    el.links.innerHTML = linkMarkup(line);
  }

  /* ---------------- 渲染：属性 ---------------- */
  function parentOptions(line, node, current) {
    const banned = descendantsOf(line, node);
    const used = parentsOf(node);
    let opts = '<option value="">— 选择 —</option>';
    line.nodes.forEach(function (n) {
      if (n.id === node.id || banned[n.id]) return;
      const usedElsewhere = used.indexOf(n.id) >= 0 && n.id !== current;
      opts += '<option value="' + esc(n.id) + '"' +
        (usedElsewhere ? ' disabled' : '') +
        (current === n.id ? ' selected' : '') + '>' +
        esc(n.title + ' · ' + n.id) + '</option>';
    });
    return opts;
  }

  function parentRows(line, node) {
    const ps = parentsOf(node);
    let html = '<div class="tt-parent-list">';
    if (!ps.length) html += '<div class="tt-parent-empty">没有前置（起始任务）</div>';
    ps.forEach(function (pid, i) {
      html += '<div class="tt-parent-item">' +
        '<select data-parent-index="' + i + '">' + parentOptions(line, node, pid) + '</select>' +
        '<button type="button" class="tt-parent-del" data-parent-del="' + i + '" title="移除前置">×</button>' +
      '</div>';
    });
    html += '<button type="button" class="tt-add-parent" data-add-parent>＋ 添加前置</button></div>';
    return html;
  }

  function renderInspector() {
    if (!el.inspector) return;
    const line = activeLine();
    const node = activeNode();
    if (!line) {
      el.inspector.innerHTML = '<div class="ed-empty">没有可编辑的任务线。</div>';
      el.selKind.textContent = '设计稿';
      return;
    }
    el.selKind.textContent = node ? '任务节点' : '任务线';
    if (!node) {
      const aiCount = line.nodes.filter(function (n) { return n.aiPrompt.trim(); }).length;
      let html = '<div class="tt-section-title">任务线</div>';
      html += field('名称', '<input id="' + prefix('lineName') + '" type="text" maxlength="32" value="' + esc(line.name) + '">');
      html += field('颜色', colorSelect(prefix('lineColor'), line.color));
      html += field('说明', '<textarea id="' + prefix('lineDesc') + '">' + esc(line.description) + '</textarea>');
      html += '<div class="ed-meta"><span>节点</span><b>' + line.nodes.length + '</b></div>';
      html += '<div class="ed-meta"><span>AI 描述</span><b>' + aiCount + ' / ' + line.nodes.length + '</b></div>';
      html += '<div class="ed-meta"><span>任务线 ID</span><b>' + esc(line.id) + '</b></div>';
      html += '<div class="tt-section-title">操作</div>';
      html += '<div class="qe-questline-actions">' +
        '<button type="button" class="ed-btn small" id="' + prefix('addStart') + '">＋ 起始任务</button>' +
        '<button type="button" class="ed-btn small danger" id="' + prefix('delLine') + '">删除任务线</button>' +
      '</div>';
      el.inspector.innerHTML = html;
      bindText(prefix('lineName'), function (v) { line.name = String(v).slice(0, 32); renderLines(); updateStatus(); }, {});
      bindSelect(prefix('lineColor'), function (v) { line.color = v; renderCanvas(); renderLines(); });
      bindText(prefix('lineDesc'), function (v) { line.description = String(v).slice(0, 240); }, {});
      const addStart = $(prefix('addStart'));
      if (addStart) addStart.addEventListener('click', function () { addNode([]); });
      const delLine = $(prefix('delLine'));
      if (delLine) delLine.addEventListener('click', deleteLine);
      return;
    }

    const parents = parentsOf(node);
    let html = '<div class="tt-section-title">任务节点</div>';
    html += '<div class="tt-code">' + esc(node.id) + '\n前置：' + esc(parents.join(', ') || '—') + '</div>';
    html += field('标题', '<input id="' + prefix('nodeTitle') + '" type="text" maxlength="80" value="' + esc(node.title) + '">');
    html += field('描述', '<textarea id="' + prefix('nodeDesc') + '" maxlength="500">' + esc(node.desc) + '</textarea>');
    html += field('奖励 NB', '<input id="' + prefix('nodeReward') + '" type="number" min="0" step="10" value="' + node.reward + '">');
    html += field('前置任务', parentRows(line, node));

    html += '<div class="tt-section-title">AI 描述</div>';
    html += '<div class="qe-ai-note">这里写给 AI / 开发看的实现说明，不会显示在游戏内任务描述中。建议写清目标、限制、接入文件与验收条件。</div>';
    html += '<div class="qe-ai-editor">' +
      '<textarea id="' + prefix('aiPrompt') + '" maxlength="3000" placeholder="例如：在 js/comms.js 中为地才任务线增加前置检查；完成条件为带回机械臂，奖励 420 NB；不要改动随机合约。">' + esc(node.aiPrompt) + '</textarea>' +
    '</div>';
    html += '<div class="qe-questline-actions">' +
      '<button type="button" class="ed-btn small" id="' + prefix('copyNodeAi') + '">复制节点 AI 任务</button>' +
    '</div>';

    html += '<div class="tt-section-title">操作</div>';
    html += '<div class="ed-btn-row">' +
      '<button type="button" class="ed-btn small" id="' + prefix('addChild') + '">＋ 子任务</button>' +
      '<button type="button" class="ed-btn small" id="' + prefix('addSibling') + '">＋ 同级</button>' +
      '<button type="button" class="ed-btn small danger" id="' + prefix('delNode') + '">删除</button>' +
    '</div>';
    el.inspector.innerHTML = html;

    bindText(prefix('nodeTitle'), function (v) { node.title = String(v).slice(0, 80); renderCanvas(); renderAiTasks(); updateStatus(); }, {});
    bindText(prefix('nodeDesc'), function (v) { node.desc = String(v).slice(0, 500); renderCanvas(); }, {});
    bindText(prefix('nodeReward'), function (v) { node.reward = Math.max(0, int(v, 0)); renderCanvas(); }, {});
    bindParentRows(line, node);
    bindText(prefix('aiPrompt'), function (v) { node.aiPrompt = String(v).slice(0, 3000); renderCanvas(); renderAiTasks(); updateStatus(); }, {});
    const copyBtn = $(prefix('copyNodeAi'));
    if (copyBtn) copyBtn.addEventListener('click', function () { copyNodeAi(node); });
    const addChild = $(prefix('addChild'));
    if (addChild) addChild.addEventListener('click', function () { addNode([node.id]); });
    const addSibling = $(prefix('addSibling'));
    if (addSibling) addSibling.addEventListener('click', function () { addNode(parentsOf(node).slice()); });
    const delNode = $(prefix('delNode'));
    if (delNode) delNode.addEventListener('click', deleteSelectedNode);
  }

  function bindText(id, fn, opts) {
    const input = $(id);
    if (!input) return;
    let remembered = false;
    input.addEventListener('focus', function () {
      if (!remembered) { remember(); remembered = true; }
    });
    input.addEventListener('input', function () {
      fn(input.value);
      markDirty();
      if (opts && opts.renderAll) renderAll();
    });
    input.addEventListener('blur', function () { remembered = false; saveNow(); });
  }

  function bindSelect(id, fn) {
    const input = $(id);
    if (!input) return;
    input.addEventListener('change', function () {
      remember();
      fn(input.value);
      markDirty();
    });
  }

  function bindParentRows(line, node) {
    const rows = el.inspector.querySelectorAll('[data-parent-index]');
    for (let i = 0; i < rows.length; i++) {
      (function (select) {
        const index = int(select.getAttribute('data-parent-index'), 0);
        select.addEventListener('change', function () {
          remember();
          const list = parentsOf(node).slice();
          if (!select.value) list.splice(index, 1);
          else list[index] = select.value;
          node.parents = list.filter(function (pid, k, all) {
            return pid && pid !== node.id && all.indexOf(pid) === k;
          });
          markDirty();
          renderAll();
        });
      })(rows[i]);
    }
    const dels = el.inspector.querySelectorAll('[data-parent-del]');
    for (let i = 0; i < dels.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          remember();
          const list = parentsOf(node).slice();
          list.splice(int(btn.getAttribute('data-parent-del'), 0), 1);
          node.parents = list;
          markDirty();
          renderAll();
        });
      })(dels[i]);
    }
    const add = el.inspector.querySelector('[data-add-parent]');
    if (add) add.addEventListener('click', function () {
      const banned = descendantsOf(line, node);
      const used = parentsOf(node);
      const candidate = line.nodes.filter(function (n) {
        return n.id !== node.id && !banned[n.id] && used.indexOf(n.id) < 0;
      })[0];
      if (!candidate) { toast('没有可添加的前置节点', 'warn'); return; }
      remember();
      node.parents = used.concat([candidate.id]);
      markDirty();
      renderAll();
    });
  }

  /* ---------------- 渲染：AI 任务 / 校验 / 状态 ---------------- */
  function renderAiTasks() {
    const tasks = buildAiTasks();
    if (el.aiCount) el.aiCount.textContent = tasks.length;
    if (el.aiTasks) el.aiTasks.textContent = tasks.length;
    if (el.statusAi) {
      const filled = tasks.filter(function (t) { return t.aiPrompt.trim(); }).length;
      el.statusAi.textContent = 'AI ' + filled + ' / ' + tasks.length;
    }
    if (!el.taskList) return;
    el.taskList.innerHTML = '';
    tasks.forEach(function (task) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'qe-task-card' +
        (selection.nodeId === task.nodeId && selection.lineId === task.questlineId ? ' sel' : '');
      const prompt = task.aiPrompt.trim();
      card.innerHTML =
        '<div class="qe-task-top"><b>' + esc(task.title) + '</b><em>+' + esc(task.reward) + ' NB</em></div>' +
        '<div class="qe-task-line">' + esc(task.questlineName) + ' · ' + esc(task.nodeId) + '</div>' +
        '<div class="qe-task-prompt' + (prompt ? '' : ' empty') + '">' +
          esc(prompt || '缺少 AI 描述') + '</div>';
      card.addEventListener('click', function () { selectNode(task.questlineId, task.nodeId); });
      el.taskList.appendChild(card);
    });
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
    issues.slice(0, 100).forEach(function (it) {
      const d = document.createElement('div');
      d.className = 'ed-issue ' + it.level;
      d.innerHTML = '<i>' + (it.level === 'error' ? 'ERR' : 'WARN') + '</i><span>' + esc(it.text) + '</span>';
      d.addEventListener('click', function () {
        if (it.lineId) switchLine(it.lineId);
        if (it.nodeId) selectNode(it.lineId, it.nodeId);
      });
      el.issues.appendChild(d);
    });
  }

  function updateStatus() {
    const line = activeLine();
    if (el.statusLine) el.statusLine.textContent = line ? line.name : '—';
    if (el.statusCount) el.statusCount.textContent = line ? (line.nodes.length + ' 节点') : '0 节点';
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
    renderLines();
    renderCanvas();
    renderInspector();
    renderAiTasks();
    validate();
    renderIssues();
    renderTools();
    renderSideTabs();
    updateHint();
    updateStatus();
  }

  /* ---------------- 选择 / 切换 ---------------- */
  function switchLine(id) {
    if (!lineById(id)) return;
    if (lineId === id) return;
    lineId = id;
    selection = { lineId: id, nodeId: null };
    tool = 'select';
    view = viewByLine[id] ? { x: viewByLine[id].x, y: viewByLine[id].y, s: viewByLine[id].s } : { x: 0, y: 0, s: 0.8 };
    renderAll();
    if (!viewByLine[id]) requestAnimationFrame(fitView);
  }

  function selectNode(id, nid) {
    const line = lineById(id);
    if (!line) return;
    const node = nodeById(line, nid);
    if (!node) return;
    sideTab = 'inspect';
    if (lineId !== id) {
      lineId = id;
      view = viewByLine[id] ? { x: viewByLine[id].x, y: viewByLine[id].y, s: viewByLine[id].s } : { x: 0, y: 0, s: 0.8 };
      selection = { lineId: id, nodeId: nid };
      renderAll();
    } else {
      selection = { lineId: id, nodeId: nid };
      renderCanvas();
      renderInspector();
      renderAiTasks();
      renderSideTabs();
      updateStatus();
    }
  }

  function selectLineOnly() {
    selection = { lineId: lineId, nodeId: null };
    sideTab = 'inspect';
    renderCanvas();
    renderInspector();
    renderAiTasks();
    renderSideTabs();
    updateStatus();
  }

  /* ---------------- 编辑操作 ---------------- */
  function addLine() {
    remember();
    const id = uid('line');
    const line = {
      id: id,
      name: '新任务线',
      color: COLORS[design.questlines.length % COLORS.length].value,
      description: '',
      nodes: []
    };
    line.nodes.push(makeNode(id + '_start', '新任务', '', 100, [], 0, 20, ''));
    design.questlines.push(line);
    lineId = id;
    selection = { lineId: id, nodeId: line.nodes[0].id };
    markDirty();
    renderAll();
    requestAnimationFrame(fitView);
    toast('已新建任务线', 'good');
  }

  function deleteLine() {
    const line = activeLine();
    if (!line) return;
    if (!confirm('删除任务线「' + line.name + '」及其所有节点？')) return;
    remember();
    design.questlines = design.questlines.filter(function (l) { return l.id !== line.id; });
    if (!design.questlines.length) {
      design.questlines.push({
        id: uid('line'), name: '新任务线', color: COLORS[0].value,
        description: '', nodes: [makeNode('', '新任务', '', 100, [], 0, 20, '')]
      });
      design.questlines[0].nodes[0].id = design.questlines[0].id + '_start';
    }
    lineId = design.questlines[0].id;
    selection = { lineId: lineId, nodeId: null };
    markDirty();
    renderAll();
    requestAnimationFrame(fitView);
  }

  function addNode(parentIds) {
    const line = activeLine();
    if (!line) return;
    const ids = (Array.isArray(parentIds) ? parentIds : (parentIds ? [parentIds] : []))
      .filter(function (pid) { return !!nodeById(line, pid); });
    const parent = ids.length ? nodeById(line, ids[0]) : null;
    remember();
    const siblings = parent ? childrenOf(line, parent) : line.nodes.filter(function (n) { return !parentsOf(n).length; });
    const node = makeNode(
      uid('quest'), '新任务', '', 100, ids,
      parent ? parent.x + ((siblings.length % 2) ? 170 : -170) : 0,
      parent ? parent.y + 190 : 20,
      ''
    );
    line.nodes.push(node);
    selection = { lineId: lineId, nodeId: node.id };
    sideTab = 'inspect';
    markDirty();
    renderAll();
    setTimeout(function () {
      const input = $(prefix('nodeTitle'));
      if (input) { input.focus(); input.select(); }
    }, 40);
  }

  function addNodeAtWorld(x, y) {
    const line = activeLine();
    if (!line) return;
    const parent = activeNode();
    remember();
    const node = makeNode(uid('quest'), '新任务', '', 100, parent ? [parent.id] : [],
      snapOn ? Math.round(x / SNAP) * SNAP : x,
      snapOn ? Math.round(y / SNAP) * SNAP : y, '');
    line.nodes.push(node);
    selection = { lineId: lineId, nodeId: node.id };
    sideTab = 'inspect';
    markDirty();
    renderAll();
    setTimeout(function () {
      const input = $(prefix('nodeTitle'));
      if (input) { input.focus(); input.select(); }
    }, 40);
  }

  function deleteSelectedNode() {
    const line = activeLine();
    const node = activeNode();
    if (!line || !node) return;
    const children = childrenOf(line, node).length;
    if (!confirm('删除任务「' + node.title + '」？' + (children ? '\n它的 ' + children + ' 个后继任务会保留，并移除这个前置。' : ''))) return;
    remember();
    line.nodes = line.nodes.filter(function (n) { return n.id !== node.id; });
    line.nodes.forEach(function (n) {
      n.parents = parentsOf(n).filter(function (pid) { return pid !== node.id; });
    });
    selection = { lineId: lineId, nodeId: null };
    markDirty();
    renderAll();
  }

  function arrangeLine() {
    const line = activeLine();
    if (!line) return;
    remember();
    autoLayout(line);
    markDirty();
    renderAll();
    fitView();
  }

  /* ---------------- 鼠标 / 键盘 ---------------- */
  function onNodeDown(e, dom) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const line = activeLine();
    const node = nodeById(line, dom.getAttribute('data-node-id'));
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    selectNode(lineId, node.id);
    if (tool === 'pan' || spaceDown) { startPan(e); return; }
    if (tool === 'add') return;
    drag = {
      type: 'node', node: node, dom: dom, id: e.pointerId,
      sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y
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
      const dx = (e.clientX - drag.sx) / view.s;
      const dy = (e.clientY - drag.sy) / view.s;
      let x = drag.ox + dx;
      let y = drag.oy + dy;
      if (snapOn) { x = Math.round(x / SNAP) * SNAP; y = Math.round(y / SNAP) * SNAP; }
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
      drag = null;
      if (el.canvas) el.canvas.classList.remove('moving-node');
      markDirty();
      renderCanvas();
    }
    if (pan) {
      const moved = pan.moved;
      pan = null;
      if (el.canvas) el.canvas.classList.remove('panning');
      if (!moved) selectLineOnly();
    }
    window.removeEventListener('pointermove', onWindowMove);
    window.removeEventListener('pointerup', onWindowUp);
  }

  function onCanvasDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.tt-node')) return;
    if (spaceDown) { startPan(e); return; }
    if (tool === 'add') {
      const p = screenToWorld(e.clientX, e.clientY);
      addNodeAtWorld(p.x, p.y);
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
    const ns = clamp(view.s * factor, 0.22, 2.4);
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
    else if (k === 'n') { tool = 'add'; renderTools(); updateHint(); }
    else if (k === 'c') addNode(activeNode() ? [activeNode().id] : []);
    else if (k === 'b') addNode(activeNode() ? parentsOf(activeNode()).slice() : []);
    else if (k === 'a') arrangeLine();
    else if (k === 'f') fitView();
    else if (k === 'g') { showGrid = !showGrid; applyView(); renderTools(); }
    else if (k === 's') { snapOn = !snapOn; renderTools(); }
    else if (e.key === 'Escape') { tool = 'select'; selectLineOnly(); renderTools(); updateHint(); }
  }

  function onKeyUp(e) {
    if (e.code === 'Space') spaceDown = false;
  }

  /* ---------------- 导入 / 导出 ---------------- */
  function downloadJson() {
    const data = buildExport();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    const d = new Date();
    const stamp = d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0') + '-' +
      String(d.getHours()).padStart(2, '0') +
      String(d.getMinutes()).padStart(2, '0');
    a.href = URL.createObjectURL(blob);
    a.download = 'questdesign-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('已导出任务线 JSON', 'good');
  }

  function importFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        design = normalizeDesign(JSON.parse(String(reader.result || '')));
        lineId = design.questlines[0].id;
        selection = { lineId: lineId, nodeId: null };
        undoStack = [];
        redoStack = [];
        dirty = true;
        saveNow();
        el.name.value = design.name;
        renderAll();
        requestAnimationFrame(fitView);
        toast('已导入任务线设计稿', 'good');
      } catch (err) {
        toast('导入失败：' + (err && err.message ? err.message : 'JSON 无效'), 'warn');
      }
    };
    reader.readAsText(file);
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    el.app = $('edApp');
    el.name = $('qeName');
    el.save = $('qeSave');
    el.import = $('qeImport');
    el.export = $('qeExport');
    el.copyAi = $('qeCopyAi');
    el.reset = $('qeReset');
    el.sideToggle = $('qeSideToggle');
    el.tools = $('qeTools');
    el.lines = $('qeLines');
    el.stage = $('qeStage');
    el.canvas = $('qeCanvas');
    el.grid = $('qeGrid');
    el.world = $('qeWorld');
    el.links = $('qeLinks');
    el.nodes = $('qeNodes');
    el.empty = $('qeEmpty');
    el.hint = $('qeHint');
    el.zoomOut = $('qeZoomOut');
    el.zoomIn = $('qeZoomIn');
    el.zoomLabel = $('qeZoomLabel');
    el.fit = $('qeFit');
    el.side = $('qeSide');
    el.sideTabs = document.querySelectorAll('[data-side-tab]');
    el.sidePanes = document.querySelectorAll('[data-side-pane]');
    el.inspector = $('qeInspector');
    el.selKind = $('qeSelKind');
    el.aiCount = $('qeAiCount');
    el.aiTasks = $('qeAiTasks');
    el.copyAiPane = $('qeCopyAiPane');
    el.taskList = $('qeTaskList');
    el.validState = $('qeValidState');
    el.issues = $('qeIssues');
    el.statusLine = $('qeStatusLine');
    el.statusCursor = $('qeStatusCursor');
    el.statusCount = $('qeStatusCount');
    el.statusAi = $('qeStatusAi');
    el.statusSaved = $('qeStatusSaved');
    el.file = $('qeFile');
    el.toast = $('qeToast');

    let raw = null;
    let needSave = false;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (raw) {
      try { design = normalizeDesign(JSON.parse(raw)); }
      catch (e) { design = sampleDesign(); needSave = true; }
    } else {
      design = sampleDesign();
    }
    lineId = design.questlines[0].id;
    selection = { lineId: lineId, nodeId: null };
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
    el.copyAi.addEventListener('click', copyAllAi);
    el.copyAiPane.addEventListener('click', copyAllAi);
    el.reset.addEventListener('click', function () {
      if (!confirm('恢复为示例任务线？当前设计会被覆盖。')) return;
      design = sampleDesign();
      lineId = design.questlines[0].id;
      selection = { lineId: lineId, nodeId: null };
      undoStack = [];
      redoStack = [];
      dirty = true;
      saveNow();
      el.name.value = design.name;
      renderAll();
      requestAnimationFrame(fitView);
      toast('已恢复示例任务线', 'good');
    });
    el.sideToggle.addEventListener('click', function () { el.app.classList.toggle('side-open'); });
    el.zoomOut.addEventListener('click', function () { view.s = clamp(view.s * 0.9, 0.22, 2.4); applyView(); });
    el.zoomIn.addEventListener('click', function () { view.s = clamp(view.s * 1.1, 0.22, 2.4); applyView(); });
    el.fit.addEventListener('click', fitView);
    el.file.addEventListener('change', function () {
      const f = el.file.files && el.file.files[0];
      importFile(f);
      el.file.value = '';
    });
    for (let i = 0; i < el.sideTabs.length; i++) {
      el.sideTabs[i].addEventListener('click', function () {
        sideTab = el.sideTabs[i].getAttribute('data-side-tab') === 'ai' ? 'ai' : 'inspect';
        renderSideTabs();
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
    requestAnimationFrame(function () {
      fitView();
      if (!viewByLine[lineId]) fitView();
    });
  }

  window.addEventListener('DOMContentLoaded', init);

  return {
    init: init,
    exportJson: function () { return buildExport(); },
    get design() { return design; }
  };
})();
