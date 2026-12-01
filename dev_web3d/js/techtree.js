'use strict';

/* ============================================================
   科技树渲染器
   - 直线 / 正交折线连接，不用曲线
   - 鼠标左键拖拽、滚轮缩放、复位视图
   - 节点激活、阶段门槛、资源检查全部由 Progression 提供
   ============================================================ */

const TechTree = (function () {
  const VIEWS = {};
  const ROOT_W = 168, ROOT_H = 58, NODE_W = 204, NODE_H = 96;
  const BRANCH_GAP = 282;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function viewState(key) {
    if (!VIEWS[key]) VIEWS[key] = { x: 0, y: 0, s: 1, fitted: false, msg: '', bad: false, just: '' };
    return VIEWS[key];
  }

  function elementPills(cost) {
    if (!cost || !cost.elements) return '';
    const list = ITEMS.elementEntries(cost.elements);
    let html = '<span class="tn-elements">';
    for (let i = 0; i < list.length; i++) {
      html += '<span class="tn-el" style="--ec:' + list[i].color + '"><i></i>' + list[i].name + ' ' + list[i].amount + '</span>';
    }
    return html + '</span>';
  }

  function layoutFlat(tree) {
    const flat = tree.flatNodes || [];
    const nodes = [];
    const map = {};
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    flat.forEach(function (n) {
      const root = !!n.root;
      const w = root ? ROOT_W : NODE_W;
      const h = root ? ROOT_H : NODE_H;
      const x = isFinite(Number(n.x)) ? Number(n.x) : 0;
      const y = isFinite(Number(n.y)) ? Number(n.y) : 0;
      const item = { node: n, x: x, y: y, w: w, h: h, root: root };
      nodes.push(item);
      map[n.id] = item;
      minX = Math.min(minX, x - w * 0.5);
      maxX = Math.max(maxX, x + w * 0.5);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y + h);
    });
    const padX = 104, padTop = 26, padBottom = 52;
    const shiftX = padX - minX;
    const shiftY = padTop - minY;
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].x += shiftX;
      nodes[i].y += shiftY;
    }
    const W = Math.max(760, maxX - minX + padX * 2);
    const H = Math.max(520, maxY - minY + padTop + padBottom);
    const links = [];
    function addLink(parent, child) {
      if (!parent || !child) return;
      const x1 = parent.x, y1 = parent.y + parent.h;
      const x2 = child.x, y2 = child.y;
      const midY = y1 + Math.max(18, (y2 - y1) * 0.48);
      const d = x1 === x2
        ? 'M ' + x1 + ' ' + y1 + ' L ' + x1 + ' ' + y2
        : 'M ' + x1 + ' ' + y1 + ' L ' + x1 + ' ' + midY + ' L ' + x2 + ' ' + midY + ' L ' + x2 + ' ' + y2;
      links.push({ parent: parent, child: child, d: d, state: Progression.techState(child.node) });
    }
    nodes.forEach(function (item) {
      const n = item.node;
      const parents = Array.isArray(n.parents) && n.parents.length ? n.parents : (n.parent ? [n.parent] : []);
      parents.forEach(function (pid) {
        const p = map[pid];
        if (p) addLink(p, item);
      });
    });
    return { W: W, H: H, nodes: nodes, links: links, map: map };
  }

  function layout(spec) {
    const tree = spec.tree;
    if (tree.flatNodes && tree.flatNodes.length) return layoutFlat(tree);
    const branches = tree.branches || [];
    const n = Math.max(1, branches.length);
    const startX = -((n - 1) * BRANCH_GAP) * 0.5;
    const nodes = [];
    const map = {};

    const rootNode = {
      node: tree.root,
      x: 0, y: 20, w: ROOT_W, h: ROOT_H, root: true
    };
    nodes.push(rootNode);
    map[tree.root.id] = rootNode;

    branches.forEach(function (b, bi) {
      const bx = startX + bi * BRANCH_GAP;
      const br = {
        node: b.root,
        x: bx, y: 154, w: ROOT_W, h: ROOT_H, root: true
      };
      nodes.push(br);
      map[b.root.id] = br;
      b.nodes.forEach(function (node, i) {
        const off = spec.kind === 'body'
          ? (i % 2 ? 34 : -34)
          : (i % 2 ? 42 : -42);
        const nd = {
          node: node,
          x: bx + off,
          y: 286 + i * 122,
          w: NODE_W,
          h: NODE_H,
          root: false
        };
        nodes.push(nd);
        map[node.id] = nd;
      });
    });

    let minX = 1e9, maxX = -1e9, maxY = 0;
    for (let i = 0; i < nodes.length; i++) {
      minX = Math.min(minX, nodes[i].x - nodes[i].w * 0.5);
      maxX = Math.max(maxX, nodes[i].x + nodes[i].w * 0.5);
      maxY = Math.max(maxY, nodes[i].y + nodes[i].h);
    }
    const padX = 104, padTop = 26, padBottom = 52;
    const shiftX = padX - minX;
    const shiftY = padTop;
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].x += shiftX;
      nodes[i].y += shiftY;
    }
    const W = Math.max(760, maxX - minX + padX * 2);
    const H = Math.max(520, maxY + padTop + padBottom);

    /* 正交折线：父节点底部 → 中间水平总线 → 子节点顶部 */
    const links = [];
    function addLink(parent, child) {
      if (!parent || !child) return;
      const x1 = parent.x, y1 = parent.y + parent.h;
      const x2 = child.x, y2 = child.y;
      const midY = y1 + Math.max(18, (y2 - y1) * 0.48);
      const d = x1 === x2
        ? 'M ' + x1 + ' ' + y1 + ' L ' + x1 + ' ' + y2
        : 'M ' + x1 + ' ' + y1 + ' L ' + x1 + ' ' + midY + ' L ' + x2 + ' ' + midY + ' L ' + x2 + ' ' + y2;
      links.push({ parent: parent, child: child, d: d, state: Progression.techState(child.node) });
    }

    branches.forEach(function (b) {
      addLink(map[tree.root.id], map[b.root.id]);
      b.nodes.forEach(function (node) {
        addLink(map[node.parent], map[node.id]);
      });
    });

    return { W: W, H: H, nodes: nodes, links: links, map: map };
  }

  function nodeFoot(node) {
    if (node.initial) return '<span class="tn-state">已激活</span>';
    const state = Progression.techState(node);
    let label = '可激活';
    if (state === 'unlocked') label = '已激活';
    else if (state === 'locked-prereq') label = '前置未激活';
    else if (state === 'locked-level') label = 'Lv.' + node.reqLevel + ' 解锁';
    else if (state === 'locked-cost') label = '资源不足';
    const cost = node.cost ? '<span class="tn-cost">' + Progression.costText(node) + '</span>' : '';
    return cost + '<span class="tn-state">' + label + '</span>';
  }

  function nodeHtml(item) {
    const node = item.node;
    const state = node.initial ? 'unlocked' : Progression.techState(node);
    const cls = 'tech-node' + (item.root ? ' root' : '') + ' state-' + state +
      (node.wi !== undefined ? ' weapon-node' : '') +
      (node.bodyBranch ? ' body-node' : '');
    const style = 'left:' + item.x + 'px;top:' + item.y + 'px;--nc:' + (node.color || '#f0b04c') + ';';
    const tag = item.root ? 'div' : 'button';
    const attrs = item.root
      ? ' role="note"'
      : ' type="button" data-tech-node="' + node.id + '" aria-disabled="' + (state !== 'available' && state !== 'unlocked') + '"';
    if (item.root) {
      return '<' + tag + ' class="' + cls + '" style="' + style + '"' + attrs + '>' +
        '<span class="tn-root-mark"></span>' +
        '<span class="tn-kicker">' + (node.kicker || 'ORIGIN') + '</span>' +
        '<span class="tn-name">' + node.name + '</span>' +
        '<span class="tn-desc">' + (node.desc || '') + '</span>' +
        '</' + tag + '>';
    }
    return '<' + tag + ' class="' + cls + '" style="' + style + '"' + attrs + '>' +
      '<span class="tn-kicker">' + (node.kicker || '') + '</span>' +
      '<span class="tn-name">' + node.name + '</span>' +
      '<span class="tn-desc">' + (node.desc || '') + '</span>' +
      '<span class="tn-foot">' + nodeFoot(node) + '</span>' +
      '<span class="tn-glow"></span>' +
      '</' + tag + '>';
  }

  function headerHtml(spec) {
    const info = spec.kind === 'body' ? Progression.bodyLevelInfo() : Progression.weaponLevelInfo(spec.classId);
    const runXp = spec.kind === 'body' ? Progression.currentRunBodyXp() : Progression.currentRunWeaponXp(spec.classId);
    const cap = spec.kind === 'body' ? 0 : Progression.WEAPON_RUN_CAP;
    const pct = info.maxed ? 100 : info.pct * 100;
    const runText = cap
      ? '本局 +' + Math.floor(runXp) + ' / ' + cap
      : '本局 +' + Math.floor(runXp) + ' · 无上限';
    return '<div class="tech-head">' +
      '<div class="tech-title-wrap">' +
        '<div class="tech-kicker">' + (spec.kicker || '// TECH TREE') + '</div>' +
        '<div class="tech-title">' + spec.title + '<span>' + (spec.subtitle || '') + '</span></div>' +
      '</div>' +
      '<div class="tech-mastery" style="--mc:' + (spec.color || '#f0b04c') + '">' +
        '<div class="tm-level"><span>LV</span><b>' + info.level + '</b><em>/' + info.maxLevel + '</em></div>' +
        '<div class="tm-meter"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
        '<div class="tm-meta"><span>' + (spec.kind === 'body' ? '躯体熟练度' : (spec.className || '武器熟练度')) + '</span><b>' + runText + '</b></div>' +
      '</div>' +
      '<div class="tech-elements"><span class="te-label">元素</span>' + UI.elementStrip(Store.elements()) + '</div>' +
      '<div class="tech-tools">' +
        '<button type="button" class="tech-reset" data-tech-reset>复位视图</button>' +
        '<span class="tech-zoom" data-tech-zoom>100%</span>' +
      '</div>' +
    '</div>';
  }

  function render(container, spec) {
    if (!container) return;
    const key = spec.key;
    const st = viewState(key);
    const lay = layout(spec);
    const links = lay.links.map(function (l) {
      return '<path class="tech-link ' + l.state + '" d="' + l.d + '"></path>';
    }).join('');
    const nodes = lay.nodes.map(nodeHtml).join('');
    container.innerHTML =
      '<div class="tech-view" data-tech-key="' + key + '">' +
        headerHtml(spec) +
        '<div class="tech-stage" data-tech-stage>' +
          '<div class="tech-stage-grid"></div>' +
          '<div class="tech-canvas" data-tech-canvas>' +
            '<div class="tech-world" data-tech-world style="width:' + lay.W + 'px;height:' + lay.H + 'px">' +
              '<svg class="tech-links" width="' + lay.W + '" height="' + lay.H + '" viewBox="0 0 ' + lay.W + ' ' + lay.H + '">' +
                links +
              '</svg>' +
              '<div class="tech-nodes" data-tech-nodes>' + nodes + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="tech-legend">' +
            '<span><i class="lg on"></i>已激活</span>' +
            '<span><i class="lg ready"></i>可激活</span>' +
            '<span><i class="lg off"></i>未满足条件</span>' +
            '<span class="tech-drag-hint">左键拖拽 · 滚轮缩放</span>' +
          '</div>' +
          '<div class="tech-corner tl"></div><div class="tech-corner tr"></div>' +
          '<div class="tech-corner bl"></div><div class="tech-corner br"></div>' +
        '</div>' +
        '<div class="tech-msg' + (st.bad ? ' bad' : '') + '" data-tech-msg>' + (st.msg || '') + '</div>' +
      '</div>';

    const view = container.querySelector('.tech-view');
    const stage = container.querySelector('[data-tech-stage]');
    const canvas = container.querySelector('[data-tech-canvas]');
    const world = container.querySelector('[data-tech-world]');
    const msgEl = container.querySelector('[data-tech-msg]');
    const zoomEl = container.querySelector('[data-tech-zoom]');
    const nodesEl = container.querySelector('[data-tech-nodes]');

    if (st.just) {
      const just = nodesEl.querySelector('[data-tech-node="' + st.just + '"]');
      if (just) just.classList.add('just-unlocked');
      st.just = '';
    }

    function apply() {
      world.style.transform = 'translate(' + st.x.toFixed(1) + 'px,' + st.y.toFixed(1) + 'px) scale(' + st.s.toFixed(3) + ')';
      if (zoomEl) zoomEl.textContent = Math.round(st.s * 100) + '%';
    }

    function fitNow() {
      if (!stage || !stage.isConnected) return false;
      const cw = stage.clientWidth, ch = stage.clientHeight;
      if (cw < 40 || ch < 40) return false;
      const sx = (cw - 42) / lay.W;
      const sy = (ch - 42) / lay.H;
      /* 窄屏也至少保留 72%，树超出的部分让玩家左键拖拽查看，避免文字缩得太小 */
      const s = clamp(Math.max(0.72, Math.min(sx, sy)), 0.38, 1.08);
      st.s = s;
      st.x = (cw - lay.W * s) * 0.5;
      st.y = Math.max(12, (ch - lay.H * s) * 0.5);
      st.fitted = true;
      apply();
      return true;
    }

    if (!st.fitted) {
      requestAnimationFrame(function () {
        if (fitNow()) return;
        requestAnimationFrame(function () {
          if (fitNow()) return;
          let tries = 0;
          const retry = setInterval(function () {
            tries++;
            if (fitNow() || !stage.isConnected || tries > 40) clearInterval(retry);
          }, 120);
        });
      });
    } else {
      apply();
    }

    function setMsg(text, bad) {
      st.msg = text || '';
      st.bad = !!bad;
      if (msgEl) {
        msgEl.textContent = st.msg;
        msgEl.className = 'tech-msg' + (st.bad ? ' bad' : '');
      }
    }
    if (st.msg) setMsg(st.msg, st.bad);

    let drag = null;
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('.tech-node')) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: st.x, py: st.y, moved: false };
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('dragging');
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      st.x = drag.px + dx;
      st.y = drag.py + dy;
      apply();
    });
    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      drag = null;
      canvas.classList.remove('dragging');
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const wx = (mx - st.x) / st.s;
      const wy = (my - st.y) / st.s;
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      const ns = clamp(st.s * factor, 0.38, 2.4);
      st.s = ns;
      st.x = mx - wx * ns;
      st.y = my - wy * ns;
      apply();
    }, { passive: false });

    const reset = container.querySelector('[data-tech-reset]');
    if (reset) reset.addEventListener('click', function () {
      st.fitted = false;
      render(container, spec);
    });

    nodesEl.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-tech-node]');
      if (!btn) return;
      const id = btn.getAttribute('data-tech-node');
      const node = Progression.techNode(id);
      if (!node) return;
      if (node.initial) { setMsg('该分支初始已激活'); return; }
      const state = Progression.techState(node);
      if (state !== 'available') {
        if (state === 'unlocked') setMsg('该节点已激活');
        else if (state === 'locked-prereq') setMsg('需要先激活前置节点', true);
        else if (state === 'locked-level') setMsg('熟练度不足 · 需要 Lv.' + node.reqLevel, true);
        else setMsg('资源不足 · ' + Progression.costText(node), true);
        return;
      }
      const r = Progression.unlockTech(id);
      if (!r.ok) { setMsg(r.msg, true); return; }
      st.just = id;
      st.msg = r.msg;
      st.bad = false;
      if (typeof Lobby !== 'undefined' && Lobby.refreshBank) Lobby.refreshBank();
      render(container, spec);
    });

    return { refresh: function () { render(container, spec); }, layout: lay };
  }

  function weapon(container, classId) {
    const tree = Progression.treeForClass(classId);
    if (!tree) return null;
    return render(container, {
      key: 'weapon:' + classId,
      kind: 'weapon',
      tree: tree,
      classId: classId,
      className: tree.def.name + '熟练度',
      title: tree.def.name + '科技树',
      kicker: '// ' + tree.def.name.toUpperCase() + ' WEAPON TREE',
      subtitle: 'ARMORY TECH',
      color: tree.def.color
    });
  }

  function body(container) {
    return render(container, {
      key: 'body:tree',
      kind: 'body',
      tree: Progression.BODY_TREE,
      title: '躯体科技树',
      kicker: '// BODY PRINTER TREE',
      subtitle: 'SOMA TECH',
      color: '#f0b04c'
    });
  }

  return { render: render, weapon: weapon, body: body };
})();
