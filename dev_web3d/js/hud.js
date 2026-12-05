'use strict';

/* ============================================================
   HUD：DOM 覆盖层（局内）
   ============================================================ */

const HUD = (function () {
  let el = {};
  let fpsT = 0, fpsN = 0, fps = 0;
  let hitT = 0;
  let minimapT = 0;
  let dmgPool = [], dmgCursor = 0;
  let edgePool = [], edgePortraits = {};
  let starPool = [];
  /* 文本缓存：HUD 每帧调用，避免反复写相同 DOM 触发无意义重排。 */
  let promptHtmlCache = null;
  let objectiveCache = '', objectiveNear = false;
  let camTextCache = '', dataTextCache = '', timerTextCache = '';

  function $(id) { return document.getElementById(id); }

  function boot() {
    el = {
      hud: $('hud'),
      hpFill: $('hpFill'), hpNum: $('hpNum'),
      shdFill: $('shdFill'), shdNum: $('shdNum'), shdLabel: $('shdLabel'),
      staFill: $('staFill'),
      wName: $('wName'), wTag: $('wTag'), wMag: $('wMag'), wRes: $('wRes'),
      kills: $('kills'), loot: $('loot'), timer: $('timer'),
      data: $('dataNum'),
      camInfo: $('camInfo'),
      objective: $('objective'), objText: $('objText'),
      taskTrack: $('taskTrack'), taskText: $('taskText'),
      slots: $('slots'),
      gadgets: $('gadgets'),
      prompt: $('prompt'),
      exWrap: $('extractWrap'), exFill: $('exFill'), exLabel: $('exLabel'),
      respawnWrap: $('respawnWrap'), respawnFill: $('respawnFill'),
      dmgLayer: $('dmgLayer'),
      edgeLayer: $('edgeLayer'),
      starLayer: $('starLayer'),
      dmg: $('dmgFlash'),
      end: $('endScreen'), endTag: $('endTag'), endTitle: $('endTitle'),
      endBody: $('endBody'), endNote: $('endNote'), endContracts: $('endContracts'),
      reload: $('reloadWrap'), reloadFill: $('reloadFill'),
      hitmark: $('hitmark'),
      cursor: $('gameCursor'),
      reloadBtn: document.querySelector('[data-touch-act="reload"]')
    };
    buildDmgPool();
  }

  /* 伤害跳字：固定 DOM 池，按世界坐标每帧投影，数字向上飘并淡出 */
  function buildDmgPool() {
    dmgPool = [];
    dmgCursor = 0;
    if (!el.dmgLayer) return;
    el.dmgLayer.innerHTML = '';
    for (let i = 0; i < 36; i++) {
      const node = document.createElement('div');
      node.className = 'dmgnum';
      node.style.display = 'none';
      el.dmgLayer.appendChild(node);
      dmgPool.push({
        node: node, active: false, t: 0, life: 0.85,
        x: 0, y: 1.2, z: 0, drift: 0
      });
    }
  }

  function damageNumber(x, y, z, amount, rgb) {
    if (!dmgPool.length) return;
    if (typeof G === 'undefined' || G.mode !== 'mission') return;
    const d = dmgPool[dmgCursor++ % dmgPool.length];
    d.active = true;
    d.t = 0;
    d.life = 0.8 + Math.random() * 0.18;
    d.x = x; d.y = y; d.z = z;
    d.drift = (Math.random() - 0.5) * 30;
    const c = rgb || [1, 0.9, 0.68];
    const r = Math.round((c[0] * 0.4 + 0.6) * 255);
    const g = Math.round((c[1] * 0.4 + 0.6) * 255);
    const b = Math.round((c[2] * 0.4 + 0.6) * 255);
    const n = d.node;
    n.textContent = String(Math.max(1, Math.round(amount)));
    n.style.color = 'rgb(' + r + ',' + g + ',' + b + ')';
    n.style.textShadow = '0 0 8px rgba(' + r + ',' + g + ',' + b + ',.55), 0 2px 3px rgba(0,0,0,.9)';
    n.classList.toggle('big', amount >= 30);
    n.style.display = 'block';
    n.style.opacity = '1';
  }

  function updateDamageNumbers(dt) {
    if (!dmgPool.length) return;
    for (let i = 0; i < dmgPool.length; i++) {
      const d = dmgPool[i];
      if (!d.active) continue;
      d.t += dt;
      if (d.t >= d.life) {
        d.active = false;
        d.node.style.display = 'none';
        continue;
      }
      const wy = d.y + d.t * 1.4;
      const s = G.worldToScreenClamped
        ? G.worldToScreenClamped(d.x, wy, d.z)
        : (G.worldToScreen ? G.worldToScreen(d.x, wy, d.z) : null);
      if (!s) { d.node.style.opacity = '0'; continue; }
      const k = d.t / d.life;
      const alpha = k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4);
      const pop = 1 + 0.32 * Math.max(0, 1 - d.t / 0.1);
      const drift = s.edge ? 0 : d.drift * d.t;
      d.node.classList.toggle('edge', !!s.edge);
      d.node.style.opacity = alpha.toFixed(2);
      d.node.style.transform = 'translate(-50%,-50%) translate(' +
        (s.x + drift).toFixed(1) + 'px,' + s.y.toFixed(1) + 'px) scale(' + pop.toFixed(3) + ')';
    }
  }

  /* 屏幕外敌人：头像标识 + 方向三角。
     头像由 MODELS.headPortrait 用现有方块头部正面投影生成，尺寸随距离缩小。 */
  const EDGE_COLORS = {
    zombie: '#e2604f',
    spitter: '#b98cff',
    gaunt: '#d8c27a',
    scav: '#f0a04c',
    raider: '#f0a04c',
    veteran: '#f0a04c'
  };

  function edgeColor(type) { return EDGE_COLORS[type] || '#e2604f'; }

  function edgeSize(dist, w, h) {
    const k = Math.max(0, Math.min(1, dist / CFG.VISION.RANGE));
    const base = 62 - 34 * k;
    const ui = Math.max(0.68, Math.min(1, Math.min(w / 1440, h / 900)));
    return Math.max(20, Math.round(base * ui));
  }

  function edgePortrait(type) {
    if (edgePortraits[type] !== undefined) return edgePortraits[type];
    const src = (typeof MODELS !== 'undefined' && MODELS.headPortrait)
      ? MODELS.headPortrait(type, 128) : '';
    edgePortraits[type] = src || '';
    return edgePortraits[type];
  }

  function edgeNode(i) {
    while (edgePool.length <= i) {
      const node = document.createElement('div');
      node.className = 'edge-mark';
      const face = document.createElement('div');
      face.className = 'em-face';
      const img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      face.appendChild(img);
      const arrow = document.createElement('i');
      arrow.className = 'em-arrow';
      node.appendChild(face);
      node.appendChild(arrow);
      if (el.edgeLayer) el.edgeLayer.appendChild(node);
      edgePool.push({ node: node, face: face, img: img, arrow: arrow, type: '', size: 0 });
    }
    return edgePool[i];
  }

  function updateEdgeMarkers() {
    if (!el.edgeLayer) return;
    const data = (typeof G !== 'undefined' && G.offscreenEnemyMarkers)
      ? G.offscreenEnemyMarkers() : null;
    const list = data && data.list ? data.list : [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const e = edgeNode(i);
      const size = edgeSize(m.dist, data.w, data.h);
      const r = size * 0.5;
      const pad = r + 10;
      const hw = Math.max(1, data.w * 0.5 - pad);
      const hh = Math.max(1, data.h * 0.5 - pad);
      const ax = Math.abs(m.dx), ay = Math.abs(m.dy);
      let k = Math.min(ax > 1e-4 ? hw / ax : 1e9, ay > 1e-4 ? hh / ay : 1e9);
      if (!isFinite(k) || k <= 0) k = 1;
      const x = data.w * 0.5 + m.dx * k;
      const y = data.h * 0.5 + m.dy * k;

      e.node.style.display = 'block';
      if (e.size !== size) {
        e.size = size;
        e.node.style.width = size + 'px';
        e.node.style.height = size + 'px';
      }
      e.node.style.transform = 'translate(-50%,-50%) translate(' +
        x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';

      if (e.type !== m.type) {
        e.type = m.type;
        e.node.style.setProperty('--ec', edgeColor(m.type));
        const src = edgePortrait(m.type);
        if (src) {
          e.img.src = src;
          e.img.style.visibility = 'visible';
        } else {
          e.img.removeAttribute('src');
          e.img.style.visibility = 'hidden';
        }
      }

      const ang = Math.atan2(m.dy, m.dx) * 180 / Math.PI + 90;
      e.arrow.style.transform = 'rotate(' + ang.toFixed(1) + 'deg) translateY(' +
        (-(r + 5)).toFixed(1) + 'px)';
    }
    for (let i = list.length; i < edgePool.length; i++) {
      edgePool[i].node.style.display = 'none';
    }
  }

  function pct(v, m) { return Math.max(0, Math.min(1, v / m)) * 100; }

  /* 战术地图星标：视野内贴在 3D 画面上；视野外在屏幕边缘画星形 + 方向三角 */
  function starNode(i) {
    while (starPool.length <= i) {
      const node = document.createElement('div');
      node.className = 'star-mark';
      const arrow = document.createElement('i');
      arrow.className = 'sm-arrow';
      const star = document.createElement('b');
      star.className = 'sm-star';
      star.textContent = '★';
      const id = document.createElement('em');
      id.className = 'sm-id';
      const dist = document.createElement('span');
      dist.className = 'sm-dist';
      node.appendChild(arrow);
      node.appendChild(star);
      node.appendChild(id);
      node.appendChild(dist);
      if (el.starLayer) el.starLayer.appendChild(node);
      starPool.push({ node: node, arrow: arrow, id: id, dist: dist, edge: null, size: 0 });
    }
    return starPool[i];
  }

  function updateStarMarkers() {
    if (!el.starLayer) return;
    const data = (typeof G !== 'undefined' && G.starMarkers) ? G.starMarkers() : null;
    const list = data && data.list ? data.list : [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const n = starNode(i);
      const edge = !!m.edge;
      const size = edge ? 22 : 26;
      n.node.style.display = 'block';
      n.node.classList.toggle('edge', edge);
      if (n.size !== size) {
        n.size = size;
        n.node.style.width = size + 'px';
        n.node.style.height = size + 'px';
      }
      n.id.textContent = String(m.id);
      n.dist.textContent = Math.round(m.dist) + ' m';

      if (edge) {
        const r = size * 0.5;
        const pad = r + 18;
        const hw = Math.max(1, data.w * 0.5 - pad);
        const hh = Math.max(1, data.h * 0.5 - pad);
        const ax = Math.abs(m.dx), ay = Math.abs(m.dy);
        let k = Math.min(ax > 1e-4 ? hw / ax : 1e9, ay > 1e-4 ? hh / ay : 1e9);
        if (!isFinite(k) || k <= 0) k = 1;
        const x = data.w * 0.5 + m.dx * k;
        const y = data.h * 0.5 + m.dy * k;
        n.node.style.transform = 'translate(-50%,-50%) translate(' +
          x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
        const ang = Math.atan2(m.dy, m.dx) * 180 / Math.PI + 90;
        n.arrow.style.transform = 'rotate(' + ang.toFixed(1) + 'deg) translateY(' +
          (-(r + 6)).toFixed(1) + 'px)';
      } else {
        n.node.style.transform = 'translate(-50%,-50%) translate(' +
          m.sx.toFixed(1) + 'px,' + m.sy.toFixed(1) + 'px)';
        n.arrow.style.transform = '';
      }
    }
    for (let i = list.length; i < starPool.length; i++) {
      starPool[i].node.style.display = 'none';
    }
  }

  function vitals() {
    const p = G.state.player;
    if (!el.hpFill) return;
    el.hpFill.style.width = pct(p.hp, p.maxHp) + '%';
    el.shdFill.style.width = pct(p.shield, p.maxShield) + '%';
    el.staFill.style.width = pct(p.stam, p.maxStam || CFG.PLAYER.stam) + '%';
    el.hpNum.textContent = Math.ceil(p.hp);
    el.shdNum.textContent = Math.ceil(p.shield);
    if (el.shdLabel) el.shdLabel.textContent = p.shieldId === 'exoskeleton' ? 'EXO' : 'VGD';
  }

  function data(n) {
    if (!el.data) return;
    const p = (typeof G !== 'undefined' && G.state && G.state.player) ? G.state.player : null;
    const text = (p && p.infiniteData) ? '∞' : UI.fmt(n);
    if (text !== dataTextCache) {
      dataTextCache = text;
      el.data.textContent = text;
    }
  }

  function mag(i) {
    const p = G.state.player;
    if (i === undefined || i === null) i = p.weapon;
    const w = WEAPONS[i];
    if (!w) {
      el.wName.textContent = '未装备武器';
      el.wTag.textContent = '空手';
      el.wMag.textContent = '0';
      el.wRes.textContent = '0';
      return;
    }
    const slot = p.slot;
    el.wName.textContent = w.name;
    el.wTag.textContent = w.tag;
    el.wMag.textContent = (slot >= 0 && p.mags[slot] !== undefined) ? p.mags[slot] : 0;
    el.wRes.textContent = (slot >= 0 && p.spares[slot] !== undefined) ? p.spares[slot] : 0;
  }

  /* 左下武器槽 */
  function buildSlots(p) {
    if (!el.slots) return;
    el.slots.innerHTML = '';
    for (let s = 0; s < p.carried.length; s++) {
      const wi = p.carried[s].weaponId;
      const w = WEAPONS[wi];
      const d = UI.el('div', 'slot');
      d.dataset.slot = s;
      d.style.setProperty('--wc', w.color);
      d.innerHTML =
        '<div class="s-top"><span class="s-key">' + (s + 1) + '</span>' +
        '<span class="s-tag">' + w.tag + '</span></div>' +
        '<div class="s-name">' + w.name + '</div>' +
        '<div class="s-ammo"><b data-mag>0</b> / <span data-spare>0</span> 夹</div>' +
        '<div class="s-ms" data-ms-slot></div>' +
        '<div class="s-chips"><i></i><i></i><i></i></div>';
      d.addEventListener('click', function () { G.switchSlot(s); });
      el.slots.appendChild(d);
    }
    if (!p.carried.length) {
      const d = UI.el('div', 'slot-empty', '未装备武器<br><span>可在背包中装备搜到的武器</span>');
      el.slots.appendChild(d);
    }
    updateSlots(p);
  }

  function updateSlots(p) {
    if (!el.slots) return;
    p = p || G.state.player;
    const list = el.slots.querySelectorAll('.slot');
    for (let s = 0; s < list.length; s++) {
      if (!p.carried[s]) continue;
      const node = list[s];
      node.classList.toggle('on', s === p.slot);
      const m = node.querySelector('[data-mag]');
      const sp = node.querySelector('[data-spare]');
      const magText = String(p.mags[s] !== undefined ? p.mags[s] : 0);
      const spareText = String(p.spares[s] !== undefined ? p.spares[s] : 0);
      if (m && m.textContent !== magText) m.textContent = magText;
      if (sp && sp.textContent !== spareText) sp.textContent = spareText;
      const ms = node.querySelector('[data-ms-slot]');
      if (ms && typeof Progression !== 'undefined') {
        const info = Progression.weaponInfo(p.carried[s].weaponId);
        const sig = info ? (info.level + ':' + Math.round((info.maxed ? 100 : info.pct * 100))) : '';
        if (ms.dataset.msSig !== sig) {
          ms.dataset.msSig = sig;
          ms.innerHTML = Progression.badgeHtml(p.carried[s].weaponId, { mini: true });
        }
      }
      const chips = p.carried[s].chips || [];
      const dots = node.querySelectorAll('.s-chips i');
      const maxChips = (typeof Progression !== 'undefined' && Progression.weaponChipSlots)
        ? Progression.weaponChipSlots(p.carried[s].weaponId) : 3;
      for (let k = 0; k < dots.length; k++) {
        const c = chips[k];
        const def = c ? CHIP_BY_ID[c.chipId] : null;
        const tier = c ? ITEMS.tier(c.tierId) : null;
        dots[k].style.display = k < maxChips ? '' : 'none';
        dots[k].className = def ? 'on' : '';
        dots[k].style.setProperty('--cc', tier ? tier.color : 'transparent');
      }
    }
  }

  /* 左下角 Q / E 道具槽：显示数据消耗、冷却与瞄准状态 */
  function buildGadgets(p) {
    if (!el.gadgets) return;
    p = p || G.state.player;
    el.gadgets.innerHTML = '';
    for (let slot = 0; slot < 2; slot++) {
      const id = p.gadgets ? p.gadgets[slot] : null;
      const g = id ? GADGET_BY_ID[id] : null;
      const d = UI.el('div', 'gadget-slot' + (g ? '' : ' empty'));
      d.dataset.gslot = slot;
      if (g) d.style.setProperty('--gc', g.color);
      d.innerHTML = g
        ? '<div class="g-top"><span class="g-key">' + (slot === 0 ? 'Q' : 'E') + '</span>' +
            '<span class="g-tag">' + g.tag + '</span></div>' +
          '<div class="g-name">' + g.name + '</div>' +
          '<div class="g-foot"><span class="g-cost">' + g.cost + ' NB</span>' +
            '<span class="g-state">就绪</span></div>' +
          '<i class="g-cdbar"></i>'
        : '<div class="g-top"><span class="g-key">' + (slot === 0 ? 'Q' : 'E') + '</span></div>' +
          '<div class="g-name">空道具槽</div>' +
          '<div class="g-foot"><span class="g-state">军械库配置</span></div>';
      el.gadgets.appendChild(d);
    }
    updateGadgets(p);
  }

  function updateGadgets(p) {
    if (!el.gadgets) return;
    p = p || G.state.player;
    const list = el.gadgets.querySelectorAll('.gadget-slot');
    for (let slot = 0; slot < list.length; slot++) {
      const node = list[slot];
      const id = p.gadgets ? p.gadgets[slot] : null;
      const g = id ? GADGET_BY_ID[id] : null;
      if (!g) {
        node.className = 'gadget-slot empty';
        continue;
      }
      const cd = (p.gadgetCd && p.gadgetCd[slot]) || 0;
      const poor = p.data < g.cost;
      const aiming = p.gadgetAim === slot;
      const nextClass = 'gadget-slot' +
        (aiming ? ' aim' : '') +
        (cd > 0 ? ' cooling' : '') +
        (poor ? ' no-data' : '') +
        (cd <= 0 && !poor ? ' ready' : '');
      if (node.className !== nextClass) node.className = nextClass;
      const st = node.querySelector('.g-state');
      const stateText = cd > 0 ? '冷却 ' + cd.toFixed(1) + 's'
        : (poor ? '数据不足' : (aiming ? '瞄准中' : '就绪'));
      if (st && st.textContent !== stateText) st.textContent = stateText;
      const bar = node.querySelector('.g-cdbar');
      const cdMax = (p.gadgetCdMax && p.gadgetCdMax[slot]) || g.cooldown;
      if (bar) {
        const barWidth = cd > 0 ? (cd / Math.max(0.1, cdMax) * 100).toFixed(1) + '%' : '0%';
        if (bar.style.width !== barWidth) bar.style.width = barWidth;
      }
    }
  }

  function reset() {
    const p = G.state.player;
    vitals();
    mag(p.weapon);
    el.kills.textContent = '0';
    el.loot.textContent = '0';
    el.data.textContent = '0';
    el.end.classList.add('hidden');
    el.dmg.classList.remove('hit');
    el.exWrap.classList.remove('on');
    el.exFill.style.width = '0%';
    if (el.exLabel) el.exLabel.textContent = '// 撤离同步中';
    if (el.respawnWrap) el.respawnWrap.classList.remove('on');
    if (el.respawnFill) el.respawnFill.style.width = '0%';
    for (let i = 0; i < dmgPool.length; i++) {
      dmgPool[i].active = false;
      dmgPool[i].node.style.display = 'none';
    }
    for (let i = 0; i < edgePool.length; i++) {
      edgePool[i].node.style.display = 'none';
      edgePool[i].type = '';
    }
    el.reload.classList.add('hidden');
    promptHtmlCache = null;
    objectiveCache = '';
    objectiveNear = false;
    camTextCache = '';
    dataTextCache = '';
    timerTextCache = '';
    prompt(null);
    objective('撤离信号', false);
    task('');
    el.hpNum.textContent = Math.ceil(p.maxHp);
    el.shdNum.textContent = Math.ceil(p.maxShield);
    if (el.shdLabel) el.shdLabel.textContent = p.shieldId === 'exoskeleton' ? 'EXO' : 'VGD';
    updateSlots(p);
    buildGadgets(p);
  }

  function kills(n) { el.kills.textContent = n; }
  function loot(n) { el.loot.textContent = n; }

  function extract(p, label) {
    if (label && el.exLabel) el.exLabel.textContent = label;
    if (p <= 0.001) {
      el.exWrap.classList.remove('on');
      el.exFill.style.width = '0%';
      return;
    }
    el.exWrap.classList.add('on');
    el.exFill.style.width = (Math.min(1, p) * 100) + '%';
  }

  function respawn(p) {
    if (!el.respawnWrap || !el.respawnFill) return;
    if (p <= 0.001) {
      el.respawnWrap.classList.remove('on');
      el.respawnFill.style.width = '0%';
      return;
    }
    el.respawnWrap.classList.add('on');
    el.respawnFill.style.width = (Math.min(1, p) * 100) + '%';
  }

  function damage() {
    el.dmg.classList.remove('hit');
    void el.dmg.offsetWidth;
    el.dmg.classList.add('hit');
  }

  function toast(msg, type) { UI.toast(msg, type); }

  function prompt(html) {
    if (!el.prompt) return;
    html = html || '';
    if (html === promptHtmlCache) return;
    promptHtmlCache = html;
    if (!html) {
      el.prompt.classList.add('hidden');
      el.prompt.innerHTML = '';
      return;
    }
    const wasHidden = el.prompt.classList.contains('hidden');
    el.prompt.classList.remove('hidden');
    el.prompt.innerHTML = html;
    /* 只在从隐藏变为显示时重播入场动画，文本切换不闪烁。 */
    if (wasHidden) {
      el.prompt.style.animation = 'none';
      void el.prompt.offsetWidth;
      el.prompt.style.animation = '';
    }
  }

  function objective(text, near) {
    if (!el.objective) return;
    near = !!near;
    if (text === objectiveCache && near === objectiveNear) return;
    objectiveCache = text;
    objectiveNear = near;
    el.objective.classList.toggle('on', near);
    if (el.objText.textContent !== text) el.objText.textContent = text;
  }

  /* 局内任务追踪：显示已接取任务与进度；空字符串隐藏 */
  function task(text) {
    if (!el.taskTrack) return;
    if (!text) {
      el.taskTrack.classList.add('hidden');
      if (el.taskText) el.taskText.textContent = '';
      return;
    }
    el.taskTrack.classList.remove('hidden');
    if (el.taskText) el.taskText.textContent = text;
  }

  function setCombatMode(on) {
    if (el.hud) el.hud.classList.toggle('hidden', !on);
    if (el.hitmark) el.hitmark.classList.toggle('hidden', !on);
    if (el.dmg) el.dmg.style.display = on ? '' : 'none';
    if (!on) setCursorVisible(false);
    document.body.classList.toggle('combat', !!on);
  }

  function setAimVisible(on) {
    if (el.hitmark) el.hitmark.classList.toggle('hidden', !on);
  }

  /* 游戏内鼠标指针：跟随虚拟鼠标坐标 */
  function setCursorVisible(on) {
    if (el.cursor) el.cursor.classList.toggle('hidden', !on);
    document.body.classList.toggle('show-game-cursor', !!on);
  }

  /* 命中标记 / 游戏内鼠标跟随鼠标位置 */
  function aimAt(x, y) {
    if (el.cursor) {
      el.cursor.style.left = x + 'px';
      el.cursor.style.top = y + 'px';
    }
    if (!el.hitmark) return;
    el.hitmark.style.left = x + 'px';
    el.hitmark.style.top = y + 'px';
  }

  /* 命中反馈：命中标记 */
  function hit(kill) {
    if (!el.hitmark) return;
    el.hitmark.classList.toggle('kill', !!kill);
    el.hitmark.classList.remove('on');
    void el.hitmark.offsetWidth;
    el.hitmark.classList.add('on');
    hitT = kill ? 0.2 : 0.12;
  }

  function end(win, info) {
    el.end.classList.remove('hidden');
    const abandon = info.reason === 'abandon';
    el.endTag.textContent = abandon ? '// ABORTED' : (win ? '// EXTRACTION' : '// SIGNAL LOST');
    el.endTag.className = 'end-tag' + (win ? '' : ' lose');

    let title = win ? '撤离成功' : (abandon ? '行动中止' : '信号中断');
    el.endTitle.textContent = title;
    el.endTitle.className = 'end-title ' + (win ? 'win' : 'lose');

    const time = UI.time(info.time);
    el.endBody.innerHTML =
      '<div><span>击杀</span><b>' + info.kills + '</b></div>' +
      '<div><span>拾取</span><b>' + info.loot + '</b></div>' +
      '<div><span>用时</span><b>' + time + '</b></div>' +
      '<div><span>数据</span><b class="' + (win ? 'amber' : '') + '">' +
        (win ? '+' + UI.fmt(info.data) + ' NB' : '0 NB') + '</b></div>' +
      '<div><span>物资价值</span><b>' + (win ? UI.fmt(info.haul) + ' NB' : '0 NB') + '</b></div>' +
      '<div><span>入库</span><b class="' + (win ? 'green' : '') + '">' +
        (win ? info.stored + ' 件' : '0 件') + '</b></div>';

    let note;
    if (win) {
      note = '数据 <b>+' + UI.fmt(info.data) + ' NB</b> 已入账 · ' +
        info.stored + ' 件物资已入库';
      if (info.overflow > 0) {
        note += ' · 仓库已满，' + info.overflow + ' 件自动分解为 ' + UI.fmt(info.overflowValue) + ' NB';
        const oe = info.overflowElements ? ITEMS.elementSummary(info.overflowElements) : '';
        if (oe) note += '，元素 +' + oe;
      }
    } else {
      const cause = info.reason === 'death' ? '生命体征归零。' : '你主动放弃了本次行动。';
      note = cause + '本局物资与未花完的数据全部丢失；账户、仓库和强化不受影响。';
    }
    if (info.dismantled > 0) note += '<br>局内分解 ' + UI.fmt(info.dismantled) + ' NB';
    el.endNote.innerHTML = note;

    if (info.contracts && info.contracts.length) {
      el.endContracts.textContent = '合约已完成待领取：' + info.contracts.join(' / ');
    } else {
      el.endContracts.textContent = '最佳带出记录 ' + UI.fmt(info.best) + ' NB';
    }
  }

  function hideEnd() { el.end.classList.add('hidden'); }

  function tick(dt) {
    if (!G.state || !G.state.player) return;
    fpsT += dt; fpsN++;
    if (fpsT > 0.4) { fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }
    const p = G.state.player;
    if (G.mode !== 'mission') return;
    /* 小地图每帧遍历所有敌人 / 物资 / 箱子；20Hz 足够，且能显著降低长局扫描。 */
    minimapT += dt;
    if (minimapT >= 0.05) {
      if (typeof MINIMAP !== 'undefined') MINIMAP.draw(minimapT);
      minimapT = 0;
    }
    updateDamageNumbers(dt);
    updateEdgeMarkers();
    updateStarMarkers();
    const camText = Math.round(G.state.cam.pitch) + '° · ' + fps + 'fps';
    if (camText !== camTextCache) {
      camTextCache = camText;
      el.camInfo.textContent = camText;
    }
    const dataText = p.infiniteData ? '∞' : UI.fmt(p.data);
    if (dataText !== dataTextCache) {
      dataTextCache = dataText;
      el.data.textContent = dataText;
    }
    updateSlots(p);
    updateGadgets(p);

    if (hitT > 0) {
      hitT -= dt;
      if (hitT <= 0) {
        if (el.hitmark) el.hitmark.classList.remove('on');
      }
    }
    const t = Math.floor(G.state.time);
    const timerText = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    if (el.timer && timerText !== timerTextCache) {
      timerTextCache = timerText;
      el.timer.textContent = timerText;
    }
    if (p.reload > 0) {
      el.reload.classList.remove('hidden');
      const dur = p.reloadDur || (WEAPONS[p.weapon].reload * p.reloadMul);
      el.reloadFill.style.width = (100 - (p.reload / dur) * 100) + '%';
    } else if (el.reload) {
      el.reload.classList.add('hidden');
    }
    if (el.reloadBtn) {
      const busy = p.reload > 0;
      const flag = busy ? '1' : '0';
      if (el.reloadBtn.dataset.busy !== flag) {
        el.reloadBtn.dataset.busy = flag;
        el.reloadBtn.textContent = busy ? '换弹中' : '换弹';
      }
    }
  }

  window.addEventListener('DOMContentLoaded', boot);

  return {
    vitals: vitals, mag: mag, reset: reset, kills: kills, loot: loot,
    data: data, prompt: prompt, setCombatMode: setCombatMode, setAimVisible: setAimVisible,
    setCursorVisible: setCursorVisible,
    aimAt: aimAt,
    objective: objective,
    task: task,
    buildSlots: buildSlots, updateSlots: updateSlots,
    buildGadgets: buildGadgets, updateGadgets: updateGadgets,
    extract: extract, respawn: respawn, damage: damage, toast: toast, hit: hit,
    damageNumber: damageNumber,
    end: end, hideEnd: hideEnd, tick: tick
  };
})();
