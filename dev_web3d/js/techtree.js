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

  function linkStateRank(state) {
    if (state === 'available') return 0;
    if (state === 'unlocked') return 1;
    if (state === 'locked-cost') return 2;
    if (state === 'locked-level') return 3;
    return 4;
  }

  function verticalClear(x, y1, y2, nodes, ignoreId) {
    const margin = 14;
    for (let i = 0; i < nodes.length; i++) {
      const item = nodes[i];
      if (item.node.id === ignoreId) continue;
      const top = item.y;
      const bottom = item.y + item.h;
      if (bottom <= y1 + 0.5 || top >= y2 - 0.5) continue;
      const left = item.x - item.w * 0.5;
      const right = item.x + item.w * 0.5;
      if (x > left - margin && x < right + margin) return false;
    }
    return true;
  }

  function chooseTrunkX(parent, y1, y2, nodes) {
    const candidates = [parent.x];
    const centers = [];
    for (let i = 0; i < nodes.length; i++) {
      const item = nodes[i];
      if (item.node.id === parent.node.id) continue;
      const top = item.y;
      const bottom = item.y + item.h;
      if (bottom <= y1 + 0.5 || top >= y2 - 0.5) continue;
      centers.push(item.x);
      candidates.push(item.x - item.w * 0.5 - 14);
      candidates.push(item.x + item.w * 0.5 + 14);
      candidates.push(item.x);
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
      if (verticalClear(uniq[i], y1, y2, nodes, parent.node.id)) return uniq[i];
    }
    return parent.x;
  }

  /* 同一父节点同一排共用水平总线；父节点和子节点都只画一条垂直主干，
     多个父节点汇入同一子节点时不会重复叠线。父节点主干会自动绕开节点。 */
  function buildLinkPaths(links, nodes) {
    const out = [];
    const byParent = {};
    links.forEach(function (l) {
      const pid = l.parent.node.id;
      (byParent[pid] || (byParent[pid] = [])).push(l);
    });
    const drops = {};
    function addDrop(child, busY, state) {
      let d = drops[child.node.id];
      if (!d) {
        d = drops[child.node.id] = { x: child.x, y: child.y, ys: [], state: state, rank: linkStateRank(state) };
      }
      d.ys.push(busY);
      const r = linkStateRank(state);
      if (r < d.rank) { d.rank = r; d.state = state; }
    }
    Object.keys(byParent).forEach(function (pid) {
      const list = byParent[pid];
      const parent = list[0].parent;
      const y1 = parent.y + parent.h;
      const rows = {};
      list.forEach(function (l) {
        const key = Math.round(l.child.y);
        (rows[key] || (rows[key] = [])).push(l);
      });
      const rowList = [];
      let maxBusY = y1;
      let stemState = list[0].state;
      let stemRank = linkStateRank(stemState);
      Object.keys(rows).forEach(function (key) {
        const group = rows[key];
        const childY = group[0].child.y;
        const busY = Math.min(childY - 6, Math.max(y1 + 18, childY - 20));
        let state = group[0].state;
        let rank = linkStateRank(state);
        for (let i = 1; i < group.length; i++) {
          const r = linkStateRank(group[i].state);
          if (r < rank) { rank = r; state = group[i].state; }
        }
        if (busY > maxBusY) maxBusY = busY;
        if (rank < stemRank) { stemRank = rank; stemState = state; }
        rowList.push({ group: group, busY: busY, state: state });
      });
      const trunkX = chooseTrunkX(parent, y1, maxBusY, nodes);
      if (maxBusY > y1 + 0.5) {
        out.push({
          d: trunkX === parent.x
            ? 'M ' + parent.x + ' ' + y1 + ' V ' + maxBusY
            : 'M ' + parent.x + ' ' + y1 + ' H ' + trunkX + ' V ' + maxBusY,
          state: stemState
        });
      }
      rowList.forEach(function (row) {
        const group = row.group;
        const xs = [trunkX];
        group.forEach(function (l) { xs.push(l.child.x); });
        const minX = Math.min.apply(null, xs);
        const maxX = Math.max.apply(null, xs);
        if (maxX - minX > 0.5) {
          out.push({ d: 'M ' + minX + ' ' + row.busY + ' H ' + maxX, state: row.state });
        }
        group.forEach(function (l) { addDrop(l.child, row.busY, l.state); });
      });
    });
    Object.keys(drops).forEach(function (cid) {
      const d = drops[cid];
      const startY = Math.min.apply(null, d.ys);
      if (d.y > startY + 0.5) {
        out.push({ d: 'M ' + d.x + ' ' + startY + ' V ' + d.y, state: d.state });
      }
    });
    return out;
  }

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
      if (!n || n.kind === 'origin') return;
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
    if (!nodes.length) return { W: 760, H: 520, nodes: [], links: [], map: {} };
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
    nodes.forEach(function (item) {
      const n = item.node;
      const parents = Array.isArray(n.parents) && n.parents.length ? n.parents : (n.parent ? [n.parent] : []);
      parents.forEach(function (pid) {
        const p = map[pid];
        if (p) links.push({ parent: p, child: item, state: Progression.techState(n) });
      });
    });
    return { W: W, H: H, nodes: nodes, links: buildLinkPaths(links, nodes), map: map };
  }

  function layout(spec) {
    const tree = spec.tree;
    if (tree.flatNodes && tree.flatNodes.length) return layoutFlat(tree);
    const branches = tree.branches || [];
    const n = Math.max(1, branches.length);
    const startX = -((n - 1) * BRANCH_GAP) * 0.5;
    const nodes = [];
    const map = {};

    branches.forEach(function (b, bi) {
      const bx = startX + bi * BRANCH_GAP;
      const br = {
        node: b.root,
        x: bx, y: 20, w: ROOT_W, h: ROOT_H, root: true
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
          y: 152 + i * 122,
          w: NODE_W,
          h: NODE_H,
          root: false
        };
        nodes.push(nd);
        map[node.id] = nd;
      });
    });
    if (!nodes.length) return { W: 760, H: 520, nodes: [], links: [], map: {} };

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

    /* 正交折线：隐藏原点后，分支节点成为顶层；连线使用车道偏移避免重叠 */
    const links = [];
    branches.forEach(function (b) {
      b.nodes.forEach(function (node) {
        const child = map[node.id];
        if (!child) return;
        const parents = Array.isArray(node.parents) && node.parents.length
          ? node.parents : (node.parent ? [node.parent] : []);
        parents.forEach(function (pid) {
          const parent = map[pid];
          if (parent) links.push({ parent: parent, child: child, state: Progression.techState(node) });
        });
      });
    });
    return { W: W, H: H, nodes: nodes, links: buildLinkPaths(links, nodes), map: map };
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
    const xpText = info.maxed ? 'MAX' : ('经验 ' + UI.fmt(info.into) + ' / ' + UI.fmt(info.need));
    return '<div class="tech-head">' +
      '<div class="tech-title-wrap">' +
        '<div class="tech-kicker">' + (spec.kicker || '// TECH TREE') + '</div>' +
        '<div class="tech-title">' + spec.title + '<span>' + (spec.subtitle || '') + '</span></div>' +
      '</div>' +
      '<div class="tech-mastery" style="--mc:' + (spec.color || '#f0b04c') + '">' +
        '<div class="tm-level"><span>LV</span><b>' + info.level + '</b><em>/' + info.maxLevel + '</em></div>' +
        '<div class="tm-meter"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
        '<div class="tm-meta"><span>' + (spec.kind === 'body' ? '躯体熟练度' : (spec.className || '武器熟练度')) + '</span><b>' + runText + ' · ' + xpText + '</b></div>' +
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
