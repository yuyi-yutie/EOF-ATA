'use strict';

/* ============================================================
   战术地图（M）
   - 全屏俯视地图：地板 / 房屋墙 / 门 / 撤离信号区 / 玩家朝向
   - 点击地图标星；星标数量有限，可单独删除或清空
   - 星标数据由 HUD 读取：3D 视野内显示星形，视野外在屏幕边缘
     显示「星形 + 方向三角」
   ============================================================ */

const MapScreen = (function () {
  const MAX_STARS = 16;
  const TAU = Math.PI * 2;
  let stars = [];
  let el = {};
  let view = { w: 0, h: 0, s: 1, ox: 0, oy: 0, cols: 0, rows: 0 };
  let drawRetry = 0;
  let hoverIndex = -1;

  function $(id) { return document.getElementById(id); }

  function boot() {
    el = {
      root: $('mapScreen'),
      canvas: $('mapCanvas'),
      wrap: document.querySelector('.mapscreen-canvas-wrap'),
      list: $('mapStarList'),
      count: $('mapStarCount'),
      clear: $('mapClearStars'),
      close: $('mapCloseX')
    };
    if (!el.root || !el.canvas) return;
    el.ctx = el.canvas.getContext('2d');

    el.canvas.addEventListener('pointerdown', onPointerDown);
    el.canvas.addEventListener('pointermove', onPointerMove);
    el.canvas.addEventListener('pointerleave', function () {
      if (hoverIndex >= 0) { hoverIndex = -1; draw(); }
    });
    el.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    if (el.clear) {
      el.clear.addEventListener('click', function () {
        if (!stars.length) return;
        stars = [];
        sync();
      });
    }
    if (el.close) {
      el.close.addEventListener('click', function () {
        if (typeof G !== 'undefined' && G.closeMapScreen) G.closeMapScreen();
        else close();
      });
    }
    if (el.list) {
      el.list.addEventListener('click', function (e) {
        const btn = e.target && e.target.closest ? e.target.closest('[data-map-star-del]') : null;
        if (!btn) return;
        const i = btn.getAttribute('data-map-star-del') | 0;
        removeStar(i);
      });
    }
    window.addEventListener('resize', function () { if (isOpen()) draw(); });
  }

  function isOpen() {
    return !!(el.root && !el.root.classList.contains('hidden'));
  }

  function open() {
    if (!el.root || isOpen()) return;
    if (typeof G === 'undefined' || G.mode !== 'mission') return;
    const p = G.state && G.state.player;
    if (!p || p.dead) return;
    el.root.classList.remove('hidden');
    document.body.classList.add('map-open');
    if (typeof HUD !== 'undefined') HUD.setAimVisible(false);
    renderList();
    drawRetry = 0;
    requestAnimationFrame(function () { draw(); });
  }

  function close() {
    if (!el.root || !isOpen()) return;
    el.root.classList.add('hidden');
    document.body.classList.remove('map-open');
    hoverIndex = -1;
    if (typeof G !== 'undefined' && G.mode === 'mission' && G.state && G.state.player &&
        !G.state.player.dead && typeof HUD !== 'undefined') {
      HUD.setAimVisible(true);
    }
  }

  function toggle() {
    if (isOpen()) close();
    else open();
  }

  function reset() {
    stars = [];
    hoverIndex = -1;
    if (el.root) {
      el.root.classList.add('hidden');
      document.body.classList.remove('map-open');
    }
    renderList();
  }

  /* ---------------- 星标数据 ---------------- */
  function addStar(x, z) {
    if (!isFinite(x) || !isFinite(z)) return false;
    if (stars.length >= MAX_STARS) {
      if (typeof HUD !== 'undefined' && HUD.toast) HUD.toast('星标已满（最多 ' + MAX_STARS + ' 个）', 'warn');
      return false;
    }
    for (let i = 0; i < stars.length; i++) {
      if (Math.hypot(stars[i].x - x, stars[i].z - z) < 1.2) return false;
    }
    stars.push({ x: x, z: z });
    sync();
    return true;
  }

  function removeStar(i) {
    if (i < 0 || i >= stars.length) return;
    stars.splice(i, 1);
    sync();
  }

  function clearStars() {
    if (!stars.length) return;
    stars = [];
    sync();
  }

  function sync() {
    renderList();
    draw();
  }

  function renderList() {
    if (!el.count) return;
    el.count.textContent = String(stars.length);
    if (!el.list) return;
    if (!stars.length) {
      el.list.innerHTML = '<div class="mapscreen-empty">暂无标记 · 点击地图放置星标</div>';
      return;
    }
    const p = (typeof G !== 'undefined' && G.state && G.state.player) ? G.state.player : null;
    let html = '';
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const d = p ? Math.hypot(s.x - p.x, s.z - p.z) : 0;
      html += '<div class="map-star-row">' +
        '<i class="msr-star">★</i>' +
        '<b>#' + (i + 1) + '</b>' +
        '<span>' + Math.round(s.x) + ', ' + Math.round(s.z) + '</span>' +
        '<em>' + Math.round(d) + ' m</em>' +
        '<button type="button" class="msr-del" data-map-star-del="' + i + '" aria-label="删除标记">×</button>' +
        '</div>';
    }
    el.list.innerHTML = html;
  }

  /* ---------------- 屏幕坐标 / 地图坐标 ---------------- */
  function worldToMap(wx, wz) {
    return {
      x: view.ox + (wx / CFG.CELL) * view.s,
      y: view.oy + (wz / CFG.CELL) * view.s
    };
  }

  function mapToWorld(sx, sy) {
    return {
      x: ((sx - view.ox) / view.s) * CFG.CELL,
      z: ((sy - view.oy) / view.s) * CFG.CELL
    };
  }

  function starScreen(i) {
    const s = stars[i];
    return s ? worldToMap(s.x, s.z) : null;
  }

  function nearestStar(mx, my, r) {
    let best = -1, bd = r * r;
    for (let i = 0; i < stars.length; i++) {
      const p = starScreen(i);
      if (!p) continue;
      const d = (p.x - mx) * (p.x - mx) + (p.y - my) * (p.y - my);
      if (d <= bd) { bd = d; best = i; }
    }
    return best;
  }

  function canvasPoint(e) {
    const r = el.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onPointerDown(e) {
    if (!isOpen()) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    if (!view.s || !view.cols || !view.rows) { draw(); return; }
    const p = canvasPoint(e);
    const hit = nearestStar(p.x, p.y, 15);
    if (e.button === 2) {
      if (hit >= 0) removeStar(hit);
      return;
    }
    if (hit >= 0) { removeStar(hit); return; }
    const w = mapToWorld(p.x, p.y);
    if (w.x < 0 || w.z < 0 || w.x > view.cols * CFG.CELL || w.z > view.rows * CFG.CELL) return;
    addStar(w.x, w.z);
  }

  function onPointerMove(e) {
    if (!isOpen()) return;
    const p = canvasPoint(e);
    const hit = nearestStar(p.x, p.y, 15);
    if (hit !== hoverIndex) {
      hoverIndex = hit;
      el.canvas.style.cursor = hit >= 0 ? 'pointer' : 'crosshair';
      draw();
    }
  }

  /* ---------------- 绘制 ---------------- */
  function refreshSize() {
    const wrap = el.wrap || el.canvas;
    const r = wrap.getBoundingClientRect();
    const w = Math.max(0, Math.round(r.width));
    const h = Math.max(0, Math.round(r.height));
    if (w < 40 || h < 40) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (el.canvas.width !== bw || el.canvas.height !== bh) {
      el.canvas.width = bw;
      el.canvas.height = bh;
    }
    el.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view.w = w;
    view.h = h;
    return true;
  }

  function drawStar(g, x, y, r) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.5 + i * Math.PI / 5;
      const rr = i % 2 === 0 ? r : r * 0.44;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fillStyle = '#ffd166';
    g.strokeStyle = 'rgba(28, 22, 10, .9)';
    g.lineWidth = 1.2;
    g.shadowColor = 'rgba(255, 196, 74, .85)';
    g.shadowBlur = 8;
    g.fill();
    g.shadowBlur = 0;
    g.stroke();
  }

  function draw() {
    if (!isOpen() || !el.ctx) return;
    if (!refreshSize()) {
      if (drawRetry++ < 20) requestAnimationFrame(function () { draw(); });
      return;
    }
    drawRetry = 0;
    const g = el.ctx;
    const W = World.W, H = World.H;
    const w = view.w, h = view.h;
    if (!W || !H || !w || !h) return;

    const pad = 22;
    const s = Math.max(1, Math.min((w - pad * 2) / W, (h - pad * 2) / H));
    const ox = (w - W * s) * 0.5;
    const oy = (h - H * s) * 0.5;
    view.s = s; view.ox = ox; view.oy = oy; view.cols = W; view.rows = H;

    g.clearRect(0, 0, w, h);

    /* 背景与地砖 */
    g.fillStyle = '#04080a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b1418';
    g.fillRect(ox, oy, W * s, H * s);

    const houseSet = {};
    const houses = World.houses || [];
    for (let hi = 0; hi < houses.length; hi++) {
      const cells = houses[hi].cells || [];
      for (let ci = 0; ci < cells.length; ci++) {
        const c = cells[ci];
        houseSet[c.cx + ',' + c.cz] = 1;
      }
    }

    for (let cz = 0; cz < H; cz++) {
      for (let cx = 0; cx < W; cx++) {
        if (!World.isFloor(cx, cz)) continue;
        const alt = ((cx * 7 + cz * 13) % 11 < 3);
        const inHouse = houseSet[cx + ',' + cz];
        if (World.cityStyle) {
          if (World.isRoad && World.isRoad(cx, cz)) {
            const kind = World.roadKind ? World.roadKind(cx, cz) : 1;
            g.fillStyle = kind === 2
              ? (alt ? '#22252a' : '#1d2024')
              : (alt ? '#191d23' : '#15191e');
          } else if (World.isPlaza && World.isPlaza(cx, cz)) {
            g.fillStyle = alt ? '#433b31' : '#3c352c';
          } else {
            g.fillStyle = alt ? '#363633' : '#30302e';
          }
        } else {
          g.fillStyle = inHouse
            ? (alt ? '#1e2a30' : '#192329')
            : (alt ? '#101d22' : '#0d181d');
        }
        g.fillRect(ox + cx * s, oy + cz * s, Math.ceil(s), Math.ceil(s));
      }
    }

    /* 车道线 */
    if (World.cityStyle && World.laneMarks && World.laneMarks.length) {
      g.fillStyle = 'rgba(210, 198, 158, .55)';
      for (let i = 0; i < World.laneMarks.length; i++) {
        const m = World.laneMarks[i];
        const p = worldToMap(m.x, m.z);
        g.fillRect(p.x - (m.sx / CFG.CELL) * s * 0.5,
          p.y - (m.sz / CFG.CELL) * s * 0.5,
          Math.max(1, (m.sx / CFG.CELL) * s),
          Math.max(1, (m.sz / CFG.CELL) * s));
      }
    }

    /* 细网格 */
    g.strokeStyle = 'rgba(111, 180, 200, .055)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= W; x++) {
      g.moveTo(ox + x * s + .5, oy);
      g.lineTo(ox + x * s + .5, oy + H * s);
    }
    for (let z = 0; z <= H; z++) {
      g.moveTo(ox, oy + z * s + .5);
      g.lineTo(ox + W * s, oy + z * s + .5);
    }
    g.stroke();

    /* 房屋墙体：直接按世界坐标的墙段绘制，门洞自然留空 */
    g.fillStyle = '#56646e';
    for (let hi = 0; hi < houses.length; hi++) {
      const walls = houses[hi].walls || [];
      for (let wi = 0; wi < walls.length; wi++) {
        const wall = walls[wi];
        const c = Math.cos(wall.yaw), sn = Math.sin(wall.yaw);
        const pts = [
          [-wall.hx, -wall.hz], [wall.hx, -wall.hz],
          [wall.hx, wall.hz], [-wall.hx, wall.hz]
        ];
        g.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const wx = wall.x + c * pts[k][0] + sn * pts[k][1];
          const wz = wall.z - sn * pts[k][0] + c * pts[k][1];
          const p = worldToMap(wx, wz);
          if (k === 0) g.moveTo(p.x, p.y);
          else g.lineTo(p.x, p.y);
        }
        g.closePath();
        g.fill();
      }
    }

    /* 门：关闭时暗琥珀，打开时亮琥珀 */
    g.lineWidth = Math.max(1.2, s * 0.10);
    g.lineCap = 'round';
    for (let hi = 0; hi < houses.length; hi++) {
      const doors = houses[hi].doors || [];
      for (let di = 0; di < doors.length; di++) {
        const d = doors[di];
        const c = Math.cos(d.yaw), sn = Math.sin(d.yaw);
        const half = (d.rect ? d.rect.hx : 0.68);
        const a = worldToMap(d.x - c * half, d.z + sn * half);
        const b = worldToMap(d.x + c * half, d.z - sn * half);
        g.strokeStyle = d.open ? '#f0b04c' : '#806b42';
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
    }

    /* 撤离信号：等待投射时标信号点，投射后显示圆形撤离区 */
    const exfil = (typeof G !== 'undefined' && G.state && G.state.exfil) ? G.state.exfil : null;
    if (exfil && exfil.sent && exfil.phase !== 'idle') {
      const p = worldToMap(exfil.x, exfil.z);
      if (exfil.phase === 'active') {
        const pr = Math.max(5, (exfil.r / CFG.CELL) * s);
        g.beginPath();
        g.arc(p.x, p.y, pr, 0, TAU);
        g.fillStyle = 'rgba(111, 216, 239, .13)';
        g.fill();
        g.strokeStyle = 'rgba(111, 216, 239, .92)';
        g.lineWidth = 1.6;
        g.stroke();
        g.beginPath();
        g.arc(p.x, p.y, pr + 4, 0, TAU);
        g.strokeStyle = 'rgba(111, 216, 239, .28)';
        g.lineWidth = 1;
        g.stroke();
      } else {
        g.beginPath();
        g.arc(p.x, p.y, 7, 0, TAU);
        g.fillStyle = 'rgba(240, 176, 76, .20)';
        g.fill();
        g.strokeStyle = 'rgba(240, 176, 76, .95)';
        g.lineWidth = 1.6;
        g.stroke();
      }
      g.fillStyle = 'rgba(200, 240, 255, .94)';
      g.font = '9px ui-monospace, Consolas, monospace';
      g.textAlign = 'center';
      g.fillText(exfil.phase === 'active' ? 'EXFIL' : 'SIGNAL', p.x, p.y + 3);
    }

    /* 出生点 */
    if (World.spawn) {
      const p = worldToMap(World.spawn.x, World.spawn.z);
      g.strokeStyle = 'rgba(111, 216, 239, .8)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(p.x, p.y, Math.max(4, s * 0.32), 0, TAU);
      g.stroke();
      g.fillStyle = 'rgba(111, 216, 239, .9)';
      g.font = '8px ui-monospace, Consolas, monospace';
      g.textAlign = 'center';
      g.fillText('IN', p.x, p.y - Math.max(7, s * 0.5));
    }

    /* 玩家视野扇形 + 朝向 */
    const pl = (typeof G !== 'undefined' && G.state && G.state.player) ? G.state.player : null;
    if (pl) {
      const p = worldToMap(pl.x, pl.z);
      const yaw = (pl.headWorldYaw === undefined) ? pl.yaw : pl.headWorldYaw;
      const ang = Math.atan2(Math.cos(yaw), Math.sin(yaw));
      const half = (CFG.VISION.HALF_DEG || 60) * Math.PI / 180;
      const range = (CFG.VISION.RANGE / CFG.CELL) * s;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.arc(p.x, p.y, range, ang - half, ang + half);
      g.closePath();
      const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, range);
      grad.addColorStop(0, 'rgba(111, 216, 239, .20)');
      grad.addColorStop(1, 'rgba(111, 216, 239, 0)');
      g.fillStyle = grad;
      g.fill();

      g.save();
      g.translate(p.x, p.y);
      g.rotate(ang + Math.PI * 0.5);
      g.beginPath();
      g.moveTo(0, -7);
      g.lineTo(5.5, 6);
      g.lineTo(0, 3.4);
      g.lineTo(-5.5, 6);
      g.closePath();
      g.fillStyle = '#6fd8ef';
      g.strokeStyle = 'rgba(4, 10, 12, .9)';
      g.lineWidth = 1.2;
      g.fill();
      g.stroke();
      g.restore();
    }

    /* 星标 */
    for (let i = 0; i < stars.length; i++) {
      const p = starScreen(i);
      if (!p) continue;
      const hot = i === hoverIndex;
      drawStar(g, p.x, p.y, hot ? 9 : 7);
      g.fillStyle = 'rgba(255, 235, 180, .95)';
      g.font = '9px ui-monospace, Consolas, monospace';
      g.textAlign = 'left';
      g.fillText(String(i + 1), p.x + 8, p.y - 7);
    }

    /* 外框 / 北向 / 比例尺 */
    g.strokeStyle = 'rgba(111, 216, 239, .30)';
    g.lineWidth = 1;
    g.strokeRect(ox + .5, oy + .5, W * s - 1, H * s - 1);

    g.strokeStyle = 'rgba(111, 216, 239, .25)';
    g.beginPath();
    g.moveTo(ox + W * s * 0.5, oy + 12);
    g.lineTo(ox + W * s * 0.5, oy + 26);
    g.moveTo(ox + W * s * 0.5 - 4, oy + 16);
    g.lineTo(ox + W * s * 0.5, oy + 12);
    g.lineTo(ox + W * s * 0.5 + 4, oy + 16);
    g.stroke();
    g.fillStyle = 'rgba(160, 205, 218, .8)';
    g.font = '9px ui-monospace, Consolas, monospace';
    g.textAlign = 'center';
    g.fillText('N', ox + W * s * 0.5, oy + 36);

    const bar = (10 / CFG.CELL) * s;
    const bx = ox + W * s - bar - 12;
    const by = oy + H * s - 14;
    g.strokeStyle = 'rgba(180, 208, 216, .6)';
    g.beginPath();
    g.moveTo(bx, by - 4); g.lineTo(bx, by); g.lineTo(bx + bar, by); g.lineTo(bx + bar, by - 4);
    g.stroke();
    g.fillStyle = 'rgba(180, 208, 216, .65)';
    g.textAlign = 'center';
    g.fillText('10 m', bx + bar * 0.5, by - 7);
  }

  window.addEventListener('DOMContentLoaded', boot);

  return {
    open: open, close: close, toggle: toggle, isOpen: isOpen,
    reset: reset,
    addStar: addStar, removeStar: removeStar, clear: clearStars,
    stars: function () { return stars; },
    draw: draw
  };
})();
