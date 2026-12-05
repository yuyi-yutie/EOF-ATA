'use strict';

/* ============================================================
   大厅 / 机库
   - 主界面：角色、当前配装摘要、出击
   - 仓库页：内嵌两个配装槽、弹夹与携带数据配置
   - 内页：仓库 / 制造 / 补给站 / 合约 / 档案
   ============================================================ */

const Lobby = (function () {
  const CHARS = [
    { key: 'scout', name: '潜行者', role: '标准型', desc: '均衡 · 视野清晰', color: '#6fa3a8' },
    { key: 'assault', name: '突击手', role: '突击型', desc: '厚重 · 装甲感强', color: '#d0b26a' },
    { key: 'tactical', name: '战术干员', role: '战术型', desc: '夜战装备 · 战术护甲', color: '#8d9aa3' },
    { key: 'scav', name: '拾荒者 · 灰鼠', role: '拾荒者', desc: '破烂兜帽 · 潜行', color: '#8a7656' },
    { key: 'raider', name: '拾荒者 · 暴徒', role: '拾荒者', desc: '废铁护甲 · 近战', color: '#a36a4f' },
    { key: 'veteran', name: '拾荒者 · 老油条', role: '拾荒者', desc: '旧风衣 · 捡漏', color: '#7f8474' },
    { key: 'specter', name: '特种干员 · 幽影', role: '特种型', desc: '长条目镜 · 夜战装甲', color: '#5fb8c9' },
    { key: 'ranger', name: '侦察队员 · 游隼', role: '侦察型', desc: '轻型护甲 · 琥珀条镜', color: '#93a06a' },
    { key: 'breacher', name: '破障队员 · 铁砧', role: '破障型', desc: '重型胸甲 · 破门工具', color: '#d07b44' },
    { key: 'juggernaut', name: '动力甲 · 铁壁', role: '重装型', desc: '全身动力装甲 · 反应堆背包', color: '#9aa3ad' },
    { key: 'vanguard', name: '动力甲 · 先锋', role: '突击型', desc: '白色装甲 · 推进背包', color: '#d8dde2' },
    { key: 'sentinel', name: '动力甲 · 哨戒', role: '哨戒型', desc: '琥珀条镜 · 警戒涂装', color: '#7f8f74' }
  ];
  const TABS = [
    { id: 'home', name: '机库' },
    { id: 'stash', name: '仓库' },
    { id: 'craft', name: '制造' },
    { id: 'shop', name: '躯体打印机' },
    { id: 'archive', name: '档案' }
  ];

  const el = {};
  let tab = 'home';
  let mags = [0, 0];
  let carry = 0;
  let character = 0;
  let chipPicker = -1;
  let weaponPicker = -1;
  let shieldChipPick = -1;
  let gadgetPick = -1;
  let mapPickTouched = false;
  let msgTimer = 0;
  let chipDrag = null, chipGhost = null, chipDragMovedAt = 0;
  let deviceKind = '';
  let deviceCloseTimer = 0;
  let deviceEnterTimer = 0;
  let deviceSwitchTimer = 0;
  let deviceSwitchInTimer = 0;
  let splitCloseTimer = 0;
  let splitRestoreTimer = 0;
  let switchIncoming = false;
  let splitPrimary = '';
  let splitPartner = '';

  const DEVICES = {
    armory: { title: '军械库', kicker: '// ARMORY', tab: 'armory' },
    printer: { title: '躯体打印机', kicker: '// BODY PRINTER', tab: 'shop', cls: 'device-printer' },
    storage: { title: '仓库', kicker: '// STORAGE', tab: 'stash' },
    fabricator: { title: '制造台', kicker: '// FABRICATOR', tab: 'craft' },
    comms: { title: '联络台', kicker: '// COMMS', tab: 'commsTasks' },
    teleporter: { title: '传送台', kicker: '// TELEPORTER', tab: 'home', cls: 'device-teleporter' }
  };

  /* 双向联动：split=true 左右并排；split=false 整块终端滑出切换。 */
  const LINKS = {
    fabricator: { kind: 'storage', split: true },
    storage: { kind: 'fabricator', split: true },
    armory: { kind: 'printer', split: true },
    printer: { kind: 'armory', split: true },
    comms: { kind: 'teleporter', split: false },
    teleporter: { kind: 'comms', split: false }
  };

  function init() {
    el.root = UI.$('lobby');
    el.tabs = UI.$('lobbyTabs');
    el.bank = UI.$('lobbyBank');
    el.best = UI.$('lobbyBest');
    el.chars = UI.$('lobbyChars');
    el.charName = UI.$('lobbyCharName');
    el.load = UI.$('lobbyLoad');
    el.gadgets = UI.$('lobbyGadgets');
    el.stashGadgets = UI.$('stashGadgets');
    el.carry = UI.$('lobbyCarry');
    el.carryMax = UI.$('lobbyCarryMax');
    el.cost = UI.$('lobbyCost');
    el.carryCost = UI.$('lobbyCarryCost');
    el.remain = UI.$('lobbyRemain');
    el.stashCount = UI.$('lobbyStashCount');
    el.stashValue = UI.$('lobbyStashValue');
    el.pick = UI.$('lobbyPick');
    el.summary = UI.$('lobbySummary');
    el.gotoStash = UI.$('gotoStash');
    el.start = UI.$('lobbyStart');
    el.warn = UI.$('lobbyWarn');
    el.msg = UI.$('lobbyMsg');
    el.mainMsg = UI.$('lobbyMainMsg');
    el.footHint = UI.$('lobbyFootHint');
    el.mapPick = UI.$('lobbyMapPick');
    el.mapCount = UI.$('lobbyMapCount');
    el.mapHint = UI.$('lobbyMapHint');
    el.deviceBar = UI.$('deviceBar');
    el.deviceTitle = UI.$('deviceTitle');
    el.deviceKicker = UI.$('deviceKicker');
    el.deviceSubtabs = UI.$('deviceSubtabs');
    el.deviceClose = UI.$('deviceClose');
    el.deviceBank = UI.$('deviceBank');
    el.main = UI.$('lobby').querySelector('.lobby-main');
    el.linkCta = UI.$('deviceLinkCta');
    el.linkCtaText = UI.$('deviceLinkCtaText');
    el.split = UI.$('deviceSplit');
    el.splitBarL = UI.$('deviceSideBarL');
    el.splitBodyL = UI.$('deviceSideBodyL');
    el.splitBarR = UI.$('deviceSideBarR');
    el.splitBodyR = UI.$('deviceSideBodyR');
    el.shields = UI.$('lobbyShields');
    el.shieldHint = UI.$('lobbyShieldHint');
    el.shieldChips = UI.$('lobbyShieldChips');
    el.shieldChipHint = UI.$('lobbyShieldChipHint');
    el.teleBriefType = UI.$('teleBriefType');
    el.teleBriefMap = UI.$('teleBriefMap');
    el.teleBriefFacts = UI.$('teleBriefFacts');
    el.tmChar = UI.$('tmChar');
    el.tmWeapon1 = UI.$('tmWeapon1');
    el.tmWeapon2 = UI.$('tmWeapon2');
    el.tmGadgets = UI.$('tmGadgets');
    el.tmShield = UI.$('tmShield');
    el.tmAmmo = UI.$('tmAmmo');
    el.tmMap = UI.$('tmMap');
    el.tmCost = UI.$('tmCost');
    el.tmFoot = UI.$('tmFoot');
    el.tmState = UI.$('teleManifestState');

    /* 旧机库界面不再作为启动入口；等装置交互时再显示 */
    reloadFromSave();
    buildTabs();
    buildChars();
    bindStatic();
    refreshMapPick();
    refreshBank();
    refresh();
    window.addEventListener('resize', function () {
      if (deviceKind === 'teleporter') refreshTeleporterBrief();
    });
  }

  /* ---------------- 结构 ---------------- */
  function buildTabs() {
    el.tabs.innerHTML = '';
    TABS.forEach(function (t) {
      const b = UI.el('button', 'tab', t.name);
      b.dataset.tab = t.id;
      b.addEventListener('click', function () { setTab(t.id); });
      el.tabs.appendChild(b);
    });
  }

  function buildChars() {
    el.chars.innerHTML = '';
    CHARS.forEach(function (c, i) {
      const d = UI.el('div', 'char-card');
      d.style.setProperty('--cc', c.color);
      d.innerHTML =
        '<span class="char-icon"><i></i></span>' +
        '<span class="char-meta">' +
          '<span class="char-name">' + c.name + '</span>' +
          '<span class="char-role">' + c.role + ' · ' + c.desc + '</span>' +
        '</span>' +
        '<span class="char-check">✓</span>';
      d.addEventListener('click', function () {
        character = i;
        Store.setChar(i);
        refresh();
      });
      el.chars.appendChild(d);
    });
  }

  function bindStatic() {
    el.start.addEventListener('click', launch);
    if (el.gotoStash) el.gotoStash.addEventListener('click', function () { setTab('stash'); });
    const trainingBtn = UI.$('lobbyTraining');
    if (trainingBtn) trainingBtn.addEventListener('click', function () {
      if (G.mode !== 'hall' && G.mode !== 'lobby') return;
      if (G.mode === 'hall' && deviceKind !== 'teleporter') return;
      if (typeof MOBILE !== 'undefined') MOBILE.enterGame();
      G.beginTestMap();
    });
    const editorBtn = UI.$('openMapEditor');
    if (editorBtn) editorBtn.addEventListener('click', function () {
      window.open('editor.html', '_blank', 'noopener');
    });
    if (el.mapPick) {
      el.mapPick.addEventListener('change', function () {
        mapPickTouched = true;
        if (typeof MAPSTORE !== 'undefined') MAPSTORE.setPicked(el.mapPick.value === 'random' ? '' : el.mapPick.value);
        updateMapHint();
        refreshTeleporterBrief();
      });
    }
    window.addEventListener('storage', function (e) {
      if (e && e.key && typeof MAPSTORE !== 'undefined' && e.key === MAPSTORE.KEY) refreshMapPick();
    });
    window.addEventListener('focus', refreshMapPick);
    UI.$('carryMinus').addEventListener('click', function () { addCarry(-CFG.CARRY_UNIT); });
    UI.$('carryPlus').addEventListener('click', function () { addCarry(CFG.CARRY_UNIT); });
    UI.$('carryAll').addEventListener('click', function () {
      carry = maxCarry();
      persistLoadout();
      refresh();
    });
    UI.$('contractReroll').addEventListener('click', function () { Contracts.reroll(); });
    UI.$('archiveWipe').addEventListener('click', onWipe);
    window.addEventListener('pointermove', onChipDragMove, { passive: false });
    window.addEventListener('pointerup', onChipDragUp);
    window.addEventListener('pointercancel', onChipDragUp);
    if (el.deviceClose) {
      el.deviceClose.addEventListener('click', function () {
        if (typeof G !== 'undefined' && G.closeDevicePanel) G.closeDevicePanel();
      });
    }
    if (el.linkCta) {
      el.linkCta.addEventListener('click', function () { onLinkCta(); });
    }
    window.addEventListener('keydown', function (e) {
      if (el.root.classList.contains('hidden')) return;
      if (el.root.classList.contains('device-mode')) {
        /* 装置界面里不响应机库的 Enter 出击；ESC 由大厅统一处理 */
        if (e.code === 'Enter') e.preventDefault();
        return;
      }
      if (e.code === 'Enter') { e.preventDefault(); launch(); }
      if (e.code === 'Escape' && tab !== 'home') setTab('home');
    });
  }

  /* ---------------- 地图 ---------------- */
  function refreshMapPick() {
    if (!el.mapPick || typeof MAPSTORE === 'undefined') return;
    const maps = MAPSTORE.list();
    const qsMap = (typeof QS !== 'undefined') ? QS.get('map') : '';
    const stored = MAPSTORE.picked();
    const current = mapPickTouched && el.mapPick.value ? el.mapPick.value : '';
    const wanted = current || qsMap || stored;
    el.mapPick.innerHTML = '';
    const random = UI.el('option');
    random.value = 'random';
    random.textContent = '程序化随机街区';
    el.mapPick.appendChild(random);
    maps.forEach(function (m) {
      const o = UI.el('option');
      o.value = m.id;
      o.textContent = m.name + ' · ' + m.cols + '×' + m.rows;
      el.mapPick.appendChild(o);
    });
    const exists = maps.some(function (m) { return m.id === wanted; });
    el.mapPick.value = exists ? wanted : 'random';
    if (exists) MAPSTORE.setPicked(wanted);
    if (el.mapCount) el.mapCount.textContent = maps.length + ' 张自定义';
    updateMapHint();
    refreshTeleporterBrief();
  }

  function refreshTeleporterBrief() {
    if (!el.teleBriefMap) return;
    const customId = el.mapPick ? el.mapPick.value : 'random';
    const isRandom = !customId || customId === 'random';
    const map = (!isRandom && typeof MAPSTORE !== 'undefined') ? MAPSTORE.get(customId) : null;
    if (el.teleBriefType) {
      el.teleBriefType.textContent = map ? (map.name + ' · 自定义') : '程序化随机街区';
    }
    drawBriefMap(map, isRandom);
    if (!el.teleBriefFacts) return;
    const houses = map && map.houses ? map.houses.length : 0;
    const enemies = map && map.enemies ? map.enemies.length : 0;
    const loot = map ? ((map.chests ? map.chests.length : 0) + (map.loot ? map.loot.length : 0)) : 0;
    const rows = [
      ['类型', map ? '自定义地图' : '随机街区'],
      ['尺寸', map ? (map.cols + ' × ' + map.rows + ' 格') : '44 × 44 格'],
      ['房屋', map ? houses + ' 栋' : '自动生成'],
      ['敌人刷新', map ? enemies + ' 组' : '动态'],
      ['物资点', map ? loot + ' 处' : '动态'],
      ['撤离方式', '信号撤离']
    ];
    el.teleBriefFacts.innerHTML = rows.map(function (r) {
      return '<span>' + r[0] + '</span><b>' + UI.esc(r[1]) + '</b>';
    }).join('');
  }

  /* 行动简报地图：按容器尺寸绘制，随机街区用街区式平面图 */
  let briefSeed = 0;

  function briefRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17; s >>>= 0;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  function briefPlan(cols, rows, seed) {
    const cells = new Uint8Array(cols * rows);
    const rnd = briefRng(seed);
    const margin = 2;
    /* 先铺满可通行区域，再把 BSP 街区挖成空地：得到不规则街道网络 */
    for (let z = margin; z < rows - margin; z++) {
      for (let x = margin; x < cols - margin; x++) cells[z * cols + x] = 1;
    }
    const leaves = [];
    function split(x0, z0, x1, z1, depth) {
      const w = x1 - x0 + 1, d = z1 - z0 + 1;
      if (depth >= 4 || Math.max(w, d) < 7 || Math.min(w, d) < 4 || rnd() < 0.05) {
        leaves.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
        return;
      }
      let vertical;
      if (w > d * 1.2) vertical = true;
      else if (d > w * 1.2) vertical = false;
      else vertical = rnd() < 0.5;
      const gap = rnd() < 0.55 ? 2 : 1;
      const minB = 4;
      if (vertical) {
        if (w < minB * 2 + gap) {
          leaves.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
          return;
        }
        let L = Math.round(w * (0.3 + rnd() * 0.4));
        L = Math.max(minB, Math.min(w - minB - gap, L));
        split(x0, z0, x0 + L - 1, z1, depth + 1);
        split(x0 + L + gap, z0, x1, z1, depth + 1);
      } else {
        if (d < minB * 2 + gap) {
          leaves.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
          return;
        }
        let L = Math.round(d * (0.3 + rnd() * 0.4));
        L = Math.max(minB, Math.min(d - minB - gap, L));
        split(x0, z0, x1, z0 + L - 1, depth + 1);
        split(x0, z0 + L + gap, x1, z1, depth + 1);
      }
    }
    split(margin, margin, cols - margin - 1, rows - margin - 1, 0);
    leaves.forEach(function (b) {
      for (let z = b.z0; z <= b.z1; z++) {
        for (let x = b.x0; x <= b.x1; x++) cells[z * cols + x] = 0;
      }
    });
    return cells;
  }

  function drawBriefMap(map, isRandom) {
    const box = el.teleBriefMap;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w < 24 || h < 24) {
      if (!box.dataset.retry) {
        box.dataset.retry = '1';
        requestAnimationFrame(function () {
          delete box.dataset.retry;
          drawBriefMap(map, isRandom);
        });
      }
      return;
    }
    if (!briefSeed) briefSeed = (Date.now() ^ 0x2f6b1a3d) >>> 0;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    if (!g) return;
    g.scale(dpr, dpr);

    const cols = map ? map.cols : 44;
    const rows = map ? map.rows : 44;
    const pad = 18;
    const s = Math.max(1, Math.min((w - pad * 2) / cols, (h - pad * 2) / rows));
    const ox = (w - cols * s) * 0.5;
    const oy = (h - rows * s) * 0.5;

    /* 底图 + 网格 */
    g.fillStyle = '#050a0c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(111, 216, 239, .06)';
    g.lineWidth = 1;
    for (let gx = (w % 26) * 0.5; gx < w; gx += 26) {
      g.beginPath(); g.moveTo(Math.round(gx) + .5, 0); g.lineTo(Math.round(gx) + .5, h); g.stroke();
    }
    for (let gy = (h % 26) * 0.5; gy < h; gy += 26) {
      g.beginPath(); g.moveTo(0, Math.round(gy) + .5); g.lineTo(w, Math.round(gy) + .5); g.stroke();
    }

    /* 可行走区域 */
    let cells;
    if (map && map.floor) {
      cells = new Uint8Array(cols * rows);
      for (let z = 0; z < rows; z++) {
        const line = String(map.floor[z] || '');
        for (let x = 0; x < cols; x++) cells[z * cols + x] = line.charAt(x) === '0' ? 0 : 1;
      }
    } else {
      cells = briefPlan(cols, rows, briefSeed);
    }
    for (let z = 0; z < rows; z++) {
      for (let x = 0; x < cols; x++) {
        if (!cells[z * cols + x]) continue;
        g.fillStyle = ((x * 7 + z * 13) % 11 < 3) ? 'rgba(33, 51, 59, .95)' : 'rgba(22, 35, 42, .95)';
        g.fillRect(ox + x * s, oy + z * s, Math.max(1, s - .35), Math.max(1, s - .35));
      }
    }
    /* 房间墙体 */
    g.strokeStyle = 'rgba(126, 168, 184, .34)';
    g.lineWidth = 1;
    g.beginPath();
    for (let z = 0; z < rows; z++) {
      for (let x = 0; x < cols; x++) {
        if (!cells[z * cols + x]) continue;
        const px = ox + x * s, pz = oy + z * s;
        if (x === 0 || !cells[z * cols + x - 1]) { g.moveTo(px + .5, pz); g.lineTo(px + .5, pz + s); }
        if (x === cols - 1 || !cells[z * cols + x + 1]) { g.moveTo(px + s - .5, pz); g.lineTo(px + s - .5, pz + s); }
        if (z === 0 || !cells[(z - 1) * cols + x]) { g.moveTo(px, pz + .5); g.lineTo(px + s, pz + .5); }
        if (z === rows - 1 || !cells[(z + 1) * cols + x]) { g.moveTo(px, pz + s - .5); g.lineTo(px + s, pz + s - .5); }
      }
    }
    g.stroke();

    function center(cx, cz) {
      return { x: ox + (cx + 0.5) * s, y: oy + (cz + 0.5) * s };
    }
    function nearestWalk(cx, cz) {
      cx = Math.round(cx); cz = Math.round(cz);
      const lim = Math.max(cols, rows);
      for (let r = 0; r < lim; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const x = cx + dx, z = cz + dz;
            if (x >= 0 && z >= 0 && x < cols && z < rows && cells[z * cols + x]) return { x: x, z: z };
          }
        }
      }
      return { x: cx, z: cz };
    }

    const spawnSrc = (map && map.playerSpawns && map.playerSpawns[0]) || nearestWalk(5, rows * 0.5);
    const sp = center(spawnSrc.x, spawnSrc.z);
    const scan = g.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, Math.max(w, h) * 0.62);
    scan.addColorStop(0, 'rgba(111, 216, 239, .16)');
    scan.addColorStop(0.45, 'rgba(111, 216, 239, .05)');
    scan.addColorStop(1, 'rgba(111, 216, 239, 0)');
    g.fillStyle = scan;
    g.fillRect(0, 0, w, h);

    /* 物资点 */
    const loot = [];
    if (map && map.chests && map.chests.length) {
      for (let i = 0; i < Math.min(8, map.chests.length); i++) loot.push(map.chests[i]);
    } else {
      const rnd = briefRng(briefSeed ^ 0x51f15e);
      for (let i = 0; i < 5; i++) loot.push(nearestWalk(4 + rnd() * (cols - 8), 4 + rnd() * (rows - 8)));
    }
    g.fillStyle = 'rgba(240, 176, 76, .85)';
    loot.forEach(function (l) {
      const p = center(l.x || 0, l.z || 0);
      g.fillRect(p.x - 1.6, p.y - 1.6, 3.2, 3.2);
    });

    /* 入场点 */
    g.fillStyle = '#f0b04c';
    g.beginPath();
    g.moveTo(sp.x, sp.y - 5);
    g.lineTo(sp.x + 4.2, sp.y + 3.2);
    g.lineTo(sp.x - 4.2, sp.y + 3.2);
    g.closePath();
    g.fill();

    /* 取景框 + 角标 */
    const bx = ox - 8, by = oy - 8, bw = cols * s + 16, bh = rows * s + 16;
    g.strokeStyle = 'rgba(111, 216, 239, .18)';
    g.lineWidth = 1;
    g.strokeRect(bx + .5, by + .5, bw, bh);
    const arm = Math.min(24, bw * 0.14, bh * 0.14);
    g.strokeStyle = 'rgba(111, 216, 239, .55)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(bx, by + arm); g.lineTo(bx, by); g.lineTo(bx + arm, by);
    g.moveTo(bx + bw - arm, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw, by + arm);
    g.moveTo(bx + bw, by + bh - arm); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw - arm, by + bh);
    g.moveTo(bx + arm, by + bh); g.lineTo(bx, by + bh); g.lineTo(bx, by + bh - arm);
    g.stroke();

    /* 两侧留白时补上图例与扫描信息 */
    const squareW = cols * s;
    if ((w - squareW) * 0.5 > 64) {
      g.font = '8px ui-monospace, SFMono-Regular, Consolas, monospace';
      const lx = 14, ly = oy + 12;
      g.fillStyle = 'rgba(111, 216, 239, .5)';
      g.fillText('LEGEND', lx, ly);
      const legend = [
        ['#f0b04c', 'IN  入场点'],
        ['#f0b04c', 'LT  物资点'],
        ['#7ea8b8', 'FL  可行走']
      ];
      for (let i = 0; i < legend.length; i++) {
        const yy = ly + 18 + i * 19;
        g.fillStyle = legend[i][0];
        g.fillRect(lx + 1, yy - 5, 4, 4);
        g.fillStyle = 'rgba(214, 226, 231, .7)';
        g.fillText(legend[i][1], lx + 11, yy);
      }
      const rx = w - 14;
      g.textAlign = 'right';
      g.fillStyle = 'rgba(111, 216, 239, .5)';
      g.fillText('SCAN', rx, ly);
      g.fillStyle = 'rgba(214, 226, 231, .7)';
      g.fillText(map ? 'CUSTOM' : 'PROCEDURAL', rx, ly + 18);
      g.fillStyle = 'rgba(111, 216, 239, .5)';
      g.fillText('SEED', rx, ly + 42);
      g.fillStyle = 'rgba(214, 226, 231, .7)';
      g.fillText(String(briefSeed % 1000000), rx, ly + 60);
      g.textAlign = 'left';
    }

    g.font = '8px ui-monospace, SFMono-Regular, Consolas, monospace';
    g.fillStyle = 'rgba(111, 216, 239, .66)';
    g.fillText('TAC-MAP // ' + cols + '×' + rows, 10, 14);
    g.textAlign = 'right';
    g.fillText(map ? 'CUSTOM SCAN' : 'PROCEDURAL SCAN', w - 10, 14);
    g.textAlign = 'left';
    g.fillStyle = 'rgba(240, 176, 76, .75)';
    g.fillText('IN', sp.x + 7, sp.y + 3);

    box.innerHTML = '';
    box.appendChild(cv);
  }

  function updateMapHint() {
    if (!el.mapHint || !el.mapPick) return;
    if (el.mapPick.value === 'random') {
      el.mapHint.textContent = '程序化随机街区 · 每局重新生成（房屋 + 街道）';
      return;
    }
    const m = (typeof MAPSTORE !== 'undefined') ? MAPSTORE.get(el.mapPick.value) : null;
    if (!m) {
      el.mapHint.textContent = '地图不存在，将回退到随机街区';
      return;
    }
    const v = MAPSTORE.validate(m);
    el.mapHint.textContent = m.name + ' · ' + m.cols + '×' + m.rows +
      (v.errors.length ? ' · ' + v.errors.length + ' 处错误' : ' · 校验通过');
  }

  /* ---------------- 状态 ---------------- */
  function setTab(name) {
    if (name === 'loadout') name = 'home';
    tab = name;
    if (splitPrimary) {
      refreshSplitPanels();
      return;
    }
    el.root.classList.toggle('pane-mode', name !== 'home');
    const books = el.tabs.children;
    for (let i = 0; i < books.length; i++) {
      books[i].classList.toggle('on', books[i].dataset.tab === name);
    }
    const panes = el.root.querySelectorAll('.tab-pane');
    for (let i = 0; i < panes.length; i++) {
      panes[i].classList.toggle('on', name !== 'home' && panes[i].id === 'pane' + name.charAt(0).toUpperCase() + name.slice(1));
    }
    if (name !== 'stash') { chipPicker = -1; weaponPicker = -1; }
    gadgetPick = -1;
    if (name === 'stash') Stash.refresh();
    if (name === 'craft') ChipShop.refresh();
    if (name === 'shop') Shop.refresh();
    if (name === 'contracts') Contracts.refresh();
    if (name === 'archive') {
      renderArchive();
      if (typeof Comms !== 'undefined' && Comms.showPage) Comms.showPage('archive');
    }
    if (name.indexOf('comms') === 0) {
      if (typeof Comms !== 'undefined') {
        Comms.refresh();
        if (Comms.showPage) Comms.showPage(name);
      }
    }
    if (name === 'armory' && typeof Armory !== 'undefined') Armory.refresh();
    refreshDeviceSubtabs();
    refresh();
  }

  function equipped() { return Store.loadout().weapons; }

  function magsCost() {
    const list = equipped();
    let sum = 0;
    for (let i = 0; i < 2; i++) {
      const item = list[i];
      if (!item) continue;
      const w = WEAPONS[item.weaponId];
      if (w) sum += (mags[i] || 0) * w.cost;
    }
    return sum;
  }

  function maxCarry() {
    const left = Store.bank() - magsCost();
    return Math.max(0, Math.floor(left / CFG.CARRY_UNIT) * CFG.CARRY_UNIT);
  }

  function addCarry(d) {
    carry = clamp(carry + d, 0, maxCarry());
    persistLoadout();
    refresh();
  }

  function totalCost() { return magsCost() + carry; }

  function persistLoadout() {
    const lo = Store.loadout();
    Store.setLoadout({ weapons: lo.weapons, mags: mags, carry: carry, gadgets: lo.gadgets });
  }

  function setMag(slot, d) {
    const lo = Store.loadout();
    if (!lo.weapons[slot]) return;
    mags[slot] = clamp((mags[slot] || 0) + d, 0, CFG.CARRY_MAX_MAGS);
    persistLoadout();
    refresh();
  }

  function refreshBank() {
    if (!el.bank) return;
    el.bank.textContent = UI.fmt(Store.bank());
    el.best.textContent = UI.fmt(Store.best());
    if (tab === 'stash') Stash.refresh();
    if (tab === 'craft') ChipShop.refresh();
    if (tab === 'shop') Shop.refresh();
    if (tab === 'contracts') Contracts.refresh();
    if (tab === 'armory' && typeof Armory !== 'undefined') Armory.refresh();
    if (splitPrimary) refreshSplitPanels();
    refresh();
  }

  /* ---------------- 装置终端 / 双向联动 ---------------- */
  function paneOfKind(kind) {
    const def = DEVICES[kind];
    if (!def || def.tab === 'home') return null;
    return UI.$('pane' + def.tab.charAt(0).toUpperCase() + def.tab.slice(1));
  }

  function restoreSplitPanes() {
    if (!el.main) return;
    [el.splitBodyL, el.splitBodyR].forEach(function (body) {
      if (!body) return;
      const panes = Array.prototype.slice.call(body.children).filter(function (n) {
        return n.classList && n.classList.contains('tab-pane');
      });
      panes.forEach(function (p) { el.main.appendChild(p); });
    });
  }

  function resetSplit() {
    if (splitPrimary) restoreSplitPanes();
    splitPrimary = '';
    splitPartner = '';
    if (el.root) el.root.classList.remove('device-split-mode', 'device-split-closing', 'device-restoring');
    if (el.split) el.split.classList.add('hidden');
    if (el.splitBarL) el.splitBarL.innerHTML = '';
    if (el.splitBarR) el.splitBarR.innerHTML = '';
  }

  function hideLinkCta() {
    if (el.linkCta) el.linkCta.classList.add('hidden');
  }

  function showLinkCta() {
    const link = LINKS[deviceKind];
    if (!link || !el.linkCta) { hideLinkCta(); return; }
    const def = DEVICES[link.kind];
    if (el.linkCtaText) {
      el.linkCtaText.textContent = (link.split ? '联动打开 · ' : '前往 · ') + (def ? def.title : link.kind);
    }
    el.linkCta.classList.remove('hidden');
  }

  function onLinkCta() {
    const link = LINKS[deviceKind];
    if (!link) return;
    if (link.split) openSplit(link.kind);
    else switchLinkedTerminal(link.kind);
  }

  function switchLinkedTerminal(kind) {
    if (deviceSwitchTimer) return;
    hideLinkCta();
    el.root.classList.add('device-switching-out');
    deviceSwitchTimer = setTimeout(function () {
      deviceSwitchTimer = 0;
      el.root.classList.remove('device-switching-out');
      switchIncoming = true;
      let switched = false;
      if (typeof G !== 'undefined' && G.switchHallDevice) switched = G.switchHallDevice(kind);
      if (!switched) openDevice(kind);
    }, 230);
  }

  function sideBarHtml(kind, side) {
    const def = DEVICES[kind];
    if (!def) return '';
    const subtabs = kind === 'armory' ? '<div class="device-side-subtabs" data-side-subtabs></div>' : '';
    return '' +
      '<div class="device-side-name"><span>' + UI.esc(def.kicker) + '</span><b>' + UI.esc(def.title) + '</b></div>' +
      subtabs +
      '<div class="device-side-money"><span>数据</span><b>' + UI.fmt(Store.bank()) + '</b><em>NB</em></div>' +
      '<button type="button" class="device-close" data-side-close="' + side + '">' +
        (side === 'left' ? '收起联动' : 'ESC 返回大厅') +
      '</button>';
  }

  function renderSideBar(side, kind) {
    const bar = side === 'left' ? el.splitBarL : el.splitBarR;
    if (!bar) return;
    bar.innerHTML = sideBarHtml(kind, side);
    const close = bar.querySelector('[data-side-close]');
    if (close) {
      close.addEventListener('click', function () {
        if (side === 'left') closeSplit();
        else if (typeof G !== 'undefined' && G.closeDevicePanel) G.closeDevicePanel();
      });
    }
    const box = bar.querySelector('[data-side-subtabs]');
    if (box && kind === 'armory' && typeof Progression !== 'undefined') {
      const views = [['overview', '熟练度']];
      Progression.WEAPON_CLASS_DEFS.forEach(function (c) { views.push([c.id, c.name]); });
      views.forEach(function (pair) {
        const b = UI.el('button', 'device-subtab armory-tab', pair[1]);
        b.type = 'button';
        b.dataset.armoryTab = pair[0];
        b.addEventListener('click', function () {
          if (typeof Armory !== 'undefined') Armory.setView(pair[0]);
          refreshSideBars();
        });
        box.appendChild(b);
      });
    }
  }

  function refreshSideBars() {
    if (!splitPrimary) return;
    [[el.splitBarL, splitPartner], [el.splitBarR, splitPrimary]].forEach(function (pair) {
      const bar = pair[0], kind = pair[1];
      if (!bar) return;
      const money = bar.querySelector('.device-side-money b');
      if (money) money.textContent = UI.fmt(Store.bank());
      if (kind === 'armory' && typeof Armory !== 'undefined') {
        const cur = Armory.view();
        bar.querySelectorAll('[data-armory-tab]').forEach(function (b) {
          b.classList.toggle('on', b.dataset.armoryTab === cur);
        });
      }
    });
  }

  function refreshSplitPanels() {
    if (!splitPrimary) return;
    const seen = {};
    [splitPrimary, splitPartner].forEach(function (kind) {
      if (!kind || seen[kind]) return;
      seen[kind] = 1;
      if (kind === 'storage' && typeof Stash !== 'undefined') Stash.refresh();
      else if (kind === 'fabricator' && typeof ChipShop !== 'undefined') ChipShop.refresh();
      else if (kind === 'armory' && typeof Armory !== 'undefined') Armory.refresh();
      else if (kind === 'printer' && typeof Shop !== 'undefined') Shop.refresh();
    });
    refreshSideBars();
  }

  function openSplit(partnerKind) {
    if (!deviceKind || splitPrimary || splitCloseTimer) return;
    const link = LINKS[deviceKind];
    if (!link || !link.split || link.kind !== partnerKind) return;
    const primaryPane = paneOfKind(deviceKind);
    const partnerPane = paneOfKind(partnerKind);
    if (!primaryPane || !partnerPane) return;

    clearTimeout(splitRestoreTimer);
    splitRestoreTimer = 0;
    el.root.classList.remove('device-restoring');
    splitPrimary = deviceKind;
    splitPartner = partnerKind;
    el.splitBodyR.appendChild(primaryPane);
    el.splitBodyL.appendChild(partnerPane);
    const panes = el.root.querySelectorAll('.tab-pane');
    for (let i = 0; i < panes.length; i++) {
      panes[i].classList.toggle('on', panes[i] === primaryPane || panes[i] === partnerPane);
    }
    tab = DEVICES[splitPrimary].tab;
    renderSideBar('left', splitPartner);
    renderSideBar('right', splitPrimary);
    el.root.classList.add('device-split-mode');
    el.split.classList.remove('hidden');
    hideLinkCta();
    refreshSplitPanels();
  }

  function closeSplit() {
    if (!splitPrimary || splitCloseTimer) return;
    const primary = splitPrimary;
    el.root.classList.add('device-split-closing');
    splitCloseTimer = setTimeout(function () {
      splitCloseTimer = 0;
      el.root.classList.remove('device-split-closing');
      resetSplit();
      if (!deviceKind) return;
      setTab(DEVICES[deviceKind].tab);
      showLinkCta();
      el.root.classList.add('device-restoring');
      splitRestoreTimer = setTimeout(function () {
        splitRestoreTimer = 0;
        el.root.classList.remove('device-restoring');
      }, 360);
    }, 190);
    return primary;
  }

  /* ---------------- 装置终端 ---------------- */
  function openDevice(kind) {
    const def = DEVICES[kind];
    if (!def) return;
    clearTimeout(deviceCloseTimer);
    deviceCloseTimer = 0;
    clearTimeout(deviceEnterTimer);
    deviceEnterTimer = 0;
    clearTimeout(deviceSwitchTimer);
    deviceSwitchTimer = 0;
    clearTimeout(deviceSwitchInTimer);
    deviceSwitchInTimer = 0;
    clearTimeout(splitCloseTimer);
    splitCloseTimer = 0;
    clearTimeout(splitRestoreTimer);
    splitRestoreTimer = 0;
    resetSplit();
    el.root.classList.remove('device-switching-out', 'device-switched-in');
    hideLinkCta();
    const incoming = switchIncoming;
    switchIncoming = false;
    /* 每次重新打开联络台：清空上一轮聊天，不再恢复记录 */
    if (kind === 'comms' && typeof Comms !== 'undefined' && Comms.resetChats) Comms.resetChats();
    deviceKind = kind;
    el.root.classList.remove('hidden', 'device-closing');
    el.root.classList.add('device-mode');
    if (incoming) {
      /* 联络台 ↔ 传送台：旧终端向左滑出，新终端从右侧滑入 */
      el.root.classList.add('device-switched-in');
      deviceSwitchInTimer = setTimeout(function () {
        deviceSwitchInTimer = 0;
        el.root.classList.remove('device-switched-in');
      }, 380);
    } else {
      el.root.classList.add('device-entering');
      deviceEnterTimer = setTimeout(function () {
        deviceEnterTimer = 0;
        el.root.classList.remove('device-entering');
      }, 300);
    }
    el.root.classList.remove('device-teleporter', 'device-printer', 'device-tech');
    el.root.classList.toggle('device-comms', kind === 'comms');
    el.root.classList.toggle('device-tech', kind === 'armory' || kind === 'printer');
    if (def.cls) el.root.classList.add(def.cls);
    if (el.deviceBar) el.deviceBar.classList.remove('hidden');
    if (el.deviceTitle) el.deviceTitle.textContent = def.title;
    if (el.deviceKicker) el.deviceKicker.textContent = def.kicker;
    if (el.deviceSubtabs) {
      el.deviceSubtabs.innerHTML = '';
      if (kind === 'comms') {
        const pairs = [['commsTasks', '任务列表']];
        if (typeof Comms !== 'undefined' && Comms.NPCS) {
          Object.keys(Comms.NPCS).forEach(function (id) {
            const npc = Comms.NPCS[id];
            pairs.push(['comms' + id.charAt(0).toUpperCase() + id.slice(1), npc.name]);
          });
        }
        pairs.forEach(function (pair) {
          const b = UI.el('button', 'device-subtab comms-tab', pair[1]);
          b.type = 'button';
          b.dataset.deviceTab = pair[0];
          b.addEventListener('click', function () { setTab(pair[0]); });
          el.deviceSubtabs.appendChild(b);
        });
      } else if (kind === 'armory') {
        const views = [['overview', '熟练度']];
        Progression.WEAPON_CLASS_DEFS.forEach(function (c) { views.push([c.id, c.name]); });
        views.forEach(function (pair) {
          const b = UI.el('button', 'device-subtab armory-tab', pair[1]);
          b.type = 'button';
          b.dataset.armoryTab = pair[0];
          b.addEventListener('click', function () {
            if (typeof Armory !== 'undefined') Armory.setView(pair[0]);
            refreshDeviceSubtabs();
          });
          el.deviceSubtabs.appendChild(b);
        });
        if (typeof Armory !== 'undefined') Armory.setView('overview');
      }
    }
    setTab(def.tab);
    if (kind === 'teleporter') {
      shieldChipPick = -1;
      refreshMapPick();
      refreshTeleporterBrief();
      refresh();
    }
    if (kind === 'printer' && typeof Shop !== 'undefined') Shop.refresh();
    if (kind === 'storage' && typeof Stash !== 'undefined') Stash.refresh();
    if (kind === 'fabricator' && typeof ChipShop !== 'undefined') ChipShop.refresh();
    if (kind === 'comms' && typeof Comms !== 'undefined') Comms.refresh();
    if (kind === 'armory' && typeof Armory !== 'undefined') Armory.refresh();
    refreshDeviceSubtabs();
    showLinkCta();
  }

  function closeDevice(instant) {
    if (deviceKind === 'comms' && typeof Comms !== 'undefined' && Comms.resetChats) Comms.resetChats();
    deviceKind = '';
    if (!el.root) return;
    clearTimeout(deviceCloseTimer);
    clearTimeout(deviceEnterTimer);
    clearTimeout(deviceSwitchTimer);
    clearTimeout(deviceSwitchInTimer);
    clearTimeout(splitCloseTimer);
    clearTimeout(splitRestoreTimer);
    deviceEnterTimer = 0;
    deviceSwitchTimer = 0;
    deviceSwitchInTimer = 0;
    splitCloseTimer = 0;
    splitRestoreTimer = 0;
    switchIncoming = false;
    resetSplit();
    hideLinkCta();
    const finish = function () {
      deviceCloseTimer = 0;
      el.root.classList.add('hidden');
      el.root.classList.remove('device-mode', 'device-teleporter', 'device-printer', 'device-tech', 'device-comms', 'pane-mode', 'device-closing', 'device-entering', 'device-switching-out', 'device-switched-in', 'device-split-mode', 'device-split-closing', 'device-restoring');
      if (el.deviceBar) el.deviceBar.classList.add('hidden');
      if (el.deviceSubtabs) el.deviceSubtabs.innerHTML = '';
    };
    if (instant) { finish(); return; }
    el.root.classList.add('device-closing');
    deviceCloseTimer = setTimeout(finish, 230);
  }

  function refreshDeviceSubtabs() {
    if (splitPrimary) refreshSideBars();
    if (!el.deviceSubtabs) return;
    if (deviceKind === 'comms') {
      const buttons = el.deviceSubtabs.querySelectorAll('[data-device-tab]');
      for (let i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('on', buttons[i].dataset.deviceTab === tab);
      }
      return;
    }
    if (deviceKind === 'armory' && typeof Armory !== 'undefined') {
      const current = Armory.view();
      const buttons = el.deviceSubtabs.querySelectorAll('[data-armory-tab]');
      for (let i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('on', buttons[i].dataset.armoryTab === current);
      }
    }
  }

  /* ---------------- 渲染 ---------------- */
  function refresh() {
    if (!el.root) return;
    const bank = Store.bank();
    const lo = Store.loadout();
    const list = lo.weapons;
    const count = list.filter(Boolean).length;

    el.bank.textContent = UI.fmt(bank);
    if (el.deviceBank) el.deviceBank.textContent = UI.fmt(bank);
    el.best.textContent = UI.fmt(Store.best());
    el.pick.textContent = count + ' / 2';
    el.charName.textContent = CHARS[character] ? CHARS[character].name : '潜行者';

    for (let i = 0; i < el.chars.children.length; i++) {
      el.chars.children[i].classList.toggle('on', i === character);
    }

    renderLoadout(list);
    renderSummary(list);
    renderShields();
    renderShieldChips();
    if (el.tmShield) el.tmShield.textContent = Store.shieldProfile().name;

    const cap = maxCarry();
    if (carry > cap) carry = cap;
    if (carry % CFG.CARRY_UNIT !== 0) carry = Math.floor(carry / CFG.CARRY_UNIT) * CFG.CARRY_UNIT;
    el.carry.textContent = UI.fmt(carry);
    el.carryMax.textContent = '上限 ' + UI.fmt(cap) + ' NB';

    const magCost = magsCost();
    const cost = magCost + carry;
    el.cost.textContent = UI.fmt(cost);
    el.carryCost.textContent = UI.fmt(carry);
    el.remain.textContent = UI.fmt(Math.max(0, bank - cost));
    el.stashCount.textContent = Store.stashCount();
    el.stashValue.textContent = UI.fmt(Store.stashValue());

    renderGadgets();

    el.start.classList.toggle('dis', cost > bank);

    let warn = '';
    if (count === 0) warn = '未携带武器 · 空手入局后可搜刮武器并当场装备';
    else if (magCost > bank) warn = '数据不足，减少弹夹配给';
    else if (carry > 0 && carry > maxCarry()) warn = '携带数据超出可用额度';
    else if (count > 0 && list.every(function (it, k) { return !it || !(mags[k] || 0); })) warn = '未配给弹夹：进局后需用数据压装';
    else if (carry === 0) warn = '未携带数据：局内需先搜刮分解';
    el.warn.textContent = warn;

    renderManifest(list, cost, warn);
  }

  function renderManifest(list, cost, warn) {
    if (!el.tmChar) return;
    const ch = CHARS[character] || CHARS[0];
    const w1 = list[0] ? WEAPONS[list[0].weaponId] : null;
    const w2 = list[1] ? WEAPONS[list[1].weaponId] : null;
    const gset = Store.loadout().gadgets || [];
    const gadgets = [];
    for (let i = 0; i < gset.length; i++) {
      const gd = gset[i] ? GADGET_BY_ID[gset[i]] : null;
      if (gd) gadgets.push(gd.name);
    }
    let mapName = '随机街区';
    const picked = el.mapPick ? el.mapPick.value : 'random';
    if (picked && picked !== 'random' && typeof MAPSTORE !== 'undefined') {
      const m = MAPSTORE.get(picked);
      if (m) mapName = m.name;
    }
    const ammo = (mags[0] || 0) + (mags[1] || 0);

    el.tmChar.textContent = ch.name;
    el.tmWeapon1.textContent = w1 ? w1.name : '未配置';
    el.tmWeapon2.textContent = w2 ? w2.name : '未配置';
    el.tmGadgets.textContent = gadgets.length ? gadgets.join(' / ') : '未配置';
    el.tmAmmo.textContent = ammo + ' 匣';
    el.tmMap.textContent = mapName;
    el.tmCost.textContent = UI.fmt(cost) + ' NB';
    if (el.tmWeapon1) el.tmWeapon1.classList.toggle('tm-missing', !w1);
    if (el.tmWeapon2) el.tmWeapon2.classList.toggle('tm-missing', !w2);
    if (el.tmGadgets) el.tmGadgets.classList.toggle('tm-missing', !gadgets.length);
    if (el.tmState) {
      el.tmState.textContent = warn ? '需调整' : '就绪';
      el.tmState.classList.toggle('bad', !!warn);
    }
    if (el.tmFoot) el.tmFoot.textContent = warn || '确认配置后即可传送到设施入口';
  }

  function renderLoadout(list) {
    if (!el.load) return;
    el.load.innerHTML = '';
    for (let slot = 0; slot < 2; slot++) {
      const item = list[slot];
      const row = UI.el('div', 'load-row' + (item ? '' : ' empty'));
      row.dataset.eqSlot = slot;
      if (!item) {
        row.innerHTML =
          '<div class="lr-empty-slot">' +
            '<span>空配装槽</span>' +
            '<em>点击从仓库选择武器</em>' +
          '</div>';
        row.addEventListener('click', function () {
          weaponPicker = weaponPicker === slot ? -1 : slot;
          chipPicker = -1;
          refresh();
        });
      } else {
        const wi = item.weaponId;
        const w = WEAPONS[wi];
        const n = mags[slot] || 0;
        const chips = Store.weaponChips(slot);
        row.style.setProperty('--wc', w.color);
        row.innerHTML =
          '<div class="lr-body">' +
            '<div class="lr-art">' + (typeof WeaponView !== 'undefined' ? WeaponView.svg(wi) : '') + '</div>' +
            '<div class="lr-content">' +
              '<div class="lr-main">' +
                '<span class="lr-tag">' + w.tag + '</span>' +
                '<span class="lr-name">' + w.name + '</span>' +
                (typeof Progression !== 'undefined' ? Progression.badgeHtml(wi, { compact: true }) : '') +
                '<button class="lr-unequip" data-unequip>卸下</button>' +
                '<button class="lr-btn" data-a="-">−</button>' +
                '<span class="lr-num">' + n + '</span>' +
                '<button class="lr-btn" data-a="+">+</button>' +
                '<span class="lr-cost">' + (n * w.cost) + ' NB</span>' +
              '</div>' +
              '<div class="lr-chips">' +
                '<span class="lr-chiplabel">芯片</span>' +
                chipSlotsHtml(chips, wi) +
                '<span class="lr-modtext">' + Store.modsSummary(slot) + '</span>' +
              '</div>' +
            '</div>' +
          '</div>';
        if (typeof ItemTip !== 'undefined') {
          ItemTip.bind(row, item, { touch: false, showElements: true });
        }
        row.querySelector('[data-unequip]').addEventListener('click', function (e) {
          e.stopPropagation();
          unequipWeapon(slot);
        });
        row.addEventListener('pointerdown', function (e) {
          if (e.target.closest('button')) return;
          if (typeof WeaponDrag === 'undefined') return;
          WeaponDrag.start(e, {
            weaponId: wi,
            name: w.name,
            color: w.color,
            onDrop: function (x, y) {
              const grid = document.getElementById('stashGrid');
              if (!grid) return;
              const r = grid.getBoundingClientRect();
              if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) unequipWeapon(slot);
            }
          });
        });
        row.querySelector('[data-a="-"]').addEventListener('click', function () { setMag(slot, -1); });
        row.querySelector('[data-a="+"]').addEventListener('click', function () { setMag(slot, 1); });
        const slotBtns = row.querySelectorAll('[data-chip-slot]');
        for (let b = 0; b < slotBtns.length; b++) {
          (function (btn) {
            const ci = parseInt(btn.getAttribute('data-chip-slot'), 10);
            if (chips[ci] && typeof ItemTip !== 'undefined') {
              ItemTip.bind(btn, ITEMS.makeChipItem(chips[ci]), { touch: false, showElements: true });
            }
            btn.addEventListener('pointerdown', function (e) {
              if (!chips[ci] || (e.pointerType === 'mouse' && e.button !== 0)) return;
              chipDrag = {
                wslot: slot, ci: ci, entry: chips[ci],
                id: e.pointerId, sx: e.clientX, sy: e.clientY,
                moved: false
              };
            });
            btn.addEventListener('click', function (e) {
              e.stopPropagation();
              if (performance.now() - chipDragMovedAt < 260) {
                e.preventDefault();
                return;
              }
              if (chips[ci]) removeLobbyChip(slot, ci);
              else {
                chipPicker = chipPicker === slot ? -1 : slot;
                weaponPicker = -1;
                refresh();
              }
            });
          })(slotBtns[b]);
        }
      }
      el.load.appendChild(row);
      if (weaponPicker === slot) el.load.appendChild(buildWeaponPicker(slot));
      if (item && chipPicker === slot) el.load.appendChild(buildChipPicker(slot));
    }
  }

  function renderSummary(list) {
    if (!el.summary) return;
    let html = '';
    for (let slot = 0; slot < 2; slot++) {
      const item = list[slot];
      if (!item) {
        html += '<div class="summary-row empty"><span class="sr-slot">' + (slot + 1) + '</span><span class="sr-w">空配装槽</span></div>';
        continue;
      }
      const w = WEAPONS[item.weaponId];
      const chips = Store.weaponChips(slot);
      const maxChips = (typeof Progression !== 'undefined' && Progression.weaponChipSlots)
        ? Progression.weaponChipSlots(item.weaponId) : 3;
      html += '<div class="summary-row" style="--wc:' + w.color + '">' +
        '<span class="sr-slot">' + (slot + 1) + '</span>' +
        '<span class="sr-art">' + (typeof WeaponView !== 'undefined' ? WeaponView.svg(item.weaponId) : '') + '</span>' +
        '<span class="sr-w">' + w.name + '</span>' +
        (typeof Progression !== 'undefined' ? Progression.badgeHtml(item.weaponId, { compact: true }) : '') +
        '<span class="sr-c">芯 ' + chips.length + '/' + maxChips + '</span>' +
      '</div>';
    }
    el.summary.innerHTML = html;
  }

  function renderShields() {
    if (!el.shields) return;
    const current = Store.shield();
    const list = CFG.SHIELDS || [];
    el.shields.innerHTML = '';
    list.forEach(function (s) {
      const profile = Store.shieldProfileFor(s.id);
      const unlocked = Store.shieldUnlocked(s.id);
      const b = UI.el('button', 'shield-card' + (s.id === current ? ' on' : '') + (unlocked ? '' : ' locked'));
      b.type = 'button';
      b.style.setProperty('--sc', s.color || '#6fd8ef');
      b.setAttribute('aria-pressed', s.id === current ? 'true' : 'false');
      b.disabled = !unlocked;
      b.title = unlocked ? (s.desc || '') : '需要在躯体科技树解锁「' + s.name + '」';
      let stats = profile.max + ' 耐久 · ' + profile.slots + ' 插槽';
      if (profile.reduction > 0) stats += ' · 免伤 ' + Math.round(profile.reduction * 100) + '%';
      if (profile.penetration > 0) stats += ' · 穿透 ' + Math.round(profile.penetration * 100) + '%';
      stats += profile.regen ? ' · 自动恢复' : ' · 不恢复';
      b.innerHTML =
        '<span class="sc-top"><b>' + UI.esc(s.name) + '</b>' +
          (unlocked ? '' : '<span class="sc-lock">未解锁</span>') +
          '<em>' + UI.esc(s.short || '') + '</em></span>' +
        '<span class="sc-stats">' + UI.esc(stats) + '</span>';
      if (unlocked) {
        b.addEventListener('click', function () {
          const id = Store.setShield(s.id);
          shieldChipPick = -1;
          msg(id === 'exoskeleton' ? '已装备外骨骼 · 局内不恢复护盾' : '已装备先锋盾');
          refresh();
        });
      }
      el.shields.appendChild(b);
    });
    if (el.shieldHint) {
      const p = Store.shieldProfile();
      el.shieldHint.textContent = p.id === 'exoskeleton'
        ? '外骨骼：30% 伤害穿透到躯体，局内不恢复。'
        : '先锋盾：脱战后自动恢复；插槽需要通过躯体科技解锁。';
    }
  }

  function shieldChipCompatible(id) {
    return Store.stash().filter(function (it) {
      return it.kind === 'chip' && ITEMS.chipFitsShield(it, id);
    });
  }

  function renderShieldChips() {
    if (!el.shieldChips) return;
    const id = Store.shield();
    const slots = Store.shieldChipSlots(id);
    const chips = Store.shieldChips(id);
    el.shieldChips.innerHTML = '';
    if (slots <= 0) {
      if (el.shieldChipHint) {
        el.shieldChipHint.textContent = id === 'exoskeleton'
          ? '外骨骼需要科技解锁插槽。'
          : '先锋盾初始 0 插槽，需要在躯体科技树点出「先锋盾插槽+1」。';
      }
      return;
    }
    if (el.shieldChipHint) {
      const compatible = shieldChipCompatible(id).length;
      el.shieldChipHint.textContent = '护盾插槽 ' + chips.length + ' / ' + slots +
        (compatible ? ' · 仓库有 ' + compatible + ' 块可装芯片' : ' · 当前没有可用的躯体芯片');
    }
    for (let i = 0; i < slots; i++) {
      const c = chips[i];
      const def = c ? CHIP_BY_ID[c.chipId] : null;
      const b = UI.el('button', 'shield-chip-slot' + (def ? ' on' : ''));
      b.type = 'button';
      b.innerHTML = def ? UI.chipTile(c) : '<span class="plus">+</span>';
      b.title = def ? '卸下护盾芯片' : '安装躯体芯片';
      (function (slot) {
        b.addEventListener('click', function () {
          if (chips[slot]) {
            const r = Store.uninstallShieldChip(id, slot);
            msg(r.msg);
            shieldChipPick = -1;
            refresh();
            return;
          }
          const list = shieldChipCompatible(id);
          if (!list.length) {
            msg('暂无可用躯体芯片 · 当前还没有设计躯体芯片');
            return;
          }
          shieldChipPick = shieldChipPick === slot ? -1 : slot;
          refresh();
        });
      })(i);
      el.shieldChips.appendChild(b);
    }
    if (shieldChipPick >= 0 && shieldChipPick < slots) {
      el.shieldChips.appendChild(buildShieldChipPicker(id));
    }
  }

  function buildShieldChipPicker(id) {
    const box = UI.el('div', 'chip-picker shield-chip-picker');
    const list = shieldChipCompatible(id);
    box.appendChild(UI.el('div', 'cp-head', '选择要装入护盾的躯体芯片'));
    if (!list.length) {
      box.appendChild(UI.el('div', 'cp-empty', '仓库里没有可安装的躯体芯片'));
      return box;
    }
    list.forEach(function (it) {
      const def = CHIP_BY_ID[it.chipId];
      const b = UI.el('button', 'cp-item');
      b.type = 'button';
      b.innerHTML = UI.chipTile(it) + '<span class="cp-name">' + UI.esc(it.name) + '</span>';
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        const r = Store.installShieldChip(id, it);
        msg(r.msg);
        if (r.ok) shieldChipPick = -1;
        refresh();
      });
      box.appendChild(b);
    });
    return box;
  }

  /* ---------------- 战术道具配置 ---------------- */
  const GADGET_KEYS = ['Q', 'E'];

  function renderGadgetInto(box) {
    if (!box) return;
    const list = Store.loadout().gadgets || [null, null];
    box.innerHTML = '';
    for (let slot = 0; slot < 2; slot++) {
      const id = list[slot];
      const g = id ? GADGET_BY_ID[id] : null;
      const b = UI.el('button', 'gadget-config' + (g ? '' : ' empty') +
        (gadgetPick === slot ? ' picking' : ''));
      b.type = 'button';
      if (g) b.style.setProperty('--gc', g.color);
      b.innerHTML = g
        ? '<span class="gc-key">' + GADGET_KEYS[slot] + '</span>' +
          '<span class="gc-body">' +
            '<span class="gc-name">' + g.name + '</span>' +
            '<span class="gc-meta">' + g.tag + ' · ' + g.cost + ' NB · 冷却 ' + g.cooldown + 's</span>' +
          '</span>'
        : '<span class="gc-key">' + GADGET_KEYS[slot] + '</span>' +
          '<span class="gc-body">' +
            '<span class="gc-name">空道具槽</span>' +
            '<span class="gc-meta">点击选择道具</span>' +
          '</span>';
      (function (s) {
        b.addEventListener('click', function () {
          gadgetPick = gadgetPick === s ? -1 : s;
          refresh();
        });
      })(slot);
      box.appendChild(b);
    }
    if (gadgetPick >= 0) box.appendChild(buildGadgetPicker(gadgetPick));
  }

  function renderGadgets() {
    renderGadgetInto(el.gadgets);
    renderGadgetInto(el.stashGadgets);
  }

  function buildGadgetPicker(slot) {
    const box = UI.el('div', 'gadget-picker');
    const cur = (Store.loadout().gadgets || [])[slot] || null;
    box.appendChild(UI.el('div', 'gp-head', '选择 ' + GADGET_KEYS[slot] + ' 槽道具'));
    GADGETS.forEach(function (g) {
      const b = UI.el('button', 'gadget-pick' + (cur === g.id ? ' on' : ''));
      b.type = 'button';
      b.style.setProperty('--gc', g.color);
      b.innerHTML =
        '<i></i>' +
        '<span class="gp-name">' + g.name + '</span>' +
        '<span class="gp-meta">' + g.tag + ' · 使用 ' + g.cost + ' NB · 冷却 ' + g.cooldown + 's</span>' +
        '<span class="gp-desc">' + g.desc + '</span>';
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        assignGadget(slot, g.id);
      });
      box.appendChild(b);
    });
    const none = UI.el('button', 'gadget-pick none' + (cur ? '' : ' on'), '不携带道具');
    none.type = 'button';
    none.addEventListener('click', function (e) {
      e.stopPropagation();
      assignGadget(slot, null);
    });
    box.appendChild(none);
    return box;
  }

  function assignGadget(slot, id) {
    const next = (Store.loadout().gadgets || [null, null]).slice();
    if (id) {
      /* 同一种道具只能占一个槽：配置到新槽时清掉旧槽 */
      for (let i = 0; i < 2; i++) {
        if (i !== slot && next[i] === id) next[i] = null;
      }
    }
    next[slot] = id || null;
    Store.setGadgets(next);
    gadgetPick = -1;
    refresh();
    if (id && GADGET_BY_ID[id]) {
      msg(GADGET_BY_ID[id].name + ' 已配置到 ' + GADGET_KEYS[slot] + ' 槽');
    } else {
      msg(GADGET_KEYS[slot] + ' 槽已清空');
    }
  }

  function chipSlotsHtml(chips, wi) {
    const maxChips = (typeof Progression !== 'undefined' && Progression.weaponChipSlots)
      ? Progression.weaponChipSlots(wi) : 3;
    let out = '';
    for (let i = 0; i < maxChips; i++) {
      const c = chips[i];
      const def = c ? CHIP_BY_ID[c.chipId] : null;
      out += '<button type="button" class="lchip' + (def ? ' on' : '') + '"' +
        ' data-chip-slot="' + i + '">' +
        (def ? UI.chipTile(c) : '+') +
        '</button>';
    }
    return out;
  }

  function buildWeaponPicker(slot) {
    const box = UI.el('div', 'chip-picker weapon-picker');
    const list = Store.stash().filter(function (it) {
      return it.kind === 'weapon';
    });
    if (!list.length) {
      box.innerHTML = '<div class="cp-head">选择仓库武器</div>' +
        '<div class="cp-empty">仓库里没有可装备的武器 · 可在制造页制造或进局搜刮</div>';
      return box;
    }
    box.appendChild(UI.el('div', 'cp-head', '选择仓库武器 · 放入配装槽 ' + (slot + 1)));
    list.forEach(function (it) {
      const w = WEAPONS[it.weaponId] || { name: it.name, tag: '武器', color: '#9aa4ad' };
      const b = UI.el('button', 'cp-item weapon-pick');
      b.style.setProperty('--cc', w.color);
      b.innerHTML =
        '<span class="cp-weapon-art">' + (typeof WeaponView !== 'undefined' ? WeaponView.svg(it.weaponId) : '') + '</span>' +
        '<span class="cp-name">' + w.name + '</span>' +
        '<span class="cp-desc">' + w.tag + ' · 芯片 ' + ((it.chips || []).length) + '/' +
          ((typeof Progression !== 'undefined' && Progression.weaponChipSlots)
            ? Progression.weaponChipSlots(it.weaponId) : 3) + '</span>' +
        '<span class="cp-val">' + it.value + ' NB</span>';
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        const r = Store.equipWeapon(slot, it);
        if (!r.ok) { msg(r.msg); return; }
        mags[slot] = 0;
        persistLoadout();
        weaponPicker = -1;
        refresh();
        Stash.refresh();
        msg(r.msg);
      });
      box.appendChild(b);
    });
    return box;
  }

  function buildChipPicker(loadoutSlot) {
    const box = UI.el('div', 'chip-picker');
    const eq = Store.loadout().weapons[loadoutSlot];
    const wi = eq ? eq.weaponId : -1;
    const tag = WEAPONS[wi] ? WEAPONS[wi].tag : '';
    const chips = Store.stash().filter(function (it) {
      return it.kind === 'chip' && ITEMS.chipFitsWeapon(it, wi);
    });
    if (!chips.length) {
      box.innerHTML = '<div class="cp-head">选择芯片 · ' + tag + '可用</div>' +
        '<div class="cp-empty">仓库里没有可用于「' + tag + '」武器的芯片</div>';
      return box;
    }
    box.appendChild(UI.el('div', 'cp-head', '选择芯片 · ' + tag + '可用'));
    chips.forEach(function (it) {
      const def = CHIP_BY_ID[it.chipId] || { name: '芯片', desc: '', color: '#9aa4ad' };
      const tier = ITEMS.tier(it.tierId);
      const b = UI.el('button', 'cp-item');
      b.style.setProperty('--cc', def.color);
      b.style.setProperty('--qc', tier.color);
      b.innerHTML =
        '<i></i>' +
        '<span class="cp-name">' + def.name + '</span>' +
        '<span class="cp-desc"><b style="color:' + tier.color + '">' + tier.name + '</b> · ' + def.desc + '</span>' +
        '<span class="cp-val">' + it.value + ' NB</span>';
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        const r = Store.installChip(loadoutSlot, it);
        chipPicker = -1;
        msg(r.msg || (r.ok ? '芯片已装入' : '无法装入'));
        refresh();
        Stash.refresh();
      });
      box.appendChild(b);
    });
    return box;
  }

  function removeLobbyChip(loadoutSlot, chipSlot) {
    const r = Store.uninstallChip(loadoutSlot, chipSlot);
    chipPicker = -1;
    msg(r.msg || (r.ok ? '芯片已卸下' : '无法卸下'));
    refresh();
    Stash.refresh();
  }

  function makeChipDragGhost(entry) {
    if (chipGhost) return;
    const def = (typeof CHIP_BY_ID !== 'undefined' && CHIP_BY_ID[entry.chipId])
      ? CHIP_BY_ID[entry.chipId] : { name: '芯片', color: '#9aa4ad' };
    const it = (typeof ITEMS !== 'undefined') ? ITEMS.makeChipItem(entry) : null;
    chipGhost = UI.el('div', 'stash-drag-ghost');
    chipGhost.style.width = '36px';
    chipGhost.style.height = '36px';
    chipGhost.style.padding = '3px';
    chipGhost.style.setProperty('--qc', it ? ITEMS.colorOf(it) : def.color);
    chipGhost.style.setProperty('--cc', def.color);
    chipGhost.innerHTML = '<span class="gem"></span><span class="nm">' + UI.esc(def.name) + '</span>';
    document.body.appendChild(chipGhost);
  }

  function removeChipDragGhost() {
    if (chipGhost) chipGhost.remove();
    chipGhost = null;
  }

  function onChipDragMove(e) {
    if (!chipDrag || e.pointerId !== chipDrag.id) return;
    if (!chipDrag.moved &&
        Math.abs(e.clientX - chipDrag.sx) + Math.abs(e.clientY - chipDrag.sy) > 4) {
      chipDrag.moved = true;
      makeChipDragGhost(chipDrag.entry);
    }
    if (!chipDrag.moved) return;
    e.preventDefault();
    if (chipGhost) {
      chipGhost.style.left = (e.clientX - 18) + 'px';
      chipGhost.style.top = (e.clientY - 18) + 'px';
    }
  }

  function onChipDragUp(e) {
    if (!chipDrag || (e && e.pointerId !== undefined && e.pointerId !== chipDrag.id)) return;
    const d = chipDrag;
    chipDrag = null;
    removeChipDragGhost();
    if (!d.moved) return;
    chipDragMovedAt = performance.now();
    if (!e || e.type === 'pointercancel') return;
    const load = UI.$('lobbyLoad');
    const r = load ? load.getBoundingClientRect() : null;
    const inside = r && e.clientX >= r.left && e.clientX <= r.right &&
      e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) removeLobbyChip(d.wslot, d.ci);
  }

  function unequipWeapon(slot) {
    const r = Store.unequipWeapon(slot);
    msg(r.msg || (r.ok ? '武器已卸下' : '无法卸下'));
    if (r.ok) {
      mags[slot] = 0;
      persistLoadout();
    }
    refresh();
    Stash.refresh();
  }

  function msg(text) {
    if (el.msg) el.msg.textContent = text;
    if (el.mainMsg) el.mainMsg.textContent = text;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () {
      if (el.msg) el.msg.textContent = '';
      if (el.mainMsg) el.mainMsg.textContent = '';
    }, 2200);
  }

  /* ---------------- 出击 ---------------- */
  function launch() {
    if (G.mode !== 'lobby' && G.mode !== 'hall') return;
    if (G.mode === 'hall' && deviceKind !== 'teleporter') return;
    if (tab !== 'home') { setTab('home'); return; }
    const cost = totalCost();
    if (cost > Store.bank()) { msg('数据不足，无法配给'); return; }
    persistLoadout();
    if (typeof MOBILE !== 'undefined' && location.search.indexOf('selftest=1') < 0) MOBILE.enterGame();
    if (!Store.spend(cost)) { msg('数据不足，无法配给'); return; }
    Store.setChar(character);
    Store.save();

    const mapId = (el.mapPick && el.mapPick.value !== 'random') ? el.mapPick.value : '';
    el.root.classList.add('hidden');
    G.beginMission({
      data: carry,
      character: character,
      mapId: mapId || undefined
    });
  }

  function show() {
    el.root.classList.remove('hidden');
    reloadFromSave();
    refreshMapPick();
    setTab('home');
  }

  function reloadFromSave() {
    const lo = Store.loadout();
    mags = [lo.mags[0] | 0, lo.mags[1] | 0];
    carry = lo.carry;
    character = Store.char();
    chipPicker = -1;
    weaponPicker = -1;
    gadgetPick = -1;
    refresh();
  }

  function hide() {
    el.root.classList.add('hidden');
  }

  /* ---------------- 档案 ---------------- */
  let wipeArmed = false;
  function renderArchive() {
    const s = Store.stats();
    const set = function (id, v) { const n = UI.$(id); if (n) n.textContent = v; };
    set('arcRuns', s.runs);
    set('arcExtracts', s.extracts);
    set('arcDeaths', s.deaths);
    set('arcKills', UI.fmt(s.kills));
    set('arcLooted', UI.fmt(s.looted));
    set('arcDismantled', UI.fmt(s.dismantled));
    set('arcBestHaul', UI.fmt(s.bestHaul) + ' NB');
    set('arcBestKills', s.bestKills);
    set('arcTime', UI.time(s.time));
    const rate = s.runs ? Math.round(s.extracts / s.runs * 100) : 0;
    set('arcRate', rate + '%');

    const box = UI.$('arcAugs');
    if (box) {
      box.innerHTML = '';
      AUGMENTS.forEach(function (a) {
        const lv = Store.aug(a.id);
        const row = UI.el('div', 'arc-aug');
        row.style.setProperty('--ac', a.color);
        row.innerHTML =
          '<span class="aa-name">' + a.name + '</span>' +
          '<span class="aa-lv">Lv.' + lv + ' / ' + a.max + '</span>' +
          '<span class="aa-val">' + a.value(lv) + '</span>';
        box.appendChild(row);
      });
    }

    const loadBox = UI.$('arcLoadout');
    if (loadBox) {
      loadBox.innerHTML = '';
      const lo = Store.loadout();
      for (let i = 0; i < 2; i++) {
        const item = lo.weapons[i];
        const w = item ? WEAPONS[item.weaponId] : null;
        const row = UI.el('div', 'ar-row');
        row.innerHTML = w
          ? '<span>' + w.name + '</span><b>' + lo.mags[i] + ' 夹 · ' + w.cost + ' NB/夹</b>'
          : '<span>空配装槽</span><b>—</b>';
        loadBox.appendChild(row);
      }
      const carryRow = UI.el('div', 'ar-row');
      carryRow.innerHTML = '<span>携带数据</span><b>' + UI.fmt(lo.carry) + ' NB</b>';
      loadBox.appendChild(carryRow);
    }

    const kitBox = UI.$('arcKit');
    if (kitBox) {
      const list = Store.loadout().gadgets || [null, null];
      kitBox.innerHTML = [0, 1].map(function (slot) {
        const g = list[slot] ? GADGET_BY_ID[list[slot]] : null;
        return '<span>' + GADGET_KEYS[slot] + ' <b>' + (g ? g.name : '空') + '</b></span>';
      }).join('');
    }
    const stashLabel = UI.$('arcStashLabel');
    if (stashLabel) {
      stashLabel.textContent = '仓库 ' + Store.stashCells() + ' / ' +
        (CFG.STASH_COLS * CFG.STASH_ROWS) + ' 格';
    }
    const stashFill = UI.$('arcStashFill');
    if (stashFill) {
      stashFill.style.width = (Store.stashCells() / (CFG.STASH_COLS * CFG.STASH_ROWS) * 100) + '%';
    }

    const hist = UI.$('arcHistory');
    if (hist) {
      hist.innerHTML = '';
      const list = Store.history();
      if (!list.length) {
        hist.innerHTML = '<div class="arc-empty">还没有出击记录</div>';
      } else {
        list.forEach(function (h) {
          const row = UI.el('div', 'hist-row' + (h.win ? ' win' : ''));
          row.innerHTML =
            '<span class="hr-res">' + (h.win ? '撤离' : '失联') + '</span>' +
            '<span class="hr-k">击杀 ' + h.kills + '</span>' +
            '<span class="hr-l">物资 ' + h.loot + '</span>' +
            '<span class="hr-d">' + UI.fmt(h.data) + ' NB</span>' +
            '<span class="hr-v">' + UI.fmt(h.value) + ' NB</span>' +
            '<span class="hr-t">' + UI.time(h.time) + '</span>';
          hist.appendChild(row);
        });
      }
    }

    const camBox = UI.$('arcCam');
    if (camBox) {
      camBox.innerHTML = '';
      [55, 62, 70, 80, 90].forEach(function (p) {
        const b = UI.el('button', 'chip' + (Store.raw().settings.pitch === p ? ' on' : ''), p + '°');
        b.addEventListener('click', function () {
          Store.raw().settings.pitch = p;
          Store.save();
          renderArchive();
        });
        camBox.appendChild(b);
      });
    }

    const wipe = UI.$('archiveWipe');
    if (wipe) {
      wipe.textContent = wipeArmed ? '再次点击 · 确认清空' : '清空存档';
      wipe.classList.toggle('danger', wipeArmed);
    }
  }

  function onWipe() {
    if (!wipeArmed) {
      wipeArmed = true;
      renderArchive();
      UI.toast('再次点击清空全部存档', 'warn');
      setTimeout(function () { wipeArmed = false; renderArchive(); }, 4000);
      return;
    }
    wipeArmed = false;
    Store.reset();
    reloadFromSave();
    renderArchive();
    refreshBank();
    UI.toast('存档已重置', 'warn');
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  return {
    init: init, show: show, hide: hide, refresh: refresh, refreshBank: refreshBank,
    setTab: setTab, launch: launch, reloadFromSave: reloadFromSave,
    openDevice: openDevice, closeDevice: closeDevice,
    refreshDeviceSubtabs: refreshDeviceSubtabs,
    isDeviceOpen: function () { return !!deviceKind; },
    get device() { return deviceKind; },
    get picked() {
      return Store.loadout().weapons.map(function (it) { return it ? it.weaponId : -1; });
    }
  };
})();
