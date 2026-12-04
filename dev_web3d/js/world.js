'use strict';

/* ============================================================
   世界：随机设施地图 + 静态几何
   网格 2m 一格，地图 88m x 88m
   ============================================================ */

const World = (function () {
  let W = 0, H = 0;
  let floor = null;        // Uint8Array
  let rooms = [];
  let spawn = { x: 0, z: 0 };
  let spawnYaw = 0;
  let pad = { x: 0, z: 0, r: CFG.EXTRACT_R, hold: CFG.EXTRACT_HOLD };
  let pads = [];
  let respawn = null;
  let test = null;
  let props = [];
  let wallGaps = [];
  let loot = [];
  let chests = [];
  let houses = [];
  let enemySpawns = [];
  let customMap = false;
  let floorPoints = [];
  let houseCellIndex = null;
  let pathWallEdges = null;
  let pathCornerBlocked = null;
  /* 2m 网格导航可走表：按标准 AI 半径预先排除木箱 / 设备 / 物资箱附近的格子，
     A* 不再把“穿箱子”当成可行路线。 */
  let navWalk = null;
  const NAV_RADIUS = 0.55;
  /* A* 复用缓冲区：避免每次寻路都分配 4 张全地图 typed array。 */
  let pathCap = 0;
  let pathG = null, pathF = null, pathParent = null, pathClosed = null, pathInOpen = null;
  let pathOpen = [];
  let mapId = '';
  let mapName = '';
  let procMap = null;      /* 最近一次程序化街区生成的数据（调试 / 校验用） */
  /* 程序化城市的道路 / 巷子 / 车道线；自定义地图为空，继续使用原先的地砖外观。 */
  let roadCells = null;    // key 'cx,cz' -> 1 主路 / 2 巷子
  let laneMarks = [];      // { x, z, sx, sz }
  let cityStyle = false;
  let plazaCells = null;   // key 'cx,cz' -> 1

  const CELL = CFG.CELL;

  function idx(cx, cz) { return cz * W + cx; }
  function inside(cx, cz) { return cx >= 0 && cz >= 0 && cx < W && cz < H; }
  function isFloor(cx, cz) { return inside(cx, cz) && floor[idx(cx, cz)] === 1; }

  function isFloorAt(x, z) {
    return isFloor(Math.floor(x / CELL), Math.floor(z / CELL));
  }
  function solidAtCell(cx, cz) { return !isFloor(cx, cz); }
  function isRoad(cx, cz) { return !!(roadCells && roadCells[cx + ',' + cz]); }
  function roadKind(cx, cz) { return roadCells ? (roadCells[cx + ',' + cz] || 0) : 0; }
  function isPlaza(cx, cz) { return !!(plazaCells && plazaCells[cx + ',' + cz]); }

  function worldToCell(x, z) {
    return { cx: Math.floor(x / CELL), cz: Math.floor(z / CELL) };
  }
  function cellCenter(cx, cz) {
    return { x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL };
  }

  let rngState = 1;
  function rnd() {
    rngState ^= rngState << 13; rngState >>>= 0;
    rngState ^= rngState >> 17;
    rngState ^= rngState << 5; rngState >>>= 0;
    return (rngState >>> 0) / 4294967296;
  }
  function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }

  /* 物资箱内容：先决定出 0–2 块芯片，再用普通物资填满。
     芯片固定 1×1，能塞进 4×4 箱子的任何空位。 */
  function fillChest(ch, luck) {
    let guard = 0;
    const chipN = rnd() < 0.62 ? (rnd() < 0.28 ? 2 : 1) : 0;
    for (let i = 0; i < chipN && ch.inv.length < CFG.CHEST_ITEMS; i++) {
      const chip = ITEMS.rollChip(rnd, luck);
      if (chip && Grid.autoPlace(ch.inv, chip, CFG.CHEST_COLS, CFG.CHEST_ROWS)) ch.inv.push(chip);
    }
    while (ch.inv.length < CFG.CHEST_ITEMS && guard++ < 60) {
      const raw = ITEMS.roll(null, rnd, luck);
      const it = Grid.cloneItem(raw);
      if (Grid.autoPlace(ch.inv, it, CFG.CHEST_COLS, CFG.CHEST_ROWS)) ch.inv.push(it);
    }
  }

  function makeChest(x, z, yaw, luck) {
    const ch = {
      x: x, z: z, yaw: yaw,
      cr: CFG.CHEST_R,
      type: 'supply',
      name: '物资箱',
      cols: CFG.CHEST_COLS,
      rows: CFG.CHEST_ROWS,
      pried: false, prying: false, pryT: 0, pryBurst: 0, openDelay: 0,
      search: null, inv: []
    };
    fillChest(ch, luck);
    return ch;
  }

  /* 武器箱：3×2，只出武器和芯片。
     武器不再是必出：每个箱子约 10% 概率出 1 把武器，其余情况填芯片。 */
  function fillWeaponCrate(ch, rnd) {
    const r = rnd || Math.random;
    const chance = isFinite(CFG.WEAPON_CHEST_WEAPON_CHANCE)
      ? CFG.WEAPON_CHEST_WEAPON_CHANCE : 0.10;
    const hasWeapon = r() < chance;
    if (hasWeapon) {
      const wi = Math.floor(r() * WEAPONS.length) % WEAPONS.length;
      const it = ITEMS.makeWeaponItem(wi, { found: true });
      if (it && Grid.autoPlace(ch.inv, it, ch.cols, ch.rows)) ch.inv.push(it);
    }
    const chipN = hasWeapon ? (1 + Math.floor(r() * 3)) : (2 + Math.floor(r() * 4));
    for (let i = 0; i < chipN; i++) {
      const chip = ITEMS.rollChip(r, 0.7);
      if (chip && Grid.autoPlace(ch.inv, chip, ch.cols, ch.rows)) ch.inv.push(chip);
    }
    /* 极端情况下武器没放下或芯片都没放下：至少塞一块芯片 */
    if (!ch.inv.length) {
      const chip = ITEMS.rollChip(r, 0.7);
      if (chip && Grid.autoPlace(ch.inv, chip, ch.cols, ch.rows)) ch.inv.push(chip);
    }
  }

  function makeWeaponCrate(x, z, yaw, rnd) {
    const ch = {
      x: x, z: z, yaw: yaw,
      cr: CFG.WEAPON_CHEST_R || 0.72,
      type: 'weapon',
      name: '武器箱',
      cols: CFG.WEAPON_CHEST_COLS || 3,
      rows: CFG.WEAPON_CHEST_ROWS || 2,
      pried: false, prying: false, pryT: 0, pryBurst: 0, openDelay: 0,
      search: null, inv: []
    };
    fillWeaponCrate(ch, rnd);
    return ch;
  }

  /* ============================================================
     安全屋：Blender 模型（墙壁 / 屋顶 / 门）在游戏里拼装
     - 模型正面朝局部 -Z，门铰链在局部 [-doorW/2, 0, frontZ]
     - 墙壁阻挡移动 / 子弹 / 视线；门关闭时同样阻挡
     - 屋顶没有碰撞，只在玩家能看见屋内且距离够近时隐藏
     ============================================================ */
  function houseLocal(h, lx, lz) {
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    return { x: h.x + c * lx + s * lz, z: h.z - s * lx + c * lz };
  }

  function houseToLocal(h, x, z) {
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    const dx = x - h.x, dz = z - h.z;
    return { x: c * dx - s * dz, z: s * dx + c * dz };
  }

  function makeHouse(x, z, yaw, wModules, dModules, doorList, id, partitions) {
    const C = CFG.HOUSE;
    const M = C.MODULE;
    const w = Math.max(C.MIN_MODULES, Math.min(C.MAX_MODULES, wModules | 0));
    const d = Math.max(C.MIN_MODULES, Math.min(C.MAX_MODULES, dModules | 0));
    const h = {
      id: id || ('house_' + x.toFixed(1) + '_' + z.toFixed(1)),
      x: x, z: z, yaw: yaw,
      w: w, d: d, module: M,
      halfW: w * M * 0.5, halfD: d * M * 0.5,
      wallH: C.WALL_H, wallT: C.WALL_T,
      doorW: C.DOOR_W, doorH: C.DOOR_H, doorT: C.DOOR_T,
      openAngle: 1.76,
      roofHidden: false,
      walls: [], doors: [], modules: [], interiorModules: [],
      floorCells: [], roofCells: [],
      corners: [], roofUnits: [],
      samples: []
    };
    const hw = h.halfW, hd = h.halfD;
    const doorSet = {};
    (doorList || []).forEach(function (d) {
      if (d && d.side && isFinite(d.index)) doorSet[d.side + '#' + (d.index | 0)] = true;
    });

    function modulePoint(module, ox, oz) {
      const c = Math.cos(module.yaw), s = Math.sin(module.yaw);
      return { x: module.cx + c * ox + s * oz, z: module.cz - s * ox + c * oz };
    }

    const sides = [
      { key: 'front', count: w, yaw: 0,
        center: function (i) { return { x: -hw + M * 0.5 + i * M, z: hd - C.WALL_T * 0.5 }; } },
      { key: 'right', count: d, yaw: Math.PI * 0.5,
        center: function (i) { return { x: hw - C.WALL_T * 0.5, z: hd - M * 0.5 - i * M }; } },
      { key: 'back', count: w, yaw: Math.PI,
        center: function (i) { return { x: -hw + M * 0.5 + i * M, z: -hd + C.WALL_T * 0.5 }; } },
      { key: 'left', count: d, yaw: -Math.PI * 0.5,
        center: function (i) { return { x: -hw + C.WALL_T * 0.5, z: hd - M * 0.5 - i * M }; } }
    ];

    function addHouseModule(sideKey, index, localX, localZ, moduleYaw, type, interior) {
      const world = houseLocal(h, localX, localZ);
      const module = {
        side: sideKey, index: index,
        cx: world.x, cz: world.z,
        yaw: h.yaw + moduleYaw,
        sideYaw: moduleYaw,
        type: type,
        lx: localX, lz: localZ,
        interior: !!interior,
        door: null
      };
      if (type === 'door') {
        const halfDoor = C.DOOR_W * 0.5;
        const sideSeg = (M - C.DOOR_W) * 0.25;
        const segW = (M - C.DOOR_W) * 0.5;
        const left = modulePoint(module, -(halfDoor + sideSeg), 0);
        const right = modulePoint(module,  (halfDoor + sideSeg), 0);
        h.walls.push({ x: left.x, z: left.z, yaw: module.yaw, hx: segW * 0.5, hz: C.WALL_T * 0.5 });
        h.walls.push({ x: right.x, z: right.z, yaw: module.yaw, hx: segW * 0.5, hz: C.WALL_T * 0.5 });

        const hinge = modulePoint(module, -halfDoor, 0);
        let maxDepth = 1.5;
        if (!interior) {
          const roomDepth = (sideKey === 'front' || sideKey === 'back' ? h.halfD : h.halfW);
          maxDepth = Math.max(0.4, roomDepth - C.WALL_T * 0.5 - 0.2);
        }
        const door = {
          house: h,
          side: sideKey, index: index,
          x: module.cx, z: module.cz,
          yaw: module.yaw,
          hingeX: hinge.x, hingeZ: hinge.z,
          maxDepth: maxDepth,
          open: false, t: 0, angle: 0,
          swing: 1, leafSign: 1, pair: '',
          rect: { x: module.cx, z: module.cz, yaw: module.yaw, hx: halfDoor, hz: C.DOOR_T * 0.5 },
          module: module
        };
        module.door = door;
        h.doors.push(door);
      } else {
        h.walls.push({ x: module.cx, z: module.cz, yaw: module.yaw, hx: M * 0.5, hz: C.WALL_T * 0.5 });
      }
      (interior ? h.interiorModules : h.modules).push(module);
      return module;
    }

    for (let si = 0; si < sides.length; si++) {
      const side = sides[si];
      for (let i = 0; i < side.count; i++) {
        const local = side.center(i);
        const isDoor = !!doorSet[side.key + '#' + i];
        const type = isDoor ? 'door' : ((i % 2 === 1) ? 'window' : 'solid');
        addHouseModule(side.key, i, local.x, local.z, side.yaw, type, false);
      }
    }

    /* 室内隔断：沿 2m 网格线放置，doors 为从 from 端开始的模块索引 */
    (partitions || []).forEach(function (part) {
      if (!part) return;
      const axis = part.axis === 'z' ? 'z' : 'x';
      const line = +part.line || 0;
      const from = +part.from || 0;
      const to = +part.to || 0;
      if (to <= from) return;
      const count = Math.max(1, Math.round((to - from) / M));
      const pdoors = Array.isArray(part.doors) ? part.doors : [];
      for (let i = 0; i < count; i++) {
        const isDoor = pdoors.indexOf(i) >= 0;
        let lx, lz, moduleYaw;
        if (axis === 'x') {
          lx = from + M * 0.5 + i * M;
          lz = line;
          moduleYaw = 0;
        } else {
          lx = line;
          lz = from + M * 0.5 + i * M;
          moduleYaw = Math.PI * 0.5;
        }
        addHouseModule('interior', i, lx, lz, moduleYaw,
          isDoor ? 'door' : 'solid', true);
      }
    });

    /* 地板 / 屋顶瓦片 */
    for (let i = 0; i < w; i++) {
      for (let j = 0; j < d; j++) {
        const lx = -hw + M * 0.5 + i * M;
        const lz = -hd + M * 0.5 + j * M;
        const p = houseLocal(h, lx, lz);
        const cell = { x: p.x, z: p.z, yaw: h.yaw, i: i, j: j };
        h.floorCells.push(cell);
        h.roofCells.push(cell);
      }
    }

    /* 角柱：向内收 0.16m，柱身和底座都不超出外墙；柱顶藏在屋顶下方 */
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sz = -1; sz <= 1; sz += 2) {
        const p = houseLocal(h, sx * (hw - 0.16), sz * (hd - 0.16));
        h.corners.push({ x: p.x, z: p.z, yaw: h.yaw });
      }
    }
    addWallJunctionPosts(h);
    /* 大一点的房子加一个屋顶空调装饰 */
    if (w >= 4 && d >= 3) {
      const p = houseLocal(h, -hw + M * 1.5, hd - M * 1.5);
      h.roofUnits.push({ x: p.x, z: p.z, yaw: h.yaw });
    }

    /* 屋内采样点：3×3 网格 + 每扇门向内的采样点 */
    const fx = [-0.34, 0, 0.34];
    for (let a = 0; a < fx.length; a++) {
      for (let b = 0; b < fx.length; b++) {
        const p = houseLocal(h, fx[a] * hw, fx[b] * hd);
        h.samples.push(p);
      }
    }
    for (let i = 0; i < h.doors.length; i++) {
      const door = h.doors[i];
      const module = door.module;
      if (!module) continue;
      const p = modulePoint(module, 0, -1.0);
      h.samples.push({ x: p.x, z: p.z });
    }
    return h;
  }

  /* ============================================================
     自定义地图：任意正交轮廓房屋
     - 房屋由若干 2m 格子组成，可拼成 L / T / 凹形
     - 与外部相邻的边界自动生成外墙；门用 (cx,cz,dir) 指定
     - 内墙 / 内门用相邻两格之间的共享边指定
     - 仍然复用 makeHouse 产出的 h.walls / h.doors / modules 等结构，
       所以碰撞、视线、屋顶显隐、小地图、渲染都不需要另写一套
     ============================================================ */
  const HOUSE_DIRS = {
    front: { dx: 0, dz: 1, nx: 0, nz: 1, yaw: 0 },
    right: { dx: 1, dz: 0, nx: 1, nz: 0, yaw: Math.PI * 0.5 },
    back: { dx: 0, dz: -1, nx: 0, nz: -1, yaw: Math.PI },
    left: { dx: -1, dz: 0, nx: -1, nz: 0, yaw: -Math.PI * 0.5 }
  };

  function makeGridHouse(spec) {
    const C = CFG.HOUSE;
    const M = C.MODULE;
    const T = C.WALL_T;
    const cellMap = {};
    const cells = [];
    (spec && spec.cells ? spec.cells : []).forEach(function (c) {
      if (!c) return;
      const rawX = Array.isArray(c) ? c[0] : c.cx;
      const rawZ = Array.isArray(c) ? c[1] : c.cz;
      if (!isFinite(rawX) || !isFinite(rawZ)) return;
      const cx = rawX | 0;
      const cz = rawZ | 0;
      const k = cx + ',' + cz;
      if (cellMap[k]) return;
      cellMap[k] = 1;
      cells.push({ cx: cx, cz: cz });
    });
    if (!cells.length) return null;

    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.cx < minX) minX = c.cx;
      if (c.cz < minZ) minZ = c.cz;
      if (c.cx > maxX) maxX = c.cx;
      if (c.cz > maxZ) maxZ = c.cz;
    }
    const bw = maxX - minX + 1;
    const bd = maxZ - minZ + 1;
    const h = {
      id: (spec && spec.id) || ('grid_' + minX + '_' + minZ),
      name: (spec && spec.name) || '',
      x: (minX + maxX + 1) * CELL * 0.5,
      z: (minZ + maxZ + 1) * CELL * 0.5,
      yaw: 0, grid: true,
      w: bw, d: bd, module: M,
      halfW: bw * CELL * 0.5, halfD: bd * CELL * 0.5,
      minCx: minX, maxCx: maxX, minCz: minZ, maxCz: maxZ,
      cells: cells, cellMap: cellMap,
      wallH: C.WALL_H, wallT: T,
      doorW: C.DOOR_W, doorH: C.DOOR_H, doorT: C.DOOR_T,
      openAngle: 1.76,
      roofHidden: false,
      walls: [], doors: [], modules: [], interiorModules: [],
      floorCells: [], roofCells: [], rects: [],
      corners: [], roofUnits: [],
      samples: []
    };
    function inHouse(cx, cz) { return !!cellMap[cx + ',' + cz]; }

    const doorSet = {};
    const openSet = {};
    (spec && spec.doors ? spec.doors : []).forEach(function (d) {
      if (!d || !HOUSE_DIRS[d.dir]) return;
      doorSet[(d.cx | 0) + ',' + (d.cz | 0) + ',' + d.dir] = d;
    });
    (spec && spec.openWalls ? spec.openWalls : []).forEach(function (w) {
      if (!w || !HOUSE_DIRS[w.dir]) return;
      openSet[(w.cx | 0) + ',' + (w.cz | 0) + ',' + w.dir] = true;
    });

    /* 兼容旧地图：如果同一面外墙上有两个相邻的单门，运行时自动合成双开门。
       这样即使地图数据没有 double / pair 字段，也不会在中间残留 0.64m 门框墙柱。 */
    (function autoPairAdjacentDoors() {
      const keys = Object.keys(doorSet);
      for (let ki = 0; ki < keys.length; ki++) {
        const key = keys[ki];
        const d = doorSet[key];
        if (!d || d.double) continue;
        const parts = key.split(',');
        const cx = parts[0] | 0, cz = parts[1] | 0, dir = parts[2];
        const dd = HOUSE_DIRS[dir];
        if (!dd) continue;
        const ax = Math.round(Math.cos(dd.yaw));
        const az = Math.round(-Math.sin(dd.yaw));
        let other = null;
        for (let s = -1; s <= 1; s += 2) {
          const k = (cx + ax * s) + ',' + (cz + az * s) + ',' + dir;
          const cand = doorSet[k];
          if (cand && !cand.double) { other = cand; break; }
        }
        if (!other) continue;
        const pair = 'dd_auto_' + cx + '_' + cz + '_' + dir;
        const aOrder = (cx * ax + cz * az) <= ((other.cx | 0) * ax + (other.cz | 0) * az);
        d.double = true;
        d.pair = pair;
        d.doubleSide = aOrder ? 'left' : 'right';
        other.double = true;
        other.pair = pair;
        other.doubleSide = aOrder ? 'right' : 'left';
      }
    })();

    function addGridModule(cx, cz, dirKey, type, interior, doorInfo) {
      const d = HOUSE_DIRS[dirKey];
      const c = cellCenter(cx, cz);
      const offset = interior ? CELL * 0.5 : CELL * 0.5 - T * 0.5;
      const mx = c.x + d.nx * offset;
      const mz = c.z + d.nz * offset;
      const module = {
        side: interior ? 'interior' : dirKey,
        index: 0,
        cx: mx, cz: mz,
        yaw: d.yaw, sideYaw: d.yaw,
        type: type,
        lx: 0, lz: 0,
        interior: !!interior,
        door: null
      };
      if (type === 'door') {
        const wide = !!(doorInfo && doorInfo.double);
        const width = wide ? M : C.DOOR_W;
        const halfDoor = width * 0.5;
        const sideSeg = wide ? 0 : (M - C.DOOR_W) * 0.25;
        const segW = wide ? 0 : (M - C.DOOR_W) * 0.5;
        const cos = Math.cos(d.yaw), sin = Math.sin(d.yaw);
        if (!wide) {
          const left = { x: mx + cos * -(halfDoor + sideSeg), z: mz - sin * -(halfDoor + sideSeg) };
          const right = { x: mx + cos * (halfDoor + sideSeg), z: mz - sin * (halfDoor + sideSeg) };
          h.walls.push({ x: left.x, z: left.z, yaw: d.yaw, hx: segW * 0.5, hz: T * 0.5 });
          h.walls.push({ x: right.x, z: right.z, yaw: d.yaw, hx: segW * 0.5, hz: T * 0.5 });
        }

        const side = wide && doorInfo.doubleSide === 'right' ? 1 : -1;
        const hinge = { x: mx + cos * (side * halfDoor), z: mz - sin * (side * halfDoor) };
        const door = {
          house: h,
          side: interior ? 'interior' : dirKey,
          index: 0,
          x: mx, z: mz,
          yaw: d.yaw,
          meshYaw: (wide && side > 0) ? d.yaw + Math.PI : d.yaw,
          width: width,
          wide: wide,
          hingeX: hinge.x, hingeZ: hinge.z,
          maxDepth: interior ? 1.5 : 2.2,
          open: false, t: 0, angle: 0,
          pair: (doorInfo && doorInfo.pair) || '',
          swing: 1,
          leafSign: (wide && side > 0) ? -1 : 1,
          rect: { x: mx, z: mz, yaw: d.yaw, hx: halfDoor, hz: C.DOOR_T * 0.5 },
          module: module
        };
        module.door = door;
        h.doors.push(door);
      } else {
        h.walls.push({ x: mx, z: mz, yaw: d.yaw, hx: M * 0.5, hz: T * 0.5 });
      }
      (interior ? h.interiorModules : h.modules).push(module);
      return module;
    }

    /* 外墙：每格 4 条边，邻格不属于同一栋房屋时生成一段 2m 墙 */
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      for (let di = 0; di < 4; di++) {
        const dirKey = ['front', 'right', 'back', 'left'][di];
        const d = HOUSE_DIRS[dirKey];
        if (inHouse(cell.cx + d.dx, cell.cz + d.dz)) continue;
        const key = cell.cx + ',' + cell.cz + ',' + dirKey;
        if (openSet[key]) continue;
        const doorInfo = doorSet[key];
        const isDoor = !!doorInfo;
        const hv = ((cell.cx * 73856093) ^ (cell.cz * 19349663) ^ (di * 83492791)) >>> 0;
        const type = isDoor ? 'door' : ((hv % 4 === 0) ? 'window' : 'solid');
        addGridModule(cell.cx, cell.cz, dirKey, type, false, doorInfo);
      }
    }

    /* 内墙 / 内门：使用共享边中坐标较小的那一格 + front/right */
    (spec && spec.partitions ? spec.partitions : []).forEach(function (p) {
      if (!p || !HOUSE_DIRS[p.dir]) return;
      let cx = p.cx | 0, cz = p.cz | 0, dirKey = p.dir;
      if (dirKey === 'back') { cz -= 1; dirKey = 'front'; }
      else if (dirKey === 'left') { cx -= 1; dirKey = 'right'; }
      const d = HOUSE_DIRS[dirKey];
      if (!inHouse(cx, cz) || !inHouse(cx + d.dx, cz + d.dz)) return;
      addGridModule(cx, cz, dirKey, p.door ? 'door' : 'solid', true, p.door ? p : null);
    });

    /* 地板 / 屋顶：每格一块 2×2m 瓦片（用于采样和旧绘制路径） */
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const c = cellCenter(cell.cx, cell.cz);
      h.floorCells.push({ x: c.x, z: c.z, yaw: 0, i: cell.cx, j: cell.cz });
      h.roofCells.push({ x: c.x, z: c.z, yaw: 0, i: cell.cx, j: cell.cz });
    }

    /* 把轮廓拆成尽量少的矩形：地板 / 屋顶整块绘制，避免每 2m 出现接缝。
       例如矩形房 = 1 个矩形，L 形房通常 = 2 个矩形。 */
    const visited = {};
    for (let cz = minZ; cz <= maxZ; cz++) {
      for (let cx = minX; cx <= maxX; cx++) {
        if (!inHouse(cx, cz) || visited[cx + ',' + cz]) continue;
        let rw = 0;
        while (inHouse(cx + rw, cz) && !visited[(cx + rw) + ',' + cz]) rw++;
        let rd = 0;
        let grow = true;
        while (grow) {
          const nz = cz + rd;
          if (nz > maxZ) break;
          for (let i = 0; i < rw; i++) {
            if (!inHouse(cx + i, nz) || visited[(cx + i) + ',' + nz]) { grow = false; break; }
          }
          if (grow) rd++;
        }
        if (rd < 1) rd = 1;
        for (let dz = 0; dz < rd; dz++) {
          for (let dx = 0; dx < rw; dx++) visited[(cx + dx) + ',' + (cz + dz)] = 1;
        }
        h.rects.push({
          x0: cx, z0: cz, w: rw, d: rd,
          x: (cx + rw * 0.5) * CELL,
          z: (cz + rd * 0.5) * CELL
        });
      }
    }

    /* 角柱：只放在轮廓拐角；从顶点向房屋内部收 0.16m */
    const vertexMap = {};
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          const vx = cell.cx + (sx > 0 ? 1 : 0);
          const vz = cell.cz + (sz > 0 ? 1 : 0);
          const key = vx + ',' + vz;
          if (vertexMap[key]) continue;
          let ax = 0, az = 0, n = 0;
          for (let a = -1; a <= 0; a++) {
            for (let b = -1; b <= 0; b++) {
              if (!inHouse(vx + a, vz + b)) continue;
              const cc = cellCenter(vx + a, vz + b);
              ax += cc.x; az += cc.z; n++;
            }
          }
          /* 轮廓拐角放角柱：凸角 n = 1，凹角 n = 3。
             直线墙缝 n = 2 和屋内十字 n = 4 不放，避免每 2m 一根柱子。 */
          if (n !== 1 && n !== 3) { vertexMap[key] = 1; continue; }
          const wx = vx * CELL, wz = vz * CELL;
          const dx = ax / n - wx, dz = az / n - wz;
          const dl = Math.hypot(dx, dz) || 1;
          vertexMap[key] = 1;
          h.corners.push({ x: wx + dx / dl * 0.16, z: wz + dz / dl * 0.16, yaw: 0 });
        }
      }
    }

    addWallJunctionPosts(h);

    /* 屋内采样点：每格中心 + 四角内缩点 */
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const c = cellCenter(cell.cx, cell.cz);
      h.samples.push({ x: c.x, z: c.z });
      const offs = [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]];
      for (let k = 0; k < offs.length; k++) {
        h.samples.push({ x: c.x + offs[k][0], z: c.z + offs[k][1] });
      }
    }

    /* 屋顶空调 / 设备：由地图数据显式指定，程序化城市会随机给部分建筑加 */
    if (spec && Array.isArray(spec.roofUnits)) {
      for (let i = 0; i < spec.roofUnits.length; i++) {
        const u = spec.roofUnits[i];
        if (!u || !isFinite(u.x) || !isFinite(u.z)) continue;
        h.roofUnits.push({ x: +u.x, z: +u.z, yaw: isFinite(u.yaw) ? +u.yaw : 0 });
      }
    }
    return h;
  }

  /* 内墙 L 形转角补柱子：只有两道垂直的墙都在这里“结束”时才算拐角，
     墙体从中间穿过的 T 形 / 十字接缝不补，保持墙面平直。
     原有外墙凸角、凹角柱由 makeGridHouse / makeHouse 直接生成。 */
  function addWallJunctionPosts(h) {
    const lists = [h.modules || [], h.interiorModules || []];
    const M = h.module || CELL;
    const segs = [];
    for (let li = 0; li < lists.length; li++) {
      const list = lists[li];
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m) continue;
        const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
        const dx = c * M * 0.5, dz = -s * M * 0.5;
        segs.push({
          x0: m.cx - dx, z0: m.cz - dz,
          x1: m.cx + dx, z1: m.cz + dz,
          axis: Math.abs(c) >= Math.abs(s) ? 'x' : 'z'
        });
      }
    }
    if (!segs.length) return;
    const posts = {};
    function addPost(x, z) {
      const k = Math.round(x * 20) + ',' + Math.round(z * 20);
      if (posts[k]) return;
      posts[k] = { x: x, z: z };
    }
    function nearEnd(s, x, z) {
      return Math.min(Math.hypot(s.x0 - x, s.z0 - z), Math.hypot(s.x1 - x, s.z1 - z)) < 0.08;
    }
    function crossPoint(a, b) {
      const ax = a.x1 - a.x0, az = a.z1 - a.z0;
      const bx = b.x1 - b.x0, bz = b.z1 - b.z0;
      const den = ax * bz - az * bx;
      if (Math.abs(den) < 1e-6) return null;
      const t = ((b.x0 - a.x0) * bz - (b.z0 - a.z0) * bx) / den;
      return { x: a.x0 + ax * t, z: a.z0 + az * t };
    }
    for (let i = 0; i < segs.length; i++) {
      const a = segs[i];
      for (let j = i + 1; j < segs.length; j++) {
        const b = segs[j];
        /* 只处理垂直交汇；同方向的直线墙缝不补柱子 */
        if (b.axis === a.axis) continue;
        const p = crossPoint(a, b);
        if (!p) continue;
        /* 两道墙都必须在这个点结束（L 形转角）；T 形有一道墙穿过，跳过 */
        if (!nearEnd(a, p.x, p.z) || !nearEnd(b, p.x, p.z)) continue;
        /* 十字交叉有 4 段墙在这里结束，不是转角，跳过 */
        let n = 0;
        for (let k = 0; k < segs.length; k++) {
          if (nearEnd(segs[k], p.x, p.z)) n++;
        }
        if (n > 2) continue;
        addPost(p.x, p.z);
      }
    }
    for (const k in posts) {
      const p = posts[k];
      let near = false;
      for (let i = 0; i < h.corners.length; i++) {
        const c = h.corners[i];
        if (Math.hypot(c.x - p.x, c.z - p.z) < 0.36) { near = true; break; }
      }
      if (!near) h.corners.push({ x: p.x, z: p.z, yaw: h.yaw || 0 });
    }
  }

  /* 射线与带旋转的矩形求交；返回最近命中距离和世界法线 */
  function rayRectHit(x0, z0, dx, dz, maxD, cx, cz, yaw, hx, hz) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ox = c * (x0 - cx) - s * (z0 - cz);
    const oz = s * (x0 - cx) + c * (z0 - cz);
    const ldx = c * dx - s * dz;
    const ldz = s * dx + c * dz;
    let tmin = 0, tmax = maxD;
    let nxL = 0, nzL = 0, axis = null;

    if (Math.abs(ldx) < 1e-9) {
      if (ox < -hx || ox > hx) return null;
    } else {
      let t1 = (-hx - ox) / ldx;
      let t2 = (hx - ox) / ldx;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) { tmin = t1; nxL = ldx > 0 ? -1 : 1; nzL = 0; axis = 'x'; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (Math.abs(ldz) < 1e-9) {
      if (oz < -hz || oz > hz) return null;
    } else {
      let t1 = (-hz - oz) / ldz;
      let t2 = (hz - oz) / ldz;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) { tmin = t1; nxL = 0; nzL = ldz > 0 ? -1 : 1; axis = 'z'; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (!axis || tmin < 0 || tmin > maxD) return null;
    return {
      d: tmin,
      nx: c * nxL + s * nzL,
      nz: -s * nxL + c * nzL,
      axis: axis
    };
  }

  function doorClosed(d) {
    return !!d && d.t < 0.35;
  }

  function houseHasOpenDoor(h) {
    for (let i = 0; i < h.doors.length; i++) {
      if (h.doors[i].t > 0.35) return true;
    }
    return false;
  }

  /* 房屋世界包围盒（缓存）：大量房屋 / 墙体查询先做包围盒剔除。 */
  function houseBounds(h) {
    if (h._bounds) return h._bounds;
    let b;
    if (h.grid) {
      b = {
        minX: h.minCx * CELL - 0.35,
        maxX: (h.maxCx + 1) * CELL + 0.35,
        minZ: h.minCz * CELL - 0.35,
        maxZ: (h.maxCz + 1) * CELL + 0.35
      };
    } else {
      b = {
        minX: h.x - h.halfW - 0.35,
        maxX: h.x + h.halfW + 0.35,
        minZ: h.z - h.halfD - 0.35,
        maxZ: h.z + h.halfD + 0.35
      };
    }
    h._bounds = b;
    return b;
  }

  function houseAabbDistance(h, x, z) {
    const b = houseBounds(h);
    const dx = Math.max(0, b.minX - x, x - b.maxX);
    const dz = Math.max(0, b.minZ - z, z - b.maxZ);
    return Math.hypot(dx, dz);
  }

  /* 线段是否可能穿过房屋包围盒（slab 测试） */
  function houseRayMayHit(h, x0, z0, dx, dz, maxD) {
    const b = houseBounds(h);
    let t0 = 0, t1 = maxD;
    if (Math.abs(dx) < 1e-8) {
      if (x0 < b.minX || x0 > b.maxX) return false;
    } else {
      let a = (b.minX - x0) / dx, c = (b.maxX - x0) / dx;
      if (a > c) { const t = a; a = c; c = t; }
      if (a > t0) t0 = a;
      if (c < t1) t1 = c;
      if (t0 > t1) return false;
    }
    if (Math.abs(dz) < 1e-8) {
      if (z0 < b.minZ || z0 > b.maxZ) return false;
    } else {
      let a = (b.minZ - z0) / dz, c = (b.maxZ - z0) / dz;
      if (a > c) { const t = a; a = c; c = t; }
      if (a > t0) t0 = a;
      if (c < t1) t1 = c;
      if (t0 > t1) return false;
    }
    return t1 >= 0;
  }

  function houseRayHit(x0, z0, dx, dz, maxD) {
    if (!houses.length) return null;
    let best = null;
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      if (!houseRayMayHit(h, x0, z0, dx, dz, maxD)) continue;
      for (let i = 0; i < h.walls.length; i++) {
        const w = h.walls[i];
        const hit = rayRectHit(x0, z0, dx, dz, maxD, w.x, w.z, w.yaw, w.hx, w.hz);
        if (hit && (!best || hit.d < best.d)) best = hit;
      }
      for (let i = 0; i < h.doors.length; i++) {
        const d = h.doors[i];
        if (!doorClosed(d)) continue;
        const hit = rayRectHit(x0, z0, dx, dz, maxD, d.rect.x, d.rect.z, d.rect.yaw, d.rect.hx, d.rect.hz);
        if (hit && (!best || hit.d < best.d)) best = hit;
      }
    }
    return best;
  }

  /* AI 过门通道：门开着一半时，门框两端的墙仍会挡住半径较大的单位。
     给 AI 在门洞中心线附近开一条无墙体碰撞的通道，避免反复刮门框卡死。 */
  function inOpenDoorChannel(x, z) {
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      for (let i = 0; i < h.doors.length; i++) {
        const d = h.doors[i];
        if (doorClosed(d)) continue;
        const dx = x - d.x, dz = z - d.z;
        if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue;
        const yaw = d.rect ? d.rect.yaw : 0;
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const along = dx * c + dz * s;
        const norm = -dx * s + dz * c;
        /* 门洞宽 1.36m，单位半径 0.42m：中心偏出 0.26m 就会穿进门框。
           通道给到 0.45m 已经足够宽容，再多就是肉眼可见的“卡在门框里”。 */
        if (Math.abs(along) < 0.45 && Math.abs(norm) < 1.4) return true;
      }
    }
    return false;
  }

  function houseBlocked(x, z, r, passDoors) {
    if (!houses.length) return false;
    if (passDoors && inOpenDoorChannel(x, z)) return false;
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      if (houseAabbDistance(h, x, z) > r + 0.35) continue;
      for (let i = 0; i < h.walls.length; i++) {
        const w = h.walls[i];
        if (rectOverlap2(w.x, w.z, w.yaw, w.hx, w.hz, x, z, r)) return true;
      }
      for (let i = 0; i < h.doors.length; i++) {
        const d = h.doors[i];
        if (!doorClosed(d)) continue;
        if (rectOverlap2(d.rect.x, d.rect.z, d.rect.yaw, d.rect.hx, d.rect.hz, x, z, r)) return true;
      }
    }
    return false;
  }

  function houseWallAtPointForHouse(h, x, z, r) {
    for (let i = 0; i < h.walls.length; i++) {
      const w = h.walls[i];
      if (rectOverlap2(w.x, w.z, w.yaw, w.hx, w.hz, x, z, r)) return true;
    }
    return false;
  }

  /* A* 用的房屋墙体边表：格子地板本身不含墙，提前把被墙/隔断覆盖的
     相邻格边标记出来。门洞中点没有墙，因此仍然可通行。 */
  function rebuildPathWallEdges() {
    pathWallEdges = new Set();
    if (!houses.length) return;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      const cells = h.grid ? h.cells : null;
      const list = [];
      if (cells) {
        for (let i = 0; i < cells.length; i++) list.push({ cx: cells[i].cx, cz: cells[i].cz });
      } else {
        const b = houseBounds(h);
        const x0 = Math.max(0, Math.floor(b.minX / CELL));
        const x1 = Math.min(W - 1, Math.ceil(b.maxX / CELL));
        const z0 = Math.max(0, Math.floor(b.minZ / CELL));
        const z1 = Math.min(H - 1, Math.ceil(b.maxZ / CELL));
        for (let cz = z0; cz <= z1; cz++) {
          for (let cx = x0; cx <= x1; cx++) list.push({ cx: cx, cz: cz });
        }
      }
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        for (let di = 0; di < dirs.length; di++) {
          const nx = c.cx + dirs[di][0], nz = c.cz + dirs[di][1];
          if (!inside(nx, nz)) continue;
          const mx = (c.cx + nx + 1) * CELL * 0.5;
          const mz = (c.cz + nz + 1) * CELL * 0.5;
          if (!houseWallAtPointForHouse(h, mx, mz, 0.04)) continue;
          const a = c.cz * W + c.cx, b = nz * W + nx;
          const total = W * H;
          pathWallEdges.add(a < b ? a * total + b : b * total + a);
        }
      }
    }
  }

  function pathEdgeBlocked(cx, cz, nx, nz) {
    if (pathWallEdges === null) rebuildPathWallEdges();
    if (!pathWallEdges || !pathWallEdges.size) return false;
    const total = W * H;
    const a = cz * W + cx, b = nz * W + nx;
    return pathWallEdges.has(a < b ? a * total + b : b * total + a);
  }

  /* 预计算 A* 可走格：格子中心按标准 AI 半径做一次完整碰撞检测。
     墙体格子本身仍由 isFloor 排除；木箱 / 油桶 / 物资箱会被这里排除。 */
  function rebuildNavWalk() {
    navWalk = new Uint8Array(W * H);
    for (let cz = 0; cz < H; cz++) {
      for (let cx = 0; cx < W; cx++) {
        if (!isFloor(cx, cz)) continue;
        const c = cellCenter(cx, cz);
        if (!blocked(c.x, c.z, NAV_RADIUS, true)) navWalk[idx(cx, cz)] = 1;
      }
    }
    /* 预计算斜向边：格子中心连线被墙 / 门框 / 箱子挡住时，A* 不允许斜穿。
       只算一次，避免每个 A* 节点都做射线检测。 */
    pathCornerBlocked = new Set();
    const total = W * H;
    const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let cz = 0; cz < H; cz++) {
      for (let cx = 0; cx < W; cx++) {
        if (!navWalk[idx(cx, cz)]) continue;
        const ca = cellCenter(cx, cz);
        for (let di = 0; di < diag.length; di++) {
          const nx = cx + diag[di][0], nz = cz + diag[di][1];
          if (!inside(nx, nz) || !navWalk[idx(nx, nz)]) continue;
          const cb = cellCenter(nx, nz);
          if (!moveLineBlocked(ca.x, ca.z, cb.x, cb.z, NAV_RADIUS)) continue;
          const a = idx(cx, cz), b = idx(nx, nz);
          pathCornerBlocked.add(a < b ? a * total + b : b * total + a);
        }
      }
    }
  }

  function pathCornerIsBlocked(cx, cz, nx, nz) {
    if (!pathCornerBlocked || !pathCornerBlocked.size) return false;
    const total = W * H;
    const a = idx(cx, cz), b = idx(nx, nz);
    return pathCornerBlocked.has(a < b ? a * total + b : b * total + a);
  }

  function segmentCircleHit(x0, z0, x1, z1, cx, cz, rr) {
    const dx = x1 - x0, dz = z1 - z0;
    const l2 = dx * dx + dz * dz;
    let t = 0;
    if (l2 > 1e-9) t = ((cx - x0) * dx + (cz - z0) * dz) / l2;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    const qx = x0 + dx * t, qz = z0 + dz * t;
    const sx = cx - qx, sz = cz - qz;
    return sx * sx + sz * sz < rr * rr;
  }

  /* 移动用直线检测：墙体 / 关闭的门 + 木箱 / 设备 / 物资箱。
     与 los() 不同，这里把障碍物也当作不可穿越，并考虑单位半径。 */
  function moveLineBlocked(x0, z0, x1, z1, r) {
    if (!los(x0, z0, x1, z1)) return true;
    r = r || 0.45;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const pr = (p.cr || (p.kind === 'crate' ? 0.72 : 0.45)) + r;
      if (segmentCircleHit(x0, z0, x1, z1, p.x, p.z, pr)) return true;
    }
    for (let i = 0; i < chests.length; i++) {
      const c = chests[i];
      if (c.corpse || !(c.cr > 0)) continue;
      if (segmentCircleHit(x0, z0, x1, z1, c.x, c.z, c.cr + r)) return true;
    }
    return false;
  }

  function houseSegmentBlocked(x0, z0, x1, z1, includeDoor) {
    if (!houses.length) return false;
    const dx = x1 - x0, dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return false;
    const ux = dx / dist, uz = dz / dist;
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      if (!houseRayMayHit(h, x0, z0, ux, uz, dist)) continue;
      for (let i = 0; i < h.walls.length; i++) {
        const w = h.walls[i];
        const hit = rayRectHit(x0, z0, ux, uz, dist, w.x, w.z, w.yaw, w.hx, w.hz);
        if (hit && hit.d < dist - 0.06) return true;
      }
      if (!includeDoor) continue;
      for (let i = 0; i < h.doors.length; i++) {
        const d = h.doors[i];
        if (!doorClosed(d)) continue;
        const hit = rayRectHit(x0, z0, ux, uz, dist, d.rect.x, d.rect.z, d.rect.yaw, d.rect.hx, d.rect.hz);
        if (hit && hit.d < dist - 0.06) return true;
      }
    }
    return false;
  }

  function houseDistance(h, x, z) {
    if (h.grid) {
      /* 先用外接矩形快速排除远处房屋，再逐格算精确距离 */
      const bx = Math.max(0, h.minCx * CELL - x, x - (h.maxCx + 1) * CELL);
      const bz = Math.max(0, h.minCz * CELL - z, z - (h.maxCz + 1) * CELL);
      if (bx > 0 || bz > 0) return Math.hypot(bx, bz);
      let best = Infinity;
      for (let i = 0; i < h.cells.length; i++) {
        const c = cellCenter(h.cells[i].cx, h.cells[i].cz);
        const dx = Math.max(0, Math.abs(x - c.x) - CELL * 0.5);
        const dz = Math.max(0, Math.abs(z - c.z) - CELL * 0.5);
        const d = Math.hypot(dx, dz);
        if (d < best) best = d;
      }
      return best;
    }
    const l = houseToLocal(h, x, z);
    const dx = Math.max(0, Math.abs(l.x) - h.halfW);
    const dz = Math.max(0, Math.abs(l.z) - h.halfD);
    return Math.hypot(dx, dz);
  }

  function houseContains(h, x, z, pad) {
    const p = pad || 0;
    if (h.grid) {
      /* 房屋由格子组成：落在任一格内即视为在屋内。
         内部格边界（x / z 正好为 2m 整数倍）也算屋内，避免站在共享墙上时屋顶突然恢复。 */
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      return !!h.cellMap[cx + ',' + cz];
    }
    const l = houseToLocal(h, x, z);
    return Math.abs(l.x) <= h.halfW - p && Math.abs(l.z) <= h.halfD - p;
  }

  function rebuildHouseCellIndex() {
    houseCellIndex = {};
    if (!houses.length) return;
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      if (h.grid) {
        for (let k = 0; k < h.cells.length; k++) {
          const c = h.cells[k];
          houseCellIndex[c.cx + ',' + c.cz] = h;
        }
      } else {
        const r = Math.max(h.halfW, h.halfD) + CELL;
        const x0 = Math.max(0, Math.floor((h.x - r) / CELL));
        const x1 = Math.min(W - 1, Math.ceil((h.x + r) / CELL));
        const z0 = Math.max(0, Math.floor((h.z - r) / CELL));
        const z1 = Math.min(H - 1, Math.ceil((h.z + r) / CELL));
        for (let cz = z0; cz <= z1; cz++) {
          for (let cx = x0; cx <= x1; cx++) {
            const c = cellCenter(cx, cz);
            if (houseContains(h, c.x, c.z, 0)) houseCellIndex[cx + ',' + cz] = h;
          }
        }
      }
    }
  }

  function inAnyHouse(x, z, pad) {
    return !!houseAt(x, z, pad);
  }

  function houseAt(x, z, pad) {
    if (!houses.length) return null;
    if (!houseCellIndex) rebuildHouseCellIndex();
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    const h = houseCellIndex[cx + ',' + cz];
    if (!h) return null;
    if (pad && !houseContains(h, x, z, pad)) return null;
    return h;
  }

  /* 屋顶显隐只需要判断“墙 / 门”是否挡住视线，不考虑木箱等可绕开的道具。
     用一次 rayWallHit 代替 sightBlocked 的重复墙检测，门洞采样也更精简。 */
  function wallSightBlocked(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) return false;
    const hit = rayWallHit(x0, z0, dx / d, dz / d, d);
    return !!hit.axis && hit.d < d - 0.06;
  }

  function houseCanSeeInterior(h, px, pz) {
    const C = CFG.HOUSE;
    /* 门洞专用采样：从斜角看进去时，固定屋内采样点可能都被门框挡住，
       但门洞另一侧仍能看到屋内。沿整扇门宽、多个深度取样。 */
    for (let i = 0; i < h.doors.length; i++) {
      const d = h.doors[i];
      if (d.t <= 0.35) continue;
      const ix = -Math.sin(d.yaw), iz = -Math.cos(d.yaw); // 向内
      const rx = Math.cos(d.yaw), rz = -Math.sin(d.yaw);  // 沿门宽
      /* 双开门每扇叶宽 2m，不能再用单开门的 1.36m 采样宽度。 */
      const half = Math.max(0.1, (d.width || C.DOOR_W) * 0.5 - 0.06);
      const fracs = [-0.9, -0.55, -0.2, 0.2, 0.55, 0.9];
      const depths = [0.2, 0.8, 1.7, 2.8];
      const maxDepth = d.maxDepth || 3.0;
      for (let fi = 0; fi < fracs.length; fi++) {
        for (let di = 0; di < depths.length; di++) {
          const depth = depths[di];
          if (depth > maxDepth) continue;
          const ox = fracs[fi] * half;
          const sx = d.x + rx * ox + ix * depth;
          const sz = d.z + rz * ox + iz * depth;
          if (!wallSightBlocked(px, pz, sx, sz)) return true;
        }
      }
    }
    /* 网格房屋已经有门洞专用采样；h.samples 里每格 5 个点会把屋内采样
       放大到几百上千次射线，纯属浪费。非网格老房子才需要全屋采样兜底。 */
    if (!h.grid) {
      for (let i = 0; i < h.samples.length; i++) {
        const s = h.samples[i];
        if (!wallSightBlocked(px, pz, s.x, s.z)) return true;
      }
    }
    return false;
  }

  /* 玩家视线中心（准星）沿地面方向命中的最近房屋。
     直接使用第一次墙体命中：命中房屋墙时，命中点已落在房屋轮廓内，
     再取该点的 houseAt 即可，避免每帧对所有房屋做射线采样。 */
  function aimedHouse(x0, z0, dx, dz, maxD) {
    if (!houses.length) return null;
    const hit = rayWallHit(x0, z0, dx, dz, maxD);
    if (!hit.axis || hit.axis !== 'house') return null;
    const d = Math.min(maxD, hit.d + 0.12);
    return houseAt(x0 + dx * d, z0 + dz * d, 0.05);
  }

  function updateHouses(dt, px, pz, aimX, aimZ, aimRange) {
    if (!houses.length) return;
    if (typeof ASSETS !== 'undefined' && ASSETS.house && ASSETS.house.ready &&
        typeof ASSETS.house.openAngle === 'number') {
      for (let i = 0; i < houses.length; i++) houses[i].openAngle = ASSETS.house.openAngle;
    }
    const C = CFG.HOUSE;
    const k = 1 - Math.exp(-9 * Math.max(0, Math.min(0.1, dt)));
    const aimHouse = (aimX !== undefined && aimZ !== undefined)
      ? aimedHouse(px, pz, aimX, aimZ, aimRange || CFG.VISION.RANGE)
      : null;
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      let openMask = 0, openN = 0;
      for (let i = 0; i < h.doors.length; i++) {
        const door = h.doors[i];
        const target = door.open ? 1 : 0;
        door.t += (target - door.t) * k;
        if (Math.abs(target - door.t) < 0.002) door.t = target;
        door.angle = door.t * h.openAngle * (door.swing || 1) * (door.leafSign || 1);
        if (door.t > 0.35) {
          openN++;
          if (i < 31) openMask |= (1 << i);
        }
      }
      const dist = houseDistance(h, px, pz);
      const range = C.ROOF_HIDE_DIST + (h.roofHidden ? 0.6 : 0);
      let see = false;
      if (dist <= range) {
        if (houseContains(h, px, pz, 0.02)) {
          see = true;
          h._seeValid = false;
        } else if (openN > 0) {
          /* 门后视线采样很贵：玩家原地不动且门状态不变时直接复用上一帧结果，
             移动超过 0.45m 或门开 / 关状态变化才重新计算。 */
          const moved = !h._seeValid ||
            Math.hypot(px - (h._seeX || 0), pz - (h._seeZ || 0)) > 0.45;
          const doorsChanged = h._seeMask !== openMask || h._seeOpenN !== openN;
          if (moved || doorsChanged) {
            h._seeInterior = houseCanSeeInterior(h, px, pz);
            h._seeX = px;
            h._seeZ = pz;
            h._seeMask = openMask;
            h._seeOpenN = openN;
            h._seeValid = true;
          }
          if (h._seeInterior) see = true;
        } else {
          h._seeValid = false;
        }
      } else {
        h._seeValid = false;
      }
      /* 准星指向房屋时也隐藏屋顶，允许隔着一段距离观察室内 */
      if (h === aimHouse) see = true;
      h.roofHidden = see;
    }
  }

  function nearestDoor(px, pz) {
    let best = null, bd = CFG.HOUSE.DOOR_INTERACT_R;
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      for (let i = 0; i < h.doors.length; i++) {
        const d = h.doors[i];
        const dist = Math.hypot(d.x - px, d.z - pz);
        if (dist < bd) { bd = dist; best = d; }
      }
    }
    return best;
  }

  /* 双开门的两扇叶共享 pair：开关、摆动方向都要一起处理 */
  function doorGroup(door) {
    if (!door) return [];
    if (!door.pair || !door.house) return [door];
    const list = [];
    for (let i = 0; i < door.house.doors.length; i++) {
      const d = door.house.doors[i];
      if (d.pair === door.pair) list.push(d);
    }
    return list.length ? list : [door];
  }

  /* 门朝开门者的对向摆：开门者在墙的哪一侧，门就摆向另一侧。
     `door.yaw` 对应的法线是 (sin yaw, cos yaw)。 */
  function setDoorSwing(door, x, z) {
    if (!door || !isFinite(x) || !isFinite(z)) return;
    const nx = Math.sin(door.yaw), nz = Math.cos(door.yaw);
    const side = (x - door.x) * nx + (z - door.z) * nz;
    if (Math.abs(side) < 1e-4) return;
    const swing = side > 0 ? 1 : -1;
    const group = doorGroup(door);
    for (let i = 0; i < group.length; i++) group[i].swing = swing;
  }

  function toggleDoor(door, x, z) {
    if (!door) return false;
    const group = doorGroup(door);
    const opening = !door.open;
    if (opening) setDoorSwing(door, x, z);
    for (let i = 0; i < group.length; i++) group[i].open = opening;
    return opening;
  }

  /* AI 开门：幂等，只负责“打开”，永远不会把别人刚打开的门又关上。
     以前 AI 用 toggle 开门，两名队员在同一帧（或门还没转到位的那几十毫秒里）
     先后点同一扇门会互相抵消 —— 门最后是关的，整队顶着门板推。
     玩家交互仍然走 toggleDoor。 */
  function openDoor(door, x, z) {
    if (!door) return false;
    const group = doorGroup(door);
    let changed = false;
    for (let i = 0; i < group.length; i++) {
      if (!group[i].open) changed = true;
    }
    if (!changed) return false;
    setDoorSwing(door, x, z);
    for (let i = 0; i < group.length; i++) group[i].open = true;
    return true;
  }

  function doorOccupied(door, x, z, r) {
    if (!door) return false;
    return rectOverlap2(door.rect.x, door.rect.z, door.rect.yaw, door.rect.hx, door.rect.hz, x, z, r || 0.48);
  }

  /* 门关上后把卡在门里的单位推到门外。
     沿门的法线方向推开，并把横向位置收进门洞中央，避免推进门框。 */
  function resolveDoorTrap(x, z, r) {
    if (!houses.length) return null;
    r = r || 0.48;
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      for (let i = 0; i < h.doors.length; i++) {
        const d = h.doors[i];
        if (!doorClosed(d)) continue;
        const rc = d.rect;
        if (!rectOverlap2(rc.x, rc.z, rc.yaw, rc.hx, rc.hz, x, z, r)) continue;

        const c = Math.cos(rc.yaw), s = Math.sin(rc.yaw);
        const dx = x - rc.x, dz = z - rc.z;
        const lx = c * dx - s * dz;
        const lz = s * dx + c * dz;
        const maxLx = Math.max(0, rc.hx - r - 0.08);
        const clx = Math.max(-maxLx, Math.min(maxLx, lx));
        const basePush = rc.hz + r + 0.08;
        const dirs = lz >= 0 ? [1, -1] : [-1, 1];
        for (let di = 0; di < dirs.length; di++) {
          const dir = dirs[di];
          const tries = [0, r * 0.6, r * 1.4, r * 2.2];
          for (let k = 0; k < tries.length; k++) {
            const nz = dir * (basePush + tries[k]);
            const nx = rc.x + c * clx + s * nz;
            const nzWorld = rc.z - s * clx + c * nz;
            if (!blocked(nx, nzWorld, r)) return { x: nx, z: nzWorld };
          }
        }
      }
    }
    return null;
  }

  function drawFallbackHouseStatic(geo, h) {
    const C = CFG.HOUSE;
    const P = PAL;
    const T = h.wallT;
    if (h.grid) {
      /* 没有 Blender 地板资产时，按矩形块画地板，绝不补成矩形外轮廓 */
      const rects = h.rects && h.rects.length ? h.rects : h.cells.map(function (c) {
        const p = cellCenter(c.cx, c.cz);
        return { x: p.x, z: p.z, w: 1, d: 1 };
      });
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        geo.box({
          x: r.x, y: 0.025, z: r.z,
          sx: r.w * CELL + 0.06, sy: 0.05, sz: r.d * CELL + 0.06,
          yaw: 0, color: [0.30, 0.21, 0.14], outline: 0
        });
      }
    } else {
      geo.box({
        x: h.x, y: 0.025, z: h.z,
        sx: h.halfW * 2 - T * 2, sy: 0.05, sz: h.halfD * 2 - T * 2,
        yaw: h.yaw, color: [0.30, 0.21, 0.14], outline: 0
      });
    }
    function drawWallGroup(list) {
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
        function put(ox, oz, y, sx, sy, sz, color, outline, shadow) {
          geo.box({
            x: m.cx + c * ox + s * oz, y: y, z: m.cz - s * ox + c * oz,
            sx: sx, sy: sy, sz: sz, yaw: m.yaw,
            color: color, outline: outline || 0, shadow: !!shadow
          });
        }
        if (m.type === 'door') {
          if (m.door && m.door.wide) {
            put(0, 0, (h.doorH + h.wallH) * 0.5, C.MODULE, h.wallH - h.doorH, T, P.wall, 0.02, true);
          } else {
            put(-0.84, 0, h.wallH * 0.5, 0.32, h.wallH, T, P.wall, 0.02, true);
            put( 0.84, 0, h.wallH * 0.5, 0.32, h.wallH, T, P.wall, 0.02, true);
            put(0, 0, (h.doorH + h.wallH) * 0.5, h.doorW, h.wallH - h.doorH, T, P.wall, 0.02, true);
          }
        } else {
          put(0, 0, h.wallH * 0.5, C.MODULE, h.wallH, T, P.wall, 0.02, true);
        }
      }
    }
    drawWallGroup(h.modules);
    drawWallGroup(h.interiorModules);
    for (let i = 0; i < h.corners.length; i++) {
      const p = h.corners[i];
      geo.box({
        x: p.x, y: 1.40, z: p.z, sx: 0.32, sy: 2.80, sz: 0.32,
        yaw: h.yaw, color: P.steel, outline: 0.012, shadow: true
      });
    }
  }

  function drawFallbackDoor(geo, door) {
    const C = CFG.HOUSE;
    const total = (door.meshYaw || door.yaw) + door.angle;
    const width = door.width || C.DOOR_W;
    const half = width * 0.5 - 0.01;
    geo.box({
      x: door.hingeX + Math.cos(total) * half,
      y: C.DOOR_H * 0.5,
      z: door.hingeZ - Math.sin(total) * half,
      sx: width - 0.02, sy: C.DOOR_H, sz: C.DOOR_T,
      yaw: total, color: PAL.wood, outline: 0.016, shadow: true
    });
  }

  function drawHouseStatic(geo) {
    if (!houses.length) return;
    const A = (typeof ASSETS !== 'undefined') ? ASSETS.house : null;
    const C = CFG.HOUSE;
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      /* 整栋房屋的平涂落地阴影；自定义轮廓按格投影，避免 L 形空角也投出阴影 */
      const sy = h.wallH + 0.5;
      if (h.grid) {
        /* 阴影代理按房屋矩形合并，不再逐格放互相重叠的盒子。
           逐格盒子会在每个 2m 格缝处产生共面阴影，门洞中央正好是格缝时
           会出现一条竖着的暗线，看起来像门框遮挡。 */
        const shadowRects = (h.rects && h.rects.length) ? h.rects : h.cells.map(function (c) {
          const p = cellCenter(c.cx, c.cz);
          return { x: p.x, z: p.z, w: 1, d: 1 };
        });
        for (let ri = 0; ri < shadowRects.length; ri++) {
          const r = shadowRects[ri];
          geo.box({
            x: r.x, y: sy * 0.5, z: r.z,
            sx: r.w * CELL + 0.04, sy: sy, sz: r.d * CELL + 0.04,
            yaw: 0, color: [0, 0, 0], outline: 0,
            castOnly: true, shadow: true
          });
        }
      } else {
        geo.box({
          x: h.x, y: sy * 0.5, z: h.z,
          sx: h.halfW * 2 + 0.7, sy: sy, sz: h.halfD * 2 + 0.7,
          yaw: h.yaw, color: [0, 0, 0], outline: 0,
          castOnly: true, shadow: true
        });
      }
      if (!A || !A.ready) {
        drawFallbackHouseStatic(geo, h);
        continue;
      }
      if (h.grid && h.rects.length) {
        /* 自定义房屋使用整块平涂地板：不铺 2m 瓷砖，因此没有格缝。
           地板颜色沿用房屋地板的深木色，轮廓由墙体勾勒。 */
        for (let i = 0; i < h.rects.length; i++) {
          const r = h.rects[i];
          geo.box({
            x: r.x, y: 0.025, z: r.z,
            sx: r.w * CELL + 0.04, sy: 0.05, sz: r.d * CELL + 0.04,
            yaw: 0, color: [0.31, 0.22, 0.15], outline: 0
          });
        }
      } else {
        for (let i = 0; i < h.floorCells.length; i++) {
          const cell = h.floorCells[i];
          geo.mesh(A.floor, { x: cell.x, y: 0, z: cell.z, yaw: cell.yaw });
        }
      }
      function drawWallGroup(list) {
        for (let i = 0; i < list.length; i++) {
          const m = list[i];
          /* 双开门占两格，整段 4m 都应是门洞：只保留门楣，
             不能再画标准 1.36m 门框，否则两格之间会留下 0.64m 墙柱。 */
          if (m.type === 'door' && m.door && m.door.wide) {
            const lintelY = C.DOOR_H + (h.wallH - C.DOOR_H) * 0.5;
            let lintelX = m.cx, lintelZ = m.cz, lintelW = C.MODULE;
            if (m.door.pair) {
              /* 双开门的两格合并成一根门楣，避免两块 2m 门楣在中央接缝处
                 形成一条竖向暗线。 */
              let other = null;
              for (let k = 0; k < list.length; k++) {
                const q = list[k];
                if (q !== m && q.door && q.door.pair === m.door.pair && q.door.wide) {
                  other = q;
                  break;
                }
              }
              if (other) {
                const ax = Math.cos(m.yaw), az = -Math.sin(m.yaw);
                const s0 = m.cx * ax + m.cz * az;
                const s1 = other.cx * ax + other.cz * az;
                if (s0 > s1) continue; // 只由靠墙起点的那一格绘制整根门楣
                lintelX = (m.cx + other.cx) * 0.5;
                lintelZ = (m.cz + other.cz) * 0.5;
                lintelW = Math.abs(s1 - s0) + C.MODULE;
              }
            }
            geo.box({
              x: lintelX, y: lintelY, z: lintelZ,
              sx: lintelW, sy: h.wallH - C.DOOR_H, sz: h.wallT,
              yaw: m.yaw, color: [0.62, 0.57, 0.50], outline: 0
            });
            continue;
          }
          const mesh = m.type === 'door' ? A.wallDoor : (m.type === 'window' ? A.wallWindow : A.wall);
          if (mesh) geo.mesh(mesh, { x: m.cx, y: 0, z: m.cz, yaw: m.yaw });
        }
      }
      drawWallGroup(h.modules);
      drawWallGroup(h.interiorModules);
      for (let i = 0; i < h.corners.length; i++) {
        const p = h.corners[i];
        geo.mesh(A.corner, {
          x: p.x, y: 0, z: p.z, yaw: h.yaw,
          scaleX: 1.5, scaleZ: 1.5
        });
      }
    }
  }

  function drawFallbackRoof(geo, h) {
    const C = CFG.HOUSE;
    if (h.grid) {
      const rects = h.rects && h.rects.length ? h.rects :
        h.roofCells.map(function (c) { return { x: c.x, z: c.z, w: 1, d: 1 }; });
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        geo.box({
          x: r.x, y: C.ROOF_Y + 0.15, z: r.z,
          sx: r.w * CELL + 0.06, sy: 0.30, sz: r.d * CELL + 0.06,
          yaw: 0, color: [0.32, 0.34, 0.35], outline: 0.02, shadow: true
        });
      }
    } else {
      geo.box({
        x: h.x, y: C.ROOF_Y + 0.15, z: h.z,
        sx: h.halfW * 2 - 0.02, sy: 0.30, sz: h.halfD * 2 - 0.02,
        yaw: h.yaw, color: [0.32, 0.34, 0.35], outline: 0.02, shadow: true
      });
    }
    if (h.roofUnits.length) {
      const u = h.roofUnits[0];
      geo.box({
        x: u.x, y: C.ROOF_TOP + 0.22, z: u.z,
        sx: 1.3, sy: 0.44, sz: 1.0,
        yaw: u.yaw, color: [0.40, 0.43, 0.46], outline: 0.016, shadow: true
      });
    }
  }

  function drawHouseScene(geo, px, pz) {
    if (!houses.length) return;
    const A = (typeof ASSETS !== 'undefined') ? ASSETS.house : null;
    const C = CFG.HOUSE;
    const cull = (px !== undefined && pz !== undefined);
    for (let hi = 0; hi < houses.length; hi++) {
      const h = houses[hi];
      /* 远处房屋的门 / 屋顶不写动态几何；静态墙体和地板仍然保留。 */
      if (cull && houseDistance(h, px, pz) > 40) continue;
      for (let i = 0; i < h.doors.length; i++) {
        const door = h.doors[i];
        if (A && A.ready) {
          geo.mesh(A.door, {
            x: door.hingeX, y: 0, z: door.hingeZ,
            yaw: (door.meshYaw || door.yaw) + door.angle,
            scaleX: (door.width || C.DOOR_W) / C.DOOR_W
          });
        } else {
          drawFallbackDoor(geo, door);
        }
      }
      if (h.roofHidden) continue;
      if (!A || !A.ready) {
        drawFallbackRoof(geo, h);
        continue;
      }
      if (h.grid && h.rects.length) {
        /* 自定义房屋使用整块屋顶板，避免每 2m 瓦片接缝 */
        for (let i = 0; i < h.rects.length; i++) {
          const r = h.rects[i];
          geo.box({
            x: r.x, y: C.ROOF_Y + 0.15, z: r.z,
            sx: r.w * CELL + 0.04, sy: 0.30, sz: r.d * CELL + 0.04,
            yaw: 0, color: [0.32, 0.34, 0.35], outline: 0, shadow: true
          });
        }
      } else {
        for (let i = 0; i < h.roofCells.length; i++) {
          const cell = h.roofCells[i];
          geo.mesh(A.roofTile, { x: cell.x, y: C.ROOF_Y, z: cell.z, yaw: cell.yaw });
        }
      }
      if (A.roofUnit) {
        for (let i = 0; i < h.roofUnits.length; i++) {
          const u = h.roofUnits[i];
          geo.mesh(A.roofUnit, { x: u.x, y: C.ROOF_TOP, z: u.z, yaw: u.yaw });
        }
      }
    }
  }

  function gen(seed) {
    rngState = (seed || 1234567) >>> 0 || 1;
    W = CFG.MAP_W; H = CFG.MAP_H;
    floor = new Uint8Array(W * H);
    rooms = []; props = []; wallGaps = []; loot = [];
    respawn = null; test = null;
    chests = []; houses = []; houseCellIndex = null; pathWallEdges = null; navWalk = null; pathCornerBlocked = null;
    roadCells = null; laneMarks = []; cityStyle = false; plazaCells = null;
    pads = []; enemySpawns = []; customMap = false;
    spawnYaw = 0; floorPoints = []; mapId = ''; mapName = '';

    /* 1. 房间 */
    const target = 9;
    for (let tries = 0; tries < 400 && rooms.length < target; tries++) {
      const w = ri(5, 9), h = ri(5, 9);
      const x = ri(2, W - w - 3), z = ri(2, H - h - 3);
      let ok = true;
      for (let i = 0; i < rooms.length; i++) {
        const r = rooms[i];
        if (x < r.x + r.w + 2 && x + w + 2 > r.x && z < r.z + r.h + 2 && z + h + 2 > r.z) { ok = false; break; }
      }
      if (!ok) continue;
      rooms.push({ x: x, z: z, w: w, h: h, cx: x + (w >> 1), cz: z + (h >> 1) });
    }

    /* 2. 挖房间 */
    for (const r of rooms) {
      for (let z = r.z; z < r.z + r.h; z++) {
        for (let x = r.x; x < r.x + r.w; x++) floor[idx(x, z)] = 1;
      }
    }

    /* 3. 走廊（L 形，2 格宽） */
    function carve(cx, cz) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (Math.abs(dx) + Math.abs(dz) > 1) continue;
          if (inside(cx + dx, cz + dz)) floor[idx(cx + dx, cz + dz)] = 1;
        }
      }
    }
    for (let i = 1; i < rooms.length; i++) {
      const a = rooms[i - 1], b = rooms[i];
      let cx = a.cx, cz = a.cz;
      while (cx !== b.cx) { carve(cx, cz); cx += cx < b.cx ? 1 : -1; }
      while (cz !== b.cz) { carve(cx, cz); cz += cz < b.cz ? 1 : -1; }
      carve(b.cx, b.cz);
    }
    /* 额外连一条环线，避免一条肠子 */
    if (rooms.length > 3) {
      const a = rooms[0], b = rooms[rooms.length - 1];
      let cx = a.cx, cz = a.cz;
      while (cz !== b.cz) { carve(cx, cz); cz += cz < b.cz ? 1 : -1; }
      while (cx !== b.cx) { carve(cx, cz); cx += cx < b.cx ? 1 : -1; }
    }

    /* 4. 出生点 / 撤离台 */
    const r0 = rooms[0];
    const c0 = cellCenter(r0.cx, r0.cz);
    spawn = { x: c0.x, z: c0.z };
    const rl = rooms[rooms.length - 1];
    const cl = cellCenter(rl.cx, rl.cz);
    pad = { x: cl.x, z: cl.z, r: CFG.EXTRACT_R, hold: CFG.EXTRACT_HOLD };
    pads = [pad];
    for (let cz = 0; cz < H; cz++) {
      for (let cx = 0; cx < W; cx++) {
        if (floor[idx(cx, cz)]) floorPoints.push(cellCenter(cx, cz));
      }
    }

    /* 5. 道具 & 战利品 */
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      const n = i === 0 ? 3 : ri(2, 4);
      for (let k = 0; k < n; k++) {
        const cx = ri(r.x + 1, r.x + r.w - 2);
        const cz = ri(r.z + 1, r.z + r.h - 2);
        if (!isFloor(cx, cz)) continue;
        const c = cellCenter(cx, cz);
        if (Math.hypot(c.x - spawn.x, c.z - spawn.z) < 4.5) continue;
        if (Math.hypot(c.x - pad.x, c.z - pad.z) < pad.r + 2) continue;
        if (rnd() < 0.55) {
          props.push({
            x: c.x + (rnd() - 0.5) * 0.6, z: c.z + (rnd() - 0.5) * 0.6,
            kind: rnd() < 0.6 ? 'crate' : 'barrel',
            rot: rnd() * 6.28, h: rnd() < 0.5 ? 1.1 : 0.8,
            cr: rnd() < 0.6 ? 0.72 : 0.45
          });
        } else {
          /* 越远的房间越容易出高品质物资 */
          const dist = Math.hypot(c.x - spawn.x, c.z - spawn.z);
          const luck = Math.max(0, Math.min(1, dist / (W * CELL * 0.55)));
          const tier = ITEMS.pickTier(rnd, luck);
          loot.push({
            x: c.x, z: c.z, kind: rnd() < 0.7 ? 'case' : 'canister',
            taken: false, tier: tier.id,
            item: ITEMS.rollForTier(tier, rnd)
          });
        }
      }
    }
    /* 房间里的物资不够就补足到 LOOT_COUNT，保证每局都有可搜刮目标 */
    let guard = 0;
    while (loot.length < CFG.LOOT_COUNT && guard++ < 500) {
      const r = rooms[Math.floor(rnd() * rooms.length)];
      if (!r) break;
      const cx = ri(r.x + 1, r.x + r.w - 2);
      const cz = ri(r.z + 1, r.z + r.h - 2);
      if (!isFloor(cx, cz)) continue;
      const c = cellCenter(cx, cz);
      if (Math.hypot(c.x - spawn.x, c.z - spawn.z) < 5) continue;
      if (Math.hypot(c.x - pad.x, c.z - pad.z) < pad.r + 2) continue;
      let tooClose = false;
      for (let k = 0; k < loot.length; k++) {
        if (Math.hypot(loot[k].x - c.x, loot[k].z - c.z) < 1.4) { tooClose = true; break; }
      }
      if (tooClose) continue;
      for (let k = 0; k < props.length; k++) {
        if (Math.hypot(props[k].x - c.x, props[k].z - c.z) < 1.2) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const dist = Math.hypot(c.x - spawn.x, c.z - spawn.z);
      const luck = Math.max(0, Math.min(1, dist / (W * CELL * 0.55)));
      const tier = ITEMS.pickTier(rnd, luck);
      loot.push({
        x: c.x, z: c.z, kind: rnd() < 0.7 ? 'case' : 'canister',
        taken: false, tier: tier.id,
        item: ITEMS.rollForTier(tier, rnd)
      });
    }

    /* 6. 物资箱：普通局也生成，芯片主要从这里出 */
    const chestTarget = 4;
    let cguard = 0;
    while (chests.length < chestTarget && cguard++ < 500) {
      const r = rooms[Math.floor(rnd() * rooms.length)];
      if (!r) break;
      const cx = ri(r.x + 1, r.x + r.w - 2);
      const cz = ri(r.z + 1, r.z + r.h - 2);
      if (!isFloor(cx, cz)) continue;
      const c = cellCenter(cx, cz);
      if (Math.hypot(c.x - spawn.x, c.z - spawn.z) < 5.5) continue;
      if (Math.hypot(c.x - pad.x, c.z - pad.z) < pad.r + 2.5) continue;
      let tooClose = false;
      for (let k = 0; k < props.length; k++) {
        if (Math.hypot(props[k].x - c.x, props[k].z - c.z) < 1.8) { tooClose = true; break; }
      }
      if (tooClose) continue;
      for (let k = 0; k < loot.length; k++) {
        if (Math.hypot(loot[k].x - c.x, loot[k].z - c.z) < 3.2) { tooClose = true; break; }
      }
      if (tooClose) continue;
      for (let k = 0; k < chests.length; k++) {
        if (Math.hypot(chests[k].x - c.x, chests[k].z - c.z) < 3.0) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const dist = Math.hypot(c.x - spawn.x, c.z - spawn.z);
      const luck = Math.max(0, Math.min(1, dist / (W * CELL * 0.55)));
      chests.push(makeChest(c.x, c.z, Math.atan2(spawn.x - c.x, spawn.z - c.z), luck));
    }

    /* 7. 武器箱：容量 3×2，只出武器和芯片 */
    let weaponCrates = 0;
    const weaponTarget = CFG.WEAPON_CHEST_COUNT || 2;
    let wguard = 0;
    while (weaponCrates < weaponTarget && wguard++ < 500) {
      const r = rooms[Math.floor(rnd() * rooms.length)];
      if (!r) break;
      const cx = ri(r.x + 1, r.x + r.w - 2);
      const cz = ri(r.z + 1, r.z + r.h - 2);
      if (!isFloor(cx, cz)) continue;
      const c = cellCenter(cx, cz);
      if (Math.hypot(c.x - spawn.x, c.z - spawn.z) < 6.0) continue;
      if (Math.hypot(c.x - pad.x, c.z - pad.z) < pad.r + 3.0) continue;
      let tooClose = false;
      for (let k = 0; k < props.length; k++) {
        if (Math.hypot(props[k].x - c.x, props[k].z - c.z) < 2.0) { tooClose = true; break; }
      }
      if (tooClose) continue;
      for (let k = 0; k < loot.length; k++) {
        if (Math.hypot(loot[k].x - c.x, loot[k].z - c.z) < 3.2) { tooClose = true; break; }
      }
      if (tooClose) continue;
      for (let k = 0; k < chests.length; k++) {
        if (Math.hypot(chests[k].x - c.x, chests[k].z - c.z) < 3.4) { tooClose = true; break; }
      }
      if (tooClose) continue;
      chests.push(makeWeaponCrate(c.x, c.z, Math.atan2(spawn.x - c.x, spawn.z - c.z), rnd));
      weaponCrates++;
    }
    rebuildNavWalk();
    return api;
  }

  /* ============================================================
     程序化街区 v2：不规则城市
     - 外环路 + BSP 不规则街区（宽窄不一的主路 / 支路 / 后巷）
     - 沿街联排房屋、U / O 形内院建筑、L 形建筑、广场与空地
     - 生成 roads / lanes / plazas 附加数据，渲染成沥青、人行道、
       车道线和路缘；仍复用 loadMap() 的房屋 / 门 / 内墙 / 寻路
     ============================================================ */
  function genCity(seed) {
    rngState = (seed || 20261129) >>> 0 || 1;
    const MW = CFG.MAP_W || 44;
    const MH = CFG.MAP_H || 44;
    const margin = 1;
    const ring = Math.max(2, Math.min(3, Math.floor(Math.min(MW, MH) * 0.05)));
    const key = function (cx, cz) { return cx + ',' + cz; };
    const insideMap = function (cx, cz) {
      return cx > 0 && cz > 0 && cx < MW - 1 && cz < MH - 1;
    };
    const clampCell = function (v, a, b) { return v < a ? a : (v > b ? b : v); };

    /* 1. 全图地板：最外 1 格是外墙，其余可通行 */
    const floorRows = [];
    for (let z = 0; z < MH; z++) {
      let row = '';
      for (let x = 0; x < MW; x++) {
        row += (x === 0 || z === 0 || x === MW - 1 || z === MH - 1) ? '0' : '1';
      }
      floorRows.push(row);
    }

    const map = {
      version: 1,
      id: 'proc_city',
      name: '程序化街区',
      cols: MW, rows: MH, cell: CELL,
      cityStyle: true,
      floor: floorRows,
      roads: [], lanes: [], plazas: [],
      houses: [], props: [], chests: [], loot: [], enemies: [],
      playerSpawns: [], extractions: []
    };

    const roadSet = {};
    const occupied = {};
    const houseCells = [];
    const blocks = [];
    const plazaRects = [];
    const laneMarks = [];

    /* ---------- 道路 ---------- */
    function markRoad(x0, z0, x1, z1, kind) {
      const ax = Math.max(1, Math.min(x0, x1));
      const bx = Math.min(MW - 2, Math.max(x0, x1));
      const az = Math.max(1, Math.min(z0, z1));
      const bz = Math.min(MH - 2, Math.max(z0, z1));
      for (let z = az; z <= bz; z++) {
        for (let x = ax; x <= bx; x++) {
          const k = key(x, z);
          if (kind === 1 || !roadSet[k]) roadSet[k] = kind;
        }
      }
    }
    function markBandV(x0, z0, x1, z1, kind) {
      /* 纵向街道：只沿 z 方向各伸出 1 格，避免整条街被横向加宽 */
      markRoad(x0, z0 - 1, x1, z1 + 1, kind);
    }
    function markBandH(x0, z0, x1, z1, kind) {
      /* 横向街道：只沿 x 方向各伸出 1 格 */
      markRoad(x0 - 1, z0, x1 + 1, z1, kind);
    }    function addLaneMarks(x0, z0, x1, z1, kind) {
      if (kind !== 1) return;
      const w = x1 - x0 + 1, d = z1 - z0 + 1;
      if (w < 3 && d < 3) return;
      if (d >= w) {
        const cx = (x0 + x1 + 1) * 0.5 * CELL;
        for (let z = z0 * CELL + 0.9; z < (z1 + 1) * CELL - 0.5; z += 4.0) {
          laneMarks.push({ x: cx, z: z + 0.55, sx: 0.10, sz: 1.15 });
        }
      } else {
        const cz = (z0 + z1 + 1) * 0.5 * CELL;
        for (let x = x0 * CELL + 0.9; x < (x1 + 1) * CELL - 0.5; x += 4.0) {
          laneMarks.push({ x: x + 0.55, z: cz, sx: 1.15, sz: 0.10 });
        }
      }
    }

    /* 2. 外环路（2 格宽）+ 内部人行道 */
    const ring0 = 1;
    const ring1 = ring;
    const ringA = MW - 1 - ring;
    const ringB = MW - 2;
    const ringC = MH - 1 - ring;
    const ringD = MH - 2;
    markRoad(ring0, ring0, ringB, ring1, 1);
    markRoad(ring0, ringC, ringB, ringD, 1);
    markRoad(ring0, ring0, ring1, ringD, 1);
    markRoad(ringA, ring0, ringB, ringD, 1);

    /* 3. BSP 不规则街区 */
    const wx0 = ring0 + ring + 1;
    const wx1 = MW - 1 - ring - 2;
    const wz0 = ring0 + ring + 1;
    const wz1 = MH - 1 - ring - 2;

    function addBand(cut, z0, z1, vertical, sw) {
      if (vertical) {
        markBandV(cut, z0, cut + sw - 1, z1, 1);
        addLaneMarks(cut, z0 - 1, cut + sw - 1, z1 + 1, 1);
      } else {
        markBandH(z0, cut, z1, cut + sw - 1, 1);
        addLaneMarks(z0 - 1, cut, z1 + 1, cut + sw - 1, 1);
      }
    }

    function splitBlock(x0, z0, x1, z1, depth) {
      const w = x1 - x0 + 1, d = z1 - z0 + 1;
      const maxSize = Math.max(w, d);
      if (depth > 2 || maxSize < 14) {
        blocks.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
        return;
      }

      let vertical;
      if (w >= d * 1.3) vertical = true;
      else if (d >= w * 1.3) vertical = false;
      else vertical = rnd() < 0.5;

      const minB = 7;
      const maxSw = maxSize >= 22 ? 4 : 3;
      let sw = rnd() < 0.22 ? maxSw : (rnd() < 0.55 ? 2 : 3);
      if (vertical && w < minB * 2 + sw) vertical = false;
      else if (!vertical && d < minB * 2 + sw) vertical = true;
      if (vertical && w < minB * 2 + sw) {
        blocks.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
        return;
      }
      if (!vertical && d < minB * 2 + sw) {
        blocks.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
        return;
      }

      /* 切块位置带抖动：有的街区宽、有的窄，避免等分感 */
      const t = (rnd() < 0.3) ? (0.24 + rnd() * 0.52) : (0.34 + rnd() * 0.32);
      if (vertical) {
        const maxL = w - minB - sw;
        let L = Math.round(w * t);
        L = clampCell(L, minB, maxL);
        addBand(x0 + L, z0, z1, true, sw);
        splitBlock(x0, z0, x0 + L - 1, z1, depth + 1);
        splitBlock(x0 + L + sw, z0, x1, z1, depth + 1);
      } else {
        const maxL = d - minB - sw;
        let L = Math.round(d * t);
        L = clampCell(L, minB, maxL);
        addBand(z0 + L, x0, x1, false, sw);
        splitBlock(x0, z0, x1, z0 + L - 1, depth + 1);
        splitBlock(x0, z0 + L + sw, x1, z1, depth + 1);
      }
    }

    if (wx1 - wx0 >= 12 && wz1 - wz0 >= 12) {
      splitBlock(wx0, wz0, wx1, wz1, 0);
    } else {
      blocks.push({ x0: wx0, z0: wz0, x1: wx1, z1: wz1 });
    }

    /* 4. 部分街区里再切一条死胡同后巷 */
    function carveAlley(b) {
      const w = b.x1 - b.x0 + 1, d = b.z1 - b.z0 + 1;
      if (w < 9 || d < 9 || rnd() > 0.52) return;
      if (w <= d) {
        const ax = b.x0 + 2 + Math.floor(rnd() * Math.max(1, w - 4));
        const len = Math.min(d - 3, 4 + Math.floor(rnd() * 7));
        const fromTop = rnd() < 0.5;
        const az = fromTop ? b.z0 : b.z1 - len + 1;
        markRoad(ax, az, ax, az + len - 1, 2);
        if (rnd() < 0.35) {
          const dir = rnd() < 0.5 ? -1 : 1;
          const ex = clampCell(ax + dir * (2 + Math.floor(rnd() * 2)), b.x0 + 1, b.x1 - 1);
          markRoad(Math.min(ax, ex), az + len - 1, Math.max(ax, ex), az + len - 1, 2);
        }
      } else {
        const az = b.z0 + 2 + Math.floor(rnd() * Math.max(1, d - 4));
        const len = Math.min(w - 3, 4 + Math.floor(rnd() * 7));
        const fromLeft = rnd() < 0.5;
        const ax = fromLeft ? b.x0 : b.x1 - len + 1;
        markRoad(ax, az, ax + len - 1, az, 2);
        if (rnd() < 0.35) {
          const dir = rnd() < 0.5 ? -1 : 1;
          const ez = clampCell(az + dir * (2 + Math.floor(rnd() * 2)), b.z0 + 1, b.z1 - 1);
          markRoad(ax + len - 1, Math.min(az, ez), ax + len - 1, Math.max(az, ez), 2);
        }
      }
    }
    for (let i = 0; i < blocks.length; i++) carveAlley(blocks[i]);

    /* ---------- 房屋 ---------- */
    function canPlace(cells) {
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const k = key(c[0], c[1]);
        if (!insideMap(c[0], c[1])) return false;
        if (roadSet[k]) return false;
        if (occupied[k]) return false;
      }
      return true;
    }

    function addHouseCells(rawCells, opts) {
      opts = opts || {};
      const cells = [];
      const cellSet = {};
      for (let i = 0; i < rawCells.length; i++) {
        const c = rawCells[i];
        if (!c) continue;
        const cx = c[0] | 0, cz = c[1] | 0;
        if (!insideMap(cx, cz)) return null;
        if (roadSet[key(cx, cz)]) return null;
        if (occupied[key(cx, cz)]) return null;
        if (cellSet[key(cx, cz)]) continue;
        cellSet[key(cx, cz)] = 1;
        cells.push([cx, cz]);
      }
      if (cells.length < 6) return null;

      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < cells.length; i++) {
        const cx = cells[i][0], cz = cells[i][1];
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cz < minZ) minZ = cz;
        if (cz > maxZ) maxZ = cz;
      }
      const bw = maxX - minX + 1, bd = maxZ - minZ + 1;

      const house = {
        id: 'city_h' + map.houses.length,
        name: opts.name || ('房屋 ' + (map.houses.length + 1)),
        cells: cells,
        doors: [], partitions: [], roofUnits: []
      };

      /* 部分屋顶加设备箱，城市屋顶不会全空 */
      if (opts.roof !== false) {
        const roofN = cells.length >= 90 ? (rnd() < 0.7 ? 2 : 1)
          : cells.length >= 55 ? (rnd() < 0.8 ? 1 : 0)
          : (rnd() < 0.45 ? 1 : 0);
        for (let ri = 0; ri < roofN; ri++) {
          const c = cells[Math.floor(rnd() * cells.length)];
          house.roofUnits.push({
            x: (c[0] + 0.5) * CELL + (rnd() - 0.5) * 0.5,
            z: (c[1] + 0.5) * CELL + (rnd() - 0.5) * 0.5,
            yaw: rnd() * Math.PI * 2
          });
        }
      }

      /* 外门：优先开在街道朝向；联排房屋只开临街一侧 */
      const DIRS4 = [
        { dir: 'front', dx: 0, dz: 1 },
        { dir: 'right', dx: 1, dz: 0 },
        { dir: 'back', dx: 0, dz: -1 },
        { dir: 'left', dx: -1, dz: 0 }
      ];
      const edges = { front: [], right: [], back: [], left: [] };
      for (let i = 0; i < cells.length; i++) {
        const cx = cells[i][0], cz = cells[i][1];
        for (let di = 0; di < DIRS4.length; di++) {
          const d4 = DIRS4[di];
          const nx = cx + d4.dx, nz = cz + d4.dz;
          if (cellSet[key(nx, nz)]) continue;
          if (!insideMap(nx, nz)) continue;
          if (occupied[key(nx, nz)]) continue;
          edges[d4.dir].push(cx + ',' + cz);
        }
      }
      let sides = DIRS4.filter(function (d4) { return edges[d4.dir].length; });
      if (opts.doorDirs && opts.doorDirs.length) {
        const pref = sides.filter(function (d4) { return opts.doorDirs.indexOf(d4.dir) >= 0; });
        if (pref.length) sides = pref;
      }
      const doorMax = opts.doorMax || (cells.length >= 60 ? 2 : 1);
      const usedSides = {};
      for (let n = 0; n < doorMax; n++) {
        const free = sides.filter(function (d4) { return !usedSides[d4.dir]; });
        if (!free.length) break;
        const side = free[Math.floor(rnd() * free.length)];
        const list = edges[side.dir];
        const pick = list[Math.floor(rnd() * list.length)].split(',');
        house.doors.push({ cx: pick[0] | 0, cz: pick[1] | 0, dir: side.dir });
        usedSides[side.dir] = 1;
      }
      if (!house.doors.length && sides.length) {
        const side = sides[0];
        const pick = edges[side.dir][0].split(',');
        house.doors.push({ cx: pick[0] | 0, cz: pick[1] | 0, dir: side.dir });
      }

      /* 内墙 / 内门：与旧版一致，用并查集保证每个房间都能走到 */
      (function addPartitions() {
        const has = function (x, z) { return !!cellSet[key(x, z)]; };
        const vCount = bw >= 12 ? 2 : (bw >= 6 ? 1 : 0);
        const hCount = bd >= 12 ? 2 : (bd >= 6 ? 1 : 0);

        function pickPositions(lo, hi, count) {
          const cand = [];
          for (let v = lo; v <= hi; v++) cand.push(v);
          for (let i = cand.length - 1; i > 0; i--) {
            const j = Math.floor(rnd() * (i + 1));
            const t = cand[i]; cand[i] = cand[j]; cand[j] = t;
          }
          const out = [];
          for (let i = 0; i < cand.length && out.length < count; i++) {
            const v = cand[i];
            let ok = true;
            for (let k = 0; k < out.length; k++) {
              if (Math.abs(out[k] - v) < 3) { ok = false; break; }
            }
            if (ok) out.push(v);
          }
          return out;
        }

        pickPositions(minX + 2, maxX - 2, vCount).forEach(function (sx) {
          const segs = [];
          for (let z = minZ; z <= maxZ; z++) {
            if (has(sx, z) && has(sx + 1, z)) segs.push(z);
          }
          segs.forEach(function (z) {
            house.partitions.push({ cx: sx, cz: z, dir: 'right', door: false });
          });
        });
        pickPositions(minZ + 2, maxZ - 2, hCount).forEach(function (sz) {
          const segs = [];
          for (let x = minX; x <= maxX; x++) {
            if (has(x, sz) && has(x, sz + 1)) segs.push(x);
          }
          segs.forEach(function (x) {
            house.partitions.push({ cx: x, cz: sz, dir: 'front', door: false });
          });
        });
      })();

      (function addInteriorDoors() {
        const idOf = {};
        cells.forEach(function (c, i) { idOf[key(c[0], c[1])] = i; });
        const parent = cells.map(function (_, i) { return i; });
        function find(i) {
          while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
          return i;
        }
        function union(a, b) {
          const ra = find(a), rb = find(b);
          if (ra === rb) return false;
          parent[rb] = ra;
          return true;
        }
        const partAt = {};
        house.partitions.forEach(function (p) {
          partAt[p.dir + ':' + p.cx + ',' + p.cz] = p;
        });
        function solidEdge(x, z, dir) {
          const p = partAt[dir + ':' + x + ',' + z];
          return p && !p.door ? p : null;
        }
        cells.forEach(function (c) {
          const x = c[0], z = c[1];
          const a = idOf[key(x, z)];
          if (idOf[key(x + 1, z)] !== undefined && !solidEdge(x, z, 'right')) {
            union(a, idOf[key(x + 1, z)]);
          }
          if (idOf[key(x, z + 1)] !== undefined && !solidEdge(x, z, 'front')) {
            union(a, idOf[key(x, z + 1)]);
          }
        });
        const walls = house.partitions.filter(function (p) { return !p.door; });
        for (let i = walls.length - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1));
          const t = walls[i]; walls[i] = walls[j]; walls[j] = t;
        }
        for (let i = 0; i < walls.length; i++) {
          const p = walls[i];
          const a = idOf[key(p.cx, p.cz)];
          const b = idOf[key(p.dir === 'right' ? p.cx + 1 : p.cx,
                              p.dir === 'right' ? p.cz : p.cz + 1)];
          if (a === undefined || b === undefined) continue;
          if (find(a) === find(b)) continue;
          p.door = true;
          union(a, b);
        }
      })();

      for (let i = 0; i < cells.length; i++) {
        const k = key(cells[i][0], cells[i][1]);
        occupied[k] = 1;
        houseCells.push({ cx: cells[i][0], cz: cells[i][1], house: house });
      }
      map.houses.push(house);
      return house;
    }

    function addRectHouse(x0, z0, w, d, opts) {
      opts = opts || {};
      let cells = [];
      for (let z = z0; z < z0 + d; z++) {
        for (let x = x0; x < x0 + w; x++) cells.push([x, z]);
      }
      if (opts.notch && w >= 4 && d >= 4 && rnd() < 0.7) {
        const cw = Math.max(1, Math.round(w * 0.28));
        const cd = Math.max(1, Math.round(d * 0.28));
        const sx = rnd() < 0.5 ? x0 : x0 + w - cw;
        const sz = rnd() < 0.5 ? z0 : z0 + d - cd;
        const drop = {};
        for (let z = sz; z < sz + cd; z++) {
          for (let x = sx; x < sx + cw; x++) drop[key(x, z)] = 1;
        }
        cells = cells.filter(function (c) { return !drop[key(c[0], c[1])]; });
      }
      if (!canPlace(cells)) return null;
      return addHouseCells(cells, opts);
    }

    function ringShape(x0, z0, w, d, t, openSide, narrowGap) {
      if (w < t * 2 + 3 || d < t * 2 + 3) return null;
      const ix0 = x0 + t, ix1 = x0 + w - 1 - t;
      const iz0 = z0 + t, iz1 = z0 + d - 1 - t;
      const cells = [];
      for (let z = z0; z < z0 + d; z++) {
        for (let x = x0; x < x0 + w; x++) {
          const inCourt = (x >= ix0 && x <= ix1 && z >= iz0 && z <= iz1);
          if (inCourt) continue;
          cells.push([x, z]);
        }
      }
      const drop = {};
      if (openSide === 'back' || openSide === 'front') {
        const zz = openSide === 'back' ? z0 : z0 + d - 1;
        const zEnd = openSide === 'back' ? z0 + t - 1 : z0 + d - t;
        if (narrowGap) {
          const gx = ix0 + ((ix1 - ix0) >> 1);
          for (let z = Math.min(zz, zEnd); z <= Math.max(zz, zEnd); z++) drop[key(gx, z)] = 1;
        } else {
          for (let z = Math.min(zz, zEnd); z <= Math.max(zz, zEnd); z++) {
            for (let x = ix0; x <= ix1; x++) drop[key(x, z)] = 1;
          }
        }
      } else {
        const xx = openSide === 'left' ? x0 : x0 + w - 1;
        const xEnd = openSide === 'left' ? x0 + t - 1 : x0 + w - t;
        if (narrowGap) {
          const gz = iz0 + ((iz1 - iz0) >> 1);
          for (let x = Math.min(xx, xEnd); x <= Math.max(xx, xEnd); x++) drop[key(x, gz)] = 1;
        } else {
          for (let x = Math.min(xx, xEnd); x <= Math.max(xx, xEnd); x++) {
            for (let z = iz0; z <= iz1; z++) drop[key(x, z)] = 1;
          }
        }
      }
      const kept = cells.filter(function (c) { return !drop[key(c[0], c[1])]; });
      return kept.length >= 12 ? kept : null;
    }

    /* 街区内部切成不规则地块：地块之间留 1 格巷道，巷道连到外街。
       地块大小、形状、退界都随机，避免一整排一模一样的房子。 */
    function splitLots(x0, z0, x1, z1, depth, out) {
      const w = x1 - x0 + 1, d = z1 - z0 + 1;
      if (depth >= 3 || Math.max(w, d) < 9 || Math.min(w, d) < 5 || (Math.max(w, d) <= 10 && rnd() < 0.18)) {
        out.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
        return;
      }
      let vertical;
      if (w > d * 1.2) vertical = true;
      else if (d > w * 1.2) vertical = false;
      else vertical = rnd() < 0.5;

      const minLot = 4;
      const gap = 1;
      if (vertical) {
        if (w < minLot * 2 + gap) {
          out.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
          return;
        }
        const maxL = w - minLot - gap;
        let L = Math.round(w * (0.32 + rnd() * 0.38));
        L = clampCell(L, minLot, maxL);
        markRoad(x0 + L, z0, x0 + L + gap - 1, z1, 2);
        splitLots(x0, z0, x0 + L - 1, z1, depth + 1, out);
        splitLots(x0 + L + gap, z0, x1, z1, depth + 1, out);
      } else {
        if (d < minLot * 2 + gap) {
          out.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
          return;
        }
        const maxL = d - minLot - gap;
        let L = Math.round(d * (0.32 + rnd() * 0.38));
        L = clampCell(L, minLot, maxL);
        markRoad(x0, z0 + L, x1, z0 + L + gap - 1, 2);
        splitLots(x0, z0, x1, z0 + L - 1, depth + 1, out);
        splitLots(x0, z0 + L + gap, x1, z1, depth + 1, out);
      }
    }

    /* ---------- 5. 每个街区放建筑 ---------- */
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      const bw = b.x1 - b.x0 + 1, bd = b.z1 - b.z0 + 1;

      /* 偶尔整块做广场 / 停车场 */
      if (bw >= 8 && bd >= 8 && rnd() < 0.02) {
        plazaRects.push({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1 });
        if (rnd() < 0.55) {
          const kw = 2 + Math.floor(rnd() * 2);
          const kd = 2 + Math.floor(rnd() * 2);
          const kx = (rnd() < 0.5 ? b.x0 + 1 : b.x1 - kw - 1);
          const kz = (rnd() < 0.5 ? b.z0 + 1 : b.z1 - kd - 1);
          addRectHouse(kx, kz, kw, kd, {
            doorDirs: ['front', 'back', 'left', 'right'],
            doorMax: 1,
            name: '广场商铺'
          });
        }
        continue;
      }

      const inset = (bw >= 7 && bd >= 7 && rnd() < 0.45) ? 1 : 0;
      const x0 = b.x0 + inset, z0 = b.z0 + inset;
      const x1 = b.x1 - inset, z1 = b.z1 - inset;
      if (x1 - x0 + 1 < 3 || z1 - z0 + 1 < 3) continue;

      const lots = [];
      splitLots(x0, z0, x1, z1, 0, lots);

      for (let li = 0; li < lots.length; li++) {
        const lot = lots[li];
        const lw = lot.x1 - lot.x0 + 1, ld = lot.z1 - lot.z0 + 1;
        const area = lw * ld;
        if (lw < 3 || ld < 3 || area < 6) {
          if (lw >= 2 && ld >= 2) plazaRects.push(lot);
          continue;
        }

        /* 空地块：小广场 / 内院 / 停车场 */
        if (rnd() < 0.06) {
          plazaRects.push(lot);
          continue;
        }

        /* 部分地块退 1 格，形成不整齐的临街界面 */
        let bx0 = lot.x0, bz0 = lot.z0, bx1 = lot.x1, bz1 = lot.z1;
        if (lw >= 6 && ld >= 6 && rnd() < 0.22) {
          const side = Math.floor(rnd() * 4);
          if (side === 0) bx0 += 1;
          else if (side === 1) bx1 -= 1;
          else if (side === 2) bz0 += 1;
          else bz1 -= 1;
        }
        const w2 = bx1 - bx0 + 1, d2 = bz1 - bz0 + 1;
        if (w2 < 3 || d2 < 3) {
          plazaRects.push(lot);
          continue;
        }

        let placed = false;

        /* 大地块：U / O 形内院建筑 */
        if (w2 >= 7 && d2 >= 7 && w2 * d2 >= 40 && rnd() < 0.28) {
          const t = 2 + (rnd() < 0.5 ? 1 : 0);
          const side = ['front', 'back', 'left', 'right'][Math.floor(rnd() * 4)];
          const cells = ringShape(bx0, bz0, w2, d2, t, side, rnd() < 0.55);
          if (cells) {
            placed = !!addHouseCells(cells, {
              doorDirs: ['front', 'back', 'left', 'right'],
              doorMax: 2,
              name: '内院建筑'
            });
          }
        }

        /* L 形 / 缺角 / 普通矩形楼 */
        if (!placed) {
          const notch = (w2 >= 5 && d2 >= 5 && rnd() < 0.62);
          const h = addRectHouse(bx0, bz0, w2, d2, {
            notch: notch,
            doorDirs: ['front', 'back', 'left', 'right'],
            doorMax: (w2 * d2 >= 40 ? 2 : 1),
            name: (w2 * d2 >= 40) ? '公寓' : (rnd() < 0.5 ? '住宅' : '商铺')
          });
          placed = !!h;
        }

        if (!placed && w2 >= 4 && d2 >= 4) {
          /* 地块被巷道 / 已有房屋切得太碎时，退而求其次塞一栋小楼 */
          const sw = Math.min(w2, 4 + Math.floor(rnd() * 2));
          const sd = Math.min(d2, 4 + Math.floor(rnd() * 2));
          for (let ta = 0; ta < 6 && !placed; ta++) {
            const sx = bx0 + Math.floor(rnd() * Math.max(1, w2 - sw + 1));
            const sz = bz0 + Math.floor(rnd() * Math.max(1, d2 - sd + 1));
            const h = addRectHouse(sx, sz, sw, sd, {
              notch: sw >= 5 && sd >= 5 && rnd() < 0.4,
              doorDirs: ['front', 'back', 'left', 'right'],
              doorMax: 1,
              name: '小楼'
            });
            if (h) placed = true;
          }
        }

        if (!placed) plazaRects.push(lot);
      }
    }
    /* ---------- 6. 出生点：城市内部、镜头后方仍有空间、正前方有街景 ---------- */
    let spawnCx = clampCell(Math.round(MW * 0.22), ring0 + 1, MW - ring - 2);
    let spawnCz = ring0;
    let spawnScore = -1;
    const spawnMaxZ = Math.max(6, Math.floor(MH * 0.44));
    for (let cz = 5; cz <= spawnMaxZ; cz++) {
      for (let cx = 4; cx <= MW - 5; cx++) {
        if (occupied[key(cx, cz)]) continue;
        if (roadSet[key(cx, cz)] !== 1) continue;
        let open = true;
        for (let dz = -1; dz <= 1 && open; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const x = cx + dx, z = cz + dz;
            if (!insideMap(x, z) || occupied[key(x, z)]) { open = false; break; }
          }
        }
        if (!open) continue;
        let ahead = 0;
        for (let k = 1; k <= 10; k++) {
          const z = cz + k;
          if (!insideMap(cx, z) || occupied[key(cx, z)]) break;
          ahead++;
        }
        const score = ahead * 10 - cz * 0.15;
        if (score > spawnScore) {
          spawnScore = score;
          spawnCx = cx;
          spawnCz = cz;
        }
      }
    }
    const spawnW = cellCenter(spawnCx, spawnCz);
    map.playerSpawns.push({ x: spawnW.x, z: spawnW.z, yaw: 0 });

    /* 开放区域连通性：只走非房屋格，排除被建筑完全围死的天井 */
    const reach = {};
    (function flood() {
      const q = [[spawnCx, spawnCz]];
      reach[key(spawnCx, spawnCz)] = 1;
      for (let qi = 0; qi < q.length; qi++) {
        const cx = q[qi][0], cz = q[qi][1];
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (let di = 0; di < dirs.length; di++) {
          const nx = cx + dirs[di][0], nz = cz + dirs[di][1];
          if (!insideMap(nx, nz)) continue;
          if (occupied[key(nx, nz)]) continue;
          if (reach[key(nx, nz)]) continue;
          reach[key(nx, nz)] = 1;
          q.push([nx, nz]);
        }
      }
    })();

    const streetCells = [];
    for (const k in reach) {
      const xz = k.split(',');
      streetCells.push({ cx: xz[0] | 0, cz: xz[1] | 0 });
    }

    function worldOf(c) {
      const p = cellCenter(c.cx, c.cz);
      return { x: p.x, z: p.z };
    }
    function dist2(a, b) {
      const dx = a.x - b.x, dz = a.z - b.z;
      return dx * dx + dz * dz;
    }
    function open3x3(cx, cz) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx, z = cz + dz;
          if (!insideMap(x, z) || occupied[key(x, z)]) return false;
        }
      }
      return true;
    }
    function openNeighborCount(cx, cz) {
      let n = 0;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let i = 0; i < dirs.length; i++) {
        const x = cx + dirs[i][0], z = cz + dirs[i][1];
        if (insideMap(x, z) && !occupied[key(x, z)]) n++;
      }
      return n;
    }

    /* ---------- 7. 撤离点 ---------- */
    let extractCell = null, extractD = -1;
    for (let i = 0; i < streetCells.length; i++) {
      const c = streetCells[i];
      if (c.cx < 3 || c.cz < 3 || c.cx > MW - 4 || c.cz > MH - 4) continue;
      if (!open3x3(c.cx, c.cz)) continue;
      const p = worldOf(c);
      const d = dist2(p, spawnW);
      if (d > extractD) { extractD = d; extractCell = c; }
    }
    if (!extractCell && streetCells.length) extractCell = streetCells[streetCells.length - 1];
    const extractW = extractCell ? worldOf(extractCell) : { x: MW * CELL * 0.5, z: MH * CELL * 0.5 };
    map.extractions.push({
      x: extractW.x, z: extractW.z,
      r: CFG.EXTRACT_R, hold: CFG.EXTRACT_HOLD
    });

    /* ---------- 8. 物资 / 箱子 / 障碍 ---------- */
    const doorGuard = {};
    (function buildDoorGuard() {
      const dv = { front: [0, 1], right: [1, 0], back: [0, -1], left: [-1, 0] };
      function guard(cx, cz, dir) {
        const d = dv[dir];
        if (!d) return;
        doorGuard[key(cx, cz)] = 1;
        doorGuard[key(cx + d[0], cz + d[1])] = 1;
      }
      map.houses.forEach(function (h) {
        (h.doors || []).forEach(function (d) { guard(d.cx, d.cz, d.dir); });
        (h.partitions || []).forEach(function (p) { if (p.door) guard(p.cx, p.cz, p.dir); });
      });
    })();

    const plazaSet = {};
    for (let i = 0; i < plazaRects.length; i++) {
      const r = plazaRects[i];
      for (let z = r.z0; z <= r.z1; z++) {
        for (let x = r.x0; x <= r.x1; x++) plazaSet[key(x, z)] = 1;
      }
    }

    const interior = houseCells;
    function tooCloseToPoints(x, z, minD) {
      if (dist2({ x: x, z: z }, spawnW) < 5 * 5) return true;
      if (dist2({ x: x, z: z }, extractW) < (CFG.EXTRACT_R + 2) * (CFG.EXTRACT_R + 2)) return true;
      for (let i = 0; i < map.loot.length; i++) {
        if (dist2({ x: x, z: z }, map.loot[i]) < minD * minD) return true;
      }
      for (let i = 0; i < map.chests.length; i++) {
        if (dist2({ x: x, z: z }, map.chests[i]) < minD * minD) return true;
      }
      for (let i = 0; i < map.props.length; i++) {
        if (dist2({ x: x, z: z }, map.props[i]) < minD * minD) return true;
      }
      return false;
    }
    function luckAt(x, z) {
      const d = Math.sqrt(dist2({ x: x, z: z }, spawnW));
      return Math.max(0, Math.min(1, d / (MW * CELL * 0.55)));
    }

    const lootTarget = CFG.LOOT_COUNT || 26;
    let guard = 0;
    while (map.loot.length < lootTarget && guard++ < 3000) {
      const useInterior = interior.length && rnd() < 0.66;
      let c;
      if (useInterior) {
        c = interior[Math.floor(rnd() * interior.length)];
      } else {
        const plazaCells = streetCells.filter(function (sc) { return plazaSet[key(sc.cx, sc.cz)]; });
        const pool = (plazaCells.length && rnd() < 0.3) ? plazaCells : streetCells;
        if (!pool.length) break;
        c = pool[Math.floor(rnd() * pool.length)];
      }
      const p = worldOf(c);
      if (tooCloseToPoints(p.x, p.z, 1.5)) continue;
      map.loot.push({
        x: p.x, z: p.z,
        kind: rnd() < 0.7 ? 'case' : 'canister',
        luck: luckAt(p.x, p.z)
      });
    }

    function addChest(type, spacing) {
      let tries = 0;
      while (tries++ < 600) {
        const useInterior = interior.length && rnd() < 0.78;
        const c = useInterior
          ? interior[Math.floor(rnd() * interior.length)]
          : streetCells[Math.floor(rnd() * streetCells.length)];
        if (!c) return;
        if (doorGuard[key(c.cx, c.cz)]) continue;
        if (!useInterior && roadSet[key(c.cx, c.cz)] === 2) continue;
        if (!useInterior && openNeighborCount(c.cx, c.cz) < 3) continue;
        const p = worldOf(c);
        if (tooCloseToPoints(p.x, p.z, spacing)) continue;
        map.chests.push({
          x: p.x, z: p.z, type: type,
          yaw: rnd() * Math.PI * 2, luck: luckAt(p.x, p.z)
        });
        return;
      }
    }
    for (let i = 0; i < 4; i++) addChest('supply', 3.2);
    for (let i = 0; i < (CFG.WEAPON_CHEST_COUNT || 2); i++) addChest('weapon', 3.6);

    /* 街边 / 广场杂物：不放在后巷里，避免堵死 1 格宽通道 */
    const propCount = 18 + Math.floor(rnd() * 10);
    let pguard = 0;
    while (map.props.length < propCount && pguard++ < 1200) {
      const usePlaza = rnd() < 0.25;
      let pool = streetCells;
      if (usePlaza) {
        const pc = streetCells.filter(function (sc) { return plazaSet[key(sc.cx, sc.cz)]; });
        if (pc.length) pool = pc;
      }
      if (!pool.length) break;
      const c = pool[Math.floor(rnd() * pool.length)];
      if (!c) break;
      if (roadSet[key(c.cx, c.cz)] === 2) continue;
      if (openNeighborCount(c.cx, c.cz) < 3) continue;
      if (doorGuard[key(c.cx, c.cz)]) continue;
      const p = worldOf(c);
      if (tooCloseToPoints(p.x, p.z, 2.0)) continue;
      map.props.push({
        x: p.x + (rnd() - 0.5) * 0.6,
        z: p.z + (rnd() - 0.5) * 0.6,
        kind: rnd() < 0.6 ? 'crate' : 'barrel',
        rot: rnd() * 6.28,
        h: rnd() < 0.5 ? 1.1 : 0.8,
        cr: rnd() < 0.6 ? 0.72 : 0.45
      });
    }

    /* ---------- 9. 敌人刷新点 ---------- */
    const undeadTypes = ['zombie', 'zombie', 'zombie', 'gaunt', 'spitter'];
    function pushGroup(list, minFromSpawn, countMin, countMax, radius, type, faction) {
      if (!list.length) return false;
      for (let tries = 0; tries < 100; tries++) {
        const c = list[Math.floor(rnd() * list.length)];
        const p = worldOf(c);
        if (dist2(p, spawnW) < minFromSpawn * minFromSpawn) continue;
        map.enemies.push({
          x: p.x, z: p.z, type: type,
          count: countMin + Math.floor(rnd() * (countMax - countMin + 1)),
          radius: radius, faction: faction || ''
        });
        return true;
      }
      return false;
    }

    const housePicks = map.houses.slice();
    for (let i = housePicks.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = housePicks[i]; housePicks[i] = housePicks[j]; housePicks[j] = t;
    }
    let undeadTotal = 0;
    for (let i = 0; i < housePicks.length && undeadTotal < 26; i++) {
      const list = housePicks[i].cells.map(function (c) { return { cx: c[0], cz: c[1] }; });
      const t = undeadTypes[Math.floor(rnd() * undeadTypes.length)];
      const n = 3 + Math.floor(rnd() * 3);
      if (pushGroup(list, 14, n, n, 0.9, t, 'undead')) undeadTotal += n;
    }
    while (undeadTotal < 20 && streetCells.length) {
      if (!pushGroup(streetCells, 22, 3, 3, 2.2, 'zombie', 'undead')) break;
      undeadTotal += 3;
    }

    for (let i = 0; i < 3; i++) {
      let placed = false;
      if (rnd() < 0.7 && housePicks.length) {
        const list = housePicks[Math.floor(rnd() * housePicks.length)].cells.map(function (c) {
          return { cx: c[0], cz: c[1] };
        });
        placed = pushGroup(list, 16, 3, 3, 0.9, 'scav', 'scav');
      }
      if (!placed) pushGroup(streetCells, 16, 3, 3, 2.2, 'scav', 'scav');
    }

    const squadPt = (function () {
      for (let tries = 0; tries < 160; tries++) {
        const c = streetCells[Math.floor(rnd() * streetCells.length)];
        if (!c) break;
        if (!open3x3(c.cx, c.cz)) continue;
        const p = worldOf(c);
        if (dist2(p, spawnW) < 26 * 26) continue;
        return p;
      }
      return null;
    })();
    if (squadPt) {
      map.enemies.push({
        x: squadPt.x, z: squadPt.z, type: 'squad',
        count: 1, radius: CFG.SQUAD.spawnRadius, faction: ''
      });
    }

    /* ---------- 10. 导出道路 / 车道 / 广场数据 ---------- */
    for (const k in roadSet) {
      const xz = k.split(',');
      map.roads.push({ cx: xz[0] | 0, cz: xz[1] | 0, kind: roadSet[k] });
    }
    map.lanes = laneMarks;
    map.plazas = plazaRects;

    /* 交给自定义地图加载管线，复用完整房屋 / 街道逻辑 */
    procMap = map;
    return loadMap(map, seed);
  }
  /* ---------- 测试场 ----------
     48×48m 开放场地：
     - 东侧走廊：两墙之间放光学测试靶
     - 西侧扇形：声学测试靶
     - 北侧圆圈：热学测试靶
     - 南侧蓝色刷新点 + 东侧琥珀撤离点
     - 全图随机物资；无限体力
  */
  function genTest(seed) {
    rngState = (seed || 1234567) >>> 0 || 1;
    W = 24; H = 24;
    floor = new Uint8Array(W * H);
    rooms = [{ x: 1, z: 1, w: W - 2, h: H - 2, cx: W >> 1, cz: H >> 1 }];
    props = []; wallGaps = []; loot = []; respawn = null; test = null; chests = []; houses = []; houseCellIndex = null; pathWallEdges = null; navWalk = null; pathCornerBlocked = null;
    roadCells = null; laneMarks = []; cityStyle = false; plazaCells = null;
    pads = []; enemySpawns = []; customMap = false;
    spawnYaw = 0; floorPoints = []; mapId = ''; mapName = '';

    for (let z = 1; z < H - 1; z++) {
      for (let x = 1; x < W - 1; x++) floor[idx(x, z)] = 1;
    }
    /* 光学测试走廊：两堵竖墙，中间留 3 格宽 */
    for (let z = 3; z <= 9; z++) {
      floor[idx(16, z)] = 0;
      floor[idx(20, z)] = 0;
    }

    spawn = cellCenter(11, 20);
    pad = { x: cellCenter(20, 20).x, z: cellCenter(20, 20).z, r: CFG.EXTRACT_R, hold: CFG.EXTRACT_HOLD };
    pads = [pad];
    respawn = { x: 7, z: 42.5, r: CFG.EXTRACT_R };
    for (let cz = 0; cz < H; cz++) {
      for (let cx = 0; cx < W; cx++) {
        if (floor[idx(cx, cz)]) floorPoints.push(cellCenter(cx, cz));
      }
    }
    /* 训练配装台：站在附近按 F 可切换训练场携带的武器 / 道具 */
    const loadoutPad = { x: cellCenter(14, 20).x, z: cellCenter(14, 20).z, r: 1.7 };

    /* 三栋模块化示例房：3×2 / 4×3 / 6×5 模块，门在任意外墙模块位。
       放在训练场南侧左右两翼，给中间留出通往北侧靶区的通道。
       改尺寸/门：makeHouse(x, z, yaw, wModules, dModules, doorList, id)，模块数 2–12。 */
    houses.push(makeHouse(7, 35, 0, 3, 2, [
      { side: 'front', index: 1 }
    ], 'small', [
      /* 6×4m 横向隔断，中间一扇内门 */
      { axis: 'x', line: 0, from: -3, to: 3, doors: [1] }
    ]));
    houses.push(makeHouse(16, 35, 0, 4, 3, [
      { side: 'front', index: 2 },
      { side: 'right', index: 1 }
    ], 'medium', [
      /* 8×6m 纵向隔断，中间一扇内门 */
      { axis: 'z', line: 0, from: -3, to: 3, doors: [1] }
    ]));
    houses.push(makeHouse(35, 30, 0, 6, 5, [
      { side: 'front', index: 1 },
      { side: 'front', index: 4 },
      { side: 'right', index: 2 }
    ], 'large', [
      /* 12×10m：一道纵向 + 一道横向隔断，三个房间 */
      { axis: 'z', line: 0, from: -5, to: 5, doors: [2] },
      { axis: 'x', line: 1, from: -6, to: 0, doors: [1] }
    ]));

    const spawns = [];
    const add = function (group, type, x, z) {
      spawns.push({ group: group, type: type, x: x, z: z });
    };

    /* 1. 两墙之间：光学武器靶 */
    const laserTypes = ['zombie', 'gaunt', 'spitter'];
    let li = 0;
    for (const zc of [4, 6, 8]) {
      for (const xc of [17, 19]) {
        const c = cellCenter(xc, zc);
        add('laser', laserTypes[li++ % laserTypes.length], c.x, c.z);
      }
    }

    /* 2. 扇形：声学武器靶（北向扇面） */
    const fanOrigin = cellCenter(6, 14);
    const fanAngles = [-28, 0, 28, -20, 0, 20, -12, 0, 12];
    const fanDists = [7, 7, 7, 10, 10, 10, 13, 13, 13];
    for (let i = 0; i < fanAngles.length; i++) {
      const a = fanAngles[i] * Math.PI / 180;
      const d = fanDists[i];
      add('fan', i % 3 === 0 ? 'gaunt' : (i % 3 === 1 ? 'zombie' : 'spitter'),
        fanOrigin.x + Math.sin(a) * d,
        fanOrigin.z - Math.cos(a) * d);
    }

    /* 3. 圆圈：热学武器靶 */
    const circleC = cellCenter(12, 6);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      add('circle', i % 3 === 0 ? 'spitter' : (i % 3 === 1 ? 'zombie' : 'gaunt'),
        circleC.x + Math.cos(a) * 2.2,
        circleC.z + Math.sin(a) * 2.2);
    }

    /* 4. 训练场物资箱：先放箱子，再让散落物资避开箱子 */
    const chestCells = [[4, 15], [15, 19], [22, 19], [22, 10]];
    for (let ci = 0; ci < chestCells.length; ci++) {
      const c = cellCenter(chestCells[ci][0], chestCells[ci][1]);
      chests.push(makeChest(c.x, c.z, Math.atan2(spawn.x - c.x, spawn.z - c.z), 0.62));
    }
    const wc = cellCenter(18, 10);
    chests.push(makeWeaponCrate(wc.x, wc.z, Math.atan2(spawn.x - wc.x, spawn.z - wc.z), rnd));

    /* 5. 随机物资 */
    let guard = 0;
    while (loot.length < 12 && guard++ < 400) {
      const cx = ri(2, W - 3);
      const cz = ri(2, H - 3);
      if (!isFloor(cx, cz)) continue;
      const c = cellCenter(cx, cz);
      if (inAnyHouse(c.x, c.z, 0.9)) continue;
      if (Math.hypot(c.x - spawn.x, c.z - spawn.z) < 3) continue;
      if (Math.hypot(c.x - pad.x, c.z - pad.z) < pad.r + 1) continue;
      if (Math.hypot(c.x - respawn.x, c.z - respawn.z) < respawn.r + 1) continue;
      if (Math.hypot(c.x - loadoutPad.x, c.z - loadoutPad.z) < loadoutPad.r + 1.2) continue;
      let tooClose = false;
      for (let i = 0; i < chests.length; i++) {
        if (Math.hypot(chests[i].x - c.x, chests[i].z - c.z) < 3.2) { tooClose = true; break; }
      }
      if (tooClose) continue;
      for (let i = 0; i < loot.length; i++) {
        if (Math.hypot(loot[i].x - c.x, loot[i].z - c.z) < 1.5) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const item = ITEMS.roll(null, rnd, 0.7);
      loot.push({
        x: c.x + (rnd() - 0.5) * 0.4,
        z: c.z + (rnd() - 0.5) * 0.4,
        kind: rnd() < 0.7 ? 'case' : 'canister',
        taken: false, tier: item.tierId, item: item
      });
    }

    test = { respawn: respawn, spawns: spawns, extractHold: 2.0, loadout: loadoutPad };
    rebuildPathWallEdges();
    rebuildNavWalk();
    return api;
  }

  /* ---------- 自定义地图 ----------
     地图数据由 js/mapstore.js 规范化：
     - floor：每行字符串，'1' 可通行 / '0' 墙体
     - houses：格子轮廓 + 外门 + 内墙
     - 其余为世界坐标（米）的箱子 / 物资点 / 刷怪点 / 出生点 / 撤离点
  */
  function loadMap(map, seed) {
    rngState = (seed || 1234567) >>> 0 || 1;
    W = Math.max(8, map.cols | 0);
    H = Math.max(8, map.rows | 0);
    floor = new Uint8Array(W * H);
    rooms = []; props = []; wallGaps = []; loot = []; chests = []; houses = []; houseCellIndex = null; pathWallEdges = null; navWalk = null; pathCornerBlocked = null;
    roadCells = null; laneMarks = []; cityStyle = false; plazaCells = null;
    pads = []; enemySpawns = []; respawn = null; test = null;
    customMap = true;
    spawnYaw = 0;
    floorPoints = [];
    mapId = map.id || '';
    mapName = map.name || '';

    for (let cz = 0; cz < H; cz++) {
      const row = map.floor[cz] || '';
      for (let cx = 0; cx < W; cx++) {
        if (row.charAt(cx) === '1') {
          floor[idx(cx, cz)] = 1;
          floorPoints.push(cellCenter(cx, cz));
        }
      }
    }

    /* 程序化城市的道路 / 巷子 / 车道线；自定义地图没有这些字段时保持原样 */
    cityStyle = !!map.cityStyle;
    if (Array.isArray(map.roads) && map.roads.length) {
      roadCells = {};
      for (let i = 0; i < map.roads.length; i++) {
        const r = map.roads[i];
        if (!r) continue;
        const cx = Array.isArray(r) ? (r[0] | 0) : (r.cx | 0);
        const cz = Array.isArray(r) ? (r[1] | 0) : (r.cz | 0);
        const kind = Array.isArray(r) ? 1 : (r.kind || 1);
        if (inside(cx, cz)) roadCells[cx + ',' + cz] = kind;
      }
    }
    if (Array.isArray(map.lanes)) {
      for (let i = 0; i < map.lanes.length; i++) {
        const m = map.lanes[i];
        if (m && isFinite(m.x) && isFinite(m.z) && isFinite(m.sx) && isFinite(m.sz)) {
          laneMarks.push({ x: +m.x, z: +m.z, sx: +m.sx, sz: +m.sz });
        }
      }
    }
    if (Array.isArray(map.plazas) && map.plazas.length) {
      plazaCells = {};
      for (let i = 0; i < map.plazas.length; i++) {
        const r = map.plazas[i];
        if (!r) continue;
        const x0 = clampNum(r.x0, 0, W - 1, 0) | 0;
        const z0 = clampNum(r.z0, 0, H - 1, 0) | 0;
        const x1 = clampNum(r.x1, x0, W - 1, x0) | 0;
        const z1 = clampNum(r.z1, z0, H - 1, z0) | 0;
        for (let cz = z0; cz <= z1; cz++) {
          for (let cx = x0; cx <= x1; cx++) plazaCells[cx + ',' + cz] = 1;
        }
      }
    }

    (map.houses || []).forEach(function (spec) {
      const h = makeGridHouse(spec);
      if (h) houses.push(h);
    });

    wallGaps = [];
    (map.wallGaps || []).forEach(function (g) {
      if (!g || !Array.isArray(g.cells) || g.cells.length !== 2) return;
      const a = g.cells[0], b = g.cells[1];
      if (!Array.isArray(a) || !Array.isArray(b)) return;
      const ax = a[0] | 0, az = a[1] | 0, bx = b[0] | 0, bz = b[1] | 0;
      if (!inside(ax, az) || !inside(bx, bz)) return;
      if (Math.abs(ax - bx) + Math.abs(az - bz) !== 1) return;
      floor[idx(ax, az)] = 1;
      floor[idx(bx, bz)] = 1;
      const ca = cellCenter(ax, az);
      const cb = cellCenter(bx, bz);
      const yaw = (az === bz) ? 0 : Math.PI * 0.5;
      const dirX = Math.cos(yaw), dirZ = -Math.sin(yaw);
      const sideW = Math.max(0.3, (CFG && CFG.WALL_GAP_SIDE_W) ? CFG.WALL_GAP_SIDE_W : 0.72);
      const sideOff = CELL - sideW * 0.5;
      wallGaps.push({
        cells: [[ax, az], [bx, bz]],
        x: (ca.x + cb.x) * 0.5,
        z: (ca.z + cb.z) * 0.5,
        yaw: yaw,
        solids: [
          { x: (ca.x + cb.x) * 0.5 - dirX * sideOff, z: (ca.z + cb.z) * 0.5 - dirZ * sideOff, yaw: yaw, hx: sideW * 0.5, hz: CELL * 0.5 },
          { x: (ca.x + cb.x) * 0.5 + dirX * sideOff, z: (ca.z + cb.z) * 0.5 + dirZ * sideOff, yaw: yaw, hx: sideW * 0.5, hz: CELL * 0.5 }
        ]
      });
    });

    (map.props || []).forEach(function (p) {
      if (!p) return;
      const kind = p.kind === 'barrel' ? 'barrel' : (p.kind === 'barrier' ? 'barrier' : 'crate');
      const obj = {
        x: +p.x, z: +p.z, kind: kind,
        rot: isFinite(p.rot) ? +p.rot : 0
      };
      if (kind === 'barrier') {
        obj.w = isFinite(p.w) ? +p.w : 2.4;
        obj.d = isFinite(p.d) ? +p.d : 0.9;
        obj.h = 0.75;
        obj.bulletBlock = isFinite(p.bulletBlock) ? +p.bulletBlock : 0.5;
      } else {
        obj.h = isFinite(p.h) ? +p.h : (kind === 'crate' ? 1.1 : 0.8);
        obj.cr = isFinite(p.cr) ? +p.cr : (kind === 'crate' ? 0.72 : 0.45);
      }
      props.push(obj);
    });

    (map.chests || []).forEach(function (p) {
      if (!p) return;
      const luck = clampNum(p.luck, 0, 1, 0.5);
      if (p.type === 'weapon') {
        chests.push(makeWeaponCrate(p.x, p.z, isFinite(p.yaw) ? +p.yaw : 0, rnd));
      } else {
        chests.push(makeChest(p.x, p.z, isFinite(p.yaw) ? +p.yaw : 0, luck));
      }
    });

    (map.loot || []).forEach(function (p) {
      if (!p) return;
      const luck = clampNum(p.luck, 0, 1, 0.5);
      const tier = ITEMS.pickTier(rnd, luck);
      const item = ITEMS.rollForTier(tier, rnd);
      loot.push({
        x: +p.x, z: +p.z,
        kind: (p.kind === 'case' || p.kind === 'canister')
          ? p.kind : (rnd() < 0.7 ? 'case' : 'canister'),
        taken: false,
        tier: tier.id,
        item: item
      });
    });

    /* 玩家出生点：取第一个；没有时退回地图中心附近 */
    const spawns = (map.playerSpawns || []).filter(function (p) {
      return p && isFinite(p.x) && isFinite(p.z);
    });
    if (spawns.length) {
      spawn = { x: +spawns[0].x, z: +spawns[0].z };
      spawnYaw = isFinite(spawns[0].yaw) ? +spawns[0].yaw : 0;
    } else {
      let best = null;
      for (let i = 0; i < floorPoints.length; i++) {
        const p = floorPoints[i];
        if (!best || Math.hypot(p.x - W * CELL * 0.5, p.z - H * CELL * 0.5) <
            Math.hypot(best.x - W * CELL * 0.5, best.z - H * CELL * 0.5)) best = p;
      }
      spawn = best || { x: W * CELL * 0.5, z: H * CELL * 0.5 };
      spawnYaw = 0;
    }

    (map.extractions || []).forEach(function (p) {
      if (!p) return;
      pads.push({
        x: +p.x, z: +p.z,
        r: clampNum(p.r, 1.5, 8, CFG.EXTRACT_R),
        hold: clampNum(p.hold, 1, 20, CFG.EXTRACT_HOLD)
      });
    });
    if (!pads.length) {
      /* 校验会拦住没有撤离点的地图；这里给一个兜底，避免直接试玩时报错 */
      let far = null, fd = -1;
      for (let i = 0; i < floorPoints.length; i++) {
        const d = Math.hypot(floorPoints[i].x - spawn.x, floorPoints[i].z - spawn.z);
        if (d > fd) { fd = d; far = floorPoints[i]; }
      }
      pad = {
        x: far ? far.x : spawn.x, z: far ? far.z : spawn.z,
        r: CFG.EXTRACT_R, hold: CFG.EXTRACT_HOLD
      };
      pads = [pad];
    } else {
      pad = pads[0];
    }

    (map.enemies || []).forEach(function (p) {
      if (!p) return;
      enemySpawns.push({
        x: +p.x, z: +p.z,
        type: String(p.type || 'zombie'),
        count: clampNum(p.count, 1, 40, 1) | 0,
        radius: clampNum(p.radius, 0, 24, 4),
        faction: (p.faction === 'scav' || p.faction === 'undead') ? p.faction : ''
      });
    });
    rebuildPathWallEdges();
    rebuildNavWalk();
    return api;
  }

  function clampNum(v, a, b, def) {
    const n = +v;
    if (!isFinite(n)) return def;
    return n < a ? a : (n > b ? b : n);
  }

  /* ---------- 静态几何 ---------- */
  function buildStatic(geo) {
    const P = PAL;
    const BARRIER_ASSET = (typeof ASSETS !== 'undefined' && ASSETS.barrier) ? ASSETS.barrier : null;
    const WALLGAP_ASSET = (typeof ASSETS !== 'undefined' && ASSETS.wallgap) ? ASSETS.wallgap : null;
    /* 勾缝底面 */
    geo.plane({
      x: W * CELL * 0.5, y: 0, z: H * CELL * 0.5,
      sx: W * CELL + 8, sz: H * CELL + 8,
      color: cityStyle ? [0.085, 0.09, 0.095] : P.grout
    });

    /* 地砖：每格一块，亮度轻微抖动。
       程序化城市改用沥青路面 + 人行道；房屋格由模块化地板覆盖，跳过底层地砖。 */
    for (let cz = 0; cz < H; cz++) {
      for (let cx = 0; cx < W; cx++) {
        if (!isFloor(cx, cz)) continue;
        const c = cellCenter(cx, cz);
        if (inAnyHouse(c.x, c.z, 0)) continue;
        const h = ((cx * 73856093) ^ (cz * 19349663)) >>> 0;
        const v = 0.965 + ((h % 100) / 100) * 0.07;
        let col;
        if (cityStyle) {
          const kind = roadKind(cx, cz);
          if (kind) {
            const base = kind === 2 ? [0.175, 0.175, 0.185] : [0.135, 0.145, 0.16];
            col = [base[0] * v, base[1] * v, base[2] * v];
          } else if (isPlaza(cx, cz)) {
            col = [0.335 * v, 0.310 * v, 0.270 * v];
          } else {
            col = [0.300 * v, 0.296 * v, 0.285 * v];
          }
        } else {
          col = [P.floor[0] * v, P.floor[1] * v, P.floor[2] * v];
        }
        geo.plane({
          x: c.x, y: 0.02, z: c.z,
          sx: CELL - 0.06, sz: CELL - 0.06,
          color: col
        });
      }
    }

    /* 车道虚线 */
    if (cityStyle && laneMarks.length) {
      for (let i = 0; i < laneMarks.length; i++) {
        const m = laneMarks[i];
        geo.plane({
          x: m.x, y: 0.032, z: m.z,
          sx: m.sx, sz: m.sz,
          color: [0.58, 0.55, 0.44]
        });
      }
    }

    /* 路缘：道路与 sidewalk / 空地交界处画一条浅色细边 */
    if (cityStyle && roadCells) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let cz = 0; cz < H; cz++) {
        for (let cx = 0; cx < W; cx++) {
          if (!isRoad(cx, cz)) continue;
          for (let di = 0; di < dirs.length; di++) {
            const nx = cx + dirs[di][0], nz = cz + dirs[di][1];
            if (!isFloor(nx, nz) || isRoad(nx, nz)) continue;
            const nc = cellCenter(nx, nz);
            if (inAnyHouse(nc.x, nc.z, 0.01)) continue;
            const c = cellCenter(cx, cz);
            if (dirs[di][0] !== 0) {
              const bx = (cx + (dirs[di][0] > 0 ? 1 : 0)) * CELL;
              geo.plane({ x: bx, y: 0.05, z: c.z, sx: 0.12, sz: CELL, color: [0.50, 0.49, 0.45] });
            } else {
              const bz = (cz + (dirs[di][1] > 0 ? 1 : 0)) * CELL;
              geo.plane({ x: c.x, y: 0.05, z: bz, sx: CELL, sz: 0.12, color: [0.50, 0.49, 0.45] });
            }
          }
        }
      }
    }

    /* 墙体：紧贴地板的实心格 */
    for (let cz = 0; cz < H; cz++) {
      for (let cx = 0; cx < W; cx++) {
        if (isFloor(cx, cz)) continue;
        let near = false;
        for (let dz = -1; dz <= 1 && !near; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (isFloor(cx + dx, cz + dz)) { near = true; break; }
          }
        }
        if (!near) continue;
        const c = cellCenter(cx, cz);
        const h = CFG.WALL_H;
        geo.box({
          x: c.x, y: h * 0.5, z: c.z,
          sx: CELL, sy: h, sz: CELL,
          color: PAL.wall, outline: 0.020, shadow: true
        });
      }
    }

    /* 围墙缺口：两格实心墙体已经被转换为地板，这里只放低矮碎石模型。
       模型不参与碰撞 / 视线 / 子弹阻挡，保持完全通行。 */
    for (let i = 0; i < wallGaps.length; i++) {
      const g = wallGaps[i];
      if (WALLGAP_ASSET && WALLGAP_ASSET.ready && WALLGAP_ASSET.body && WALLGAP_ASSET.body.length) {
        const size = WALLGAP_ASSET.size || [4, 0.62, 2];
        geo.mesh(WALLGAP_ASSET.body, {
          x: g.x, y: 0.005, z: g.z, yaw: g.yaw,
          scaleX: 4 / Math.max(0.01, size[0]),
          scaleY: 1,
          scaleZ: 2 / Math.max(0.01, size[2])
        });
      } else {
        /* 资产未加载或 file:// 拦截时的兜底：两侧完整墙 + 低矮碎石带 */
        const sideW = Math.max(0.3, (CFG && CFG.WALL_GAP_SIDE_W) ? CFG.WALL_GAP_SIDE_W : 0.72);
        const sideOff = CELL - sideW * 0.5;
        const dirX = Math.cos(g.yaw), dirZ = -Math.sin(g.yaw);
        for (let s = -1; s <= 1; s += 2) {
          geo.box({
            x: g.x + dirX * sideOff * s, y: CFG.WALL_H * 0.5,
            z: g.z + dirZ * sideOff * s,
            sx: sideW, sy: CFG.WALL_H, sz: CELL, yaw: g.yaw,
            color: PAL.wall, outline: 0.020, shadow: true
          });
        }
        geo.box({
          x: g.x, y: 0.025, z: g.z,
          sx: 3.9, sy: 0.05, sz: 1.9, yaw: g.yaw,
          color: [0.36, 0.33, 0.29], outline: 0
        });
        const cos = Math.cos(g.yaw), sin = Math.sin(g.yaw);
        const chunks = [
          [-1.2, 0.18, 0.5, 0.21], [-0.5, -0.3, 0.42, 0.16],
          [0.25, 0.35, 0.5, 0.19], [1.1, -0.15, 0.36, 0.14]
        ];
        for (let k = 0; k < chunks.length; k++) {
          const c = chunks[k];
          geo.box({
            x: g.x + c[0] * cos + c[1] * sin,
            y: c[3] * 0.5 + 0.02,
            z: g.z - c[0] * sin + c[1] * cos,
            sx: c[2], sy: c[3], sz: c[2] * 0.7, yaw: g.yaw + 0.35,
            color: [0.5, 0.455, 0.4], outline: 0.012
          });
        }
      }
    }

    /* 道具 */
    for (const p of props) {
      if (p.kind === 'barrier') {
        const w = p.w || 2.4, d = p.d || 0.9, h = p.h || 0.75;
        const A = BARRIER_ASSET;
        if (A && A.ready && A.body && A.body.length) {
          const size = A.size || [2.4, 0.75, 0.9];
          geo.mesh(A.body, {
            x: p.x, y: 0, z: p.z, yaw: p.rot || 0,
            scaleX: w / Math.max(0.01, size[0]),
            scaleY: h / Math.max(0.01, size[1]),
            scaleZ: d / Math.max(0.01, size[2])
          });
          /* OBJ 网格本身不带阴影，补一个不可见的投影盒 */
          geo.box({
            x: p.x, y: h * 0.5, z: p.z,
            sx: w, sy: h, sz: d, yaw: p.rot || 0, castOnly: true
          });
          continue;
        }
        /* 资产还没加载完时的兜底：单盒体，避免和顶盖共面闪烁 */
        geo.box({
          x: p.x, y: h * 0.5, z: p.z,
          sx: w, sy: h, sz: d, yaw: p.rot,
          color: PAL.woodD, outline: 0.02, shadow: true
        });
        continue;
      }
      if (p.kind === 'crate') {
        geo.box({ x: p.x, y: 0.55, z: p.z, sx: 1.15, sy: 1.1, sz: 1.15, yaw: p.rot, color: PAL.wood, outline: 0.02, shadow: true });
        geo.box({ x: p.x, y: 1.14, z: p.z, sx: 1.2, sy: 0.1, sz: 1.2, yaw: p.rot, color: PAL.woodD, outline: 0.014 });
      } else {
        geo.box({ x: p.x, y: 0.5, z: p.z, sx: 0.62, sy: 1.0, sz: 0.62, yaw: p.rot, color: PAL.teal, outline: 0.018, shadow: true });
        geo.box({ x: p.x, y: 0.78, z: p.z, sx: 0.68, sy: 0.08, sz: 0.68, yaw: p.rot, color: PAL.gun, outline: 0.012 });
        geo.box({ x: p.x, y: 0.98, z: p.z, sx: 0.5, sy: 0.06, sz: 0.5, yaw: p.rot, color: PAL.steel, outline: 0 });
      }
    }

    /* 撤离台 / 测试场刷新点：自定义地图可以有多个撤离点，全部都要出模型 */
    const padC = [0.94, 0.69, 0.30];
    const renderPads = (pads && pads.length) ? pads : [pad];
    for (let pi = 0; pi < renderPads.length; pi++) {
      drawPad(geo, renderPads[pi], padC, false);
    }
    if (respawn) drawPad(geo, respawn, [0.43, 0.85, 0.94], true);
    if (test && test.loadout) drawLoadoutPad(geo, test.loadout);

    /* 模块化安全屋：地板 / 墙 / 角柱进静态几何；屋顶和门是动态场景几何 */
    drawHouseStatic(geo);
    return geo;
  }

  /* 训练配装台：地面平台 + 操作台 + 悬浮全息块 */
  function drawLoadoutPad(geo, p) {
    const cyan = [0.56, 0.90, 0.96];
    geo.plane({ x: p.x, y: 0.035, z: p.z, sx: 2.7, sz: 2.7, color: [0.12, 0.19, 0.21] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      geo.box({
        x: p.x + Math.cos(a) * (p.r - 0.25), y: 0.055, z: p.z + Math.sin(a) * (p.r - 0.25),
        sx: 0.38, sy: 0.05, sz: 0.38, yaw: a, color: cyan, outline: 0, emis: true
      });
    }
    /* 操作台放在平台外侧，玩家站到平台中央即可按 F */
    const cx = p.x, cz = p.z - 1.05;
    geo.box({ x: cx, y: 0.44, z: cz, sx: 1.05, sy: 0.88, sz: 0.52, yaw: 0, color: [0.16, 0.24, 0.25], outline: 0.018, shadow: true });
    geo.box({ x: cx, y: 0.93, z: cz, sx: 0.92, sy: 0.10, sz: 0.44, yaw: 0, color: cyan, outline: 0.012 });
    geo.box({ x: cx, y: 1.02, z: cz - 0.02, sx: 0.72, sy: 0.34, sz: 0.06, yaw: 0, color: [0.08, 0.20, 0.23], outline: 0.010 });
    geo.box({ x: cx, y: 1.02, z: cz - 0.06, sx: 0.58, sy: 0.16, sz: 0.02, yaw: 0, color: cyan, outline: 0, emis: true });
    const bob = Math.sin((typeof performance !== 'undefined' ? performance.now() : 0) * 0.002) * 0.06;
    geo.box({ x: cx, y: 1.55 + bob, z: p.z, sx: 0.26, sy: 0.26, sz: 0.26, yaw: 0.6, color: cyan, outline: 0, emis: true });
  }

  function drawPad(geo, p, color, isRespawn) {
    geo.plane({ x: p.x, y: 0.03, z: p.z, sx: p.r * 2, sz: p.r * 2, color: [0.22, 0.19, 0.14] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      geo.box({
        x: p.x + Math.cos(a) * (p.r - 0.35), y: 0.06, z: p.z + Math.sin(a) * (p.r - 0.35),
        sx: 0.5, sy: 0.06, sz: 0.5, yaw: a,
        color: color, outline: 0, emis: true
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      geo.box({
        x: p.x + Math.cos(a) * p.r, y: 0.9, z: p.z + Math.sin(a) * p.r,
        sx: 0.16, sy: 1.8, sz: 0.16, color: PAL.steel, outline: 0.012, shadow: true
      });
      geo.box({
        x: p.x + Math.cos(a) * p.r, y: 1.86, z: p.z + Math.sin(a) * p.r,
        sx: 0.22, sy: 0.12, sz: 0.22, color: color, outline: 0, emis: true
      });
      geo.box({
        x: p.x + Math.cos(a) * p.r, y: 6.4, z: p.z + Math.sin(a) * p.r,
        sx: 0.09, sy: 8.6, sz: 0.09, color: color, outline: 0, emis: true
      });
      geo.box({
        x: p.x + Math.cos(a) * p.r, y: 10.7, z: p.z + Math.sin(a) * p.r,
        sx: 0.26, sy: 0.26, sz: 0.26, color: color, outline: 0, emis: true
      });
    }
    if (isRespawn) {
      geo.box({ x: p.x, y: 0.07, z: p.z, sx: 0.26, sy: 0.04, sz: 1.15, color: color, outline: 0, emis: true });
      geo.box({ x: p.x, y: 0.07, z: p.z, sx: 1.15, sy: 0.04, sz: 0.26, color: color, outline: 0, emis: true });
    }
  }

  /* ---------- 查询 ---------- */
  /* 方形道具的碰撞：用带旋转的矩形而不是圆 */
  function propHalf(p) {
    return p.kind === 'crate' ? 0.60 : 0.33;
  }

  function rectOverlap(cx, cz, yaw, h, x, z, r) {
    return rectOverlap2(cx, cz, yaw, h, h, x, z, r);
  }

  function rectOverlap2(cx, cz, yaw, hx, hz, x, z, r) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const dx = x - cx, dz = z - cz;
    const lx = c * dx - s * dz;
    const lz = s * dx + c * dz;
    const qx = lx < -hx ? -hx : (lx > hx ? hx : lx);
    const qz = lz < -hz ? -hz : (lz > hz ? hz : lz);
    const ex = lx - qx, ez = lz - qz;
    return ex * ex + ez * ez <= r * r + 1e-9;
  }

  function propOverlap(p, x, z, r) {
    if (p.kind === 'barrier') {
      return rectOverlap2(p.x, p.z, p.rot, (p.w || 2.4) * 0.5, (p.d || 0.9) * 0.5, x, z, r);
    }
    return rectOverlap(p.x, p.z, p.rot, propHalf(p), x, z, r);
  }

  function barrierAt(x, z) {
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.kind !== 'barrier') continue;
      if (rectOverlap2(p.x, p.z, p.rot, (p.w || 2.4) * 0.5, (p.d || 0.9) * 0.5, x, z, 0)) {
        return { barrier: p, index: i };
      }
    }
    return null;
  }

  function rayGapHit(x0, z0, dx, dz, maxD) {
    let best = null;
    for (let gi = 0; gi < wallGaps.length; gi++) {
      const solids = wallGaps[gi].solids || [];
      for (let i = 0; i < solids.length; i++) {
        const sol = solids[i];
        const yaw = sol.yaw || 0;
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const ox = x0 - sol.x, oz = z0 - sol.z;
        const lx = c * ox - s * oz;
        const lz = s * ox + c * oz;
        const ldx = c * dx - s * dz;
        const ldz = s * dx + c * dz;
        const hx = sol.hx, hz = sol.hz;
        let tmin = -Infinity, tmax = Infinity;
        let nlx = 0, nlz = 0;
        let miss = false;
        if (Math.abs(ldx) < 1e-8) {
          if (lx < -hx || lx > hx) miss = true;
        } else {
          let t1 = (-hx - lx) / ldx, t2 = (hx - lx) / ldx, n = -1;
          if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; n = 1; }
          if (t1 > tmin) { tmin = t1; nlx = n; nlz = 0; }
          if (t2 < tmax) tmax = t2;
        }
        if (!miss) {
          if (Math.abs(ldz) < 1e-8) {
            if (lz < -hz || lz > hz) miss = true;
          } else {
            let t1 = (-hz - lz) / ldz, t2 = (hz - lz) / ldz, n = -1;
            if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; n = 1; }
            if (t1 > tmin) { tmin = t1; nlx = 0; nlz = n; }
            if (t2 < tmax) tmax = t2;
          }
        }
        if (miss || tmax < 0 || tmin > tmax || tmin < 0 || tmin > maxD) continue;
        if (!best || tmin < best.d) {
          best = {
            d: tmin,
            nx: c * nlx + s * nlz,
            nz: -s * nlx + c * nlz
          };
        }
      }
    }
    return best;
  }

  function rayBarrierHit(x0, z0, dx, dz, maxD) {
    let best = null;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.kind !== 'barrier') continue;
      const yaw = p.rot || 0;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const ox = x0 - p.x, oz = z0 - p.z;
      const lx = c * ox - s * oz;
      const lz = s * ox + c * oz;
      const ldx = c * dx - s * dz;
      const ldz = s * dx + c * dz;
      const hx = (p.w || 2.4) * 0.5, hz = (p.d || 0.9) * 0.5;
      let tmin = -Infinity, tmax = Infinity;
      let nlx = 0, nlz = 0;
      let miss = false;

      if (Math.abs(ldx) < 1e-8) {
        if (lx < -hx || lx > hx) miss = true;
      } else {
        let t1 = (-hx - lx) / ldx, t2 = (hx - lx) / ldx, n = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; n = 1; }
        if (t1 > tmin) { tmin = t1; nlx = n; nlz = 0; }
        if (t2 < tmax) tmax = t2;
      }
      if (!miss) {
        if (Math.abs(ldz) < 1e-8) {
          if (lz < -hz || lz > hz) miss = true;
        } else {
          let t1 = (-hz - lz) / ldz, t2 = (hz - lz) / ldz, n = -1;
          if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; n = 1; }
          if (t1 > tmin) { tmin = t1; nlx = 0; nlz = n; }
          if (t2 < tmax) tmax = t2;
        }
      }
      if (miss || tmax < 0 || tmin > tmax || tmin < 0 || tmin > maxD) continue;
      const nx = c * nlx + s * nlz;
      const nz = -s * nlx + c * nlz;
      if (!best || tmin < best.d) {
        best = { d: tmin, nx: nx, nz: nz, index: i, barrier: p };
      }
    }
    return best;
  }

  function gapSolidBlocked(x, z, r) {
    for (let i = 0; i < wallGaps.length; i++) {
      const solids = wallGaps[i].solids || [];
      for (let k = 0; k < solids.length; k++) {
        const s = solids[k];
        if (rectOverlap2(s.x, s.z, s.yaw, s.hx, s.hz, x, z, r)) return true;
      }
    }
    return false;
  }

  function blocked(x, z, r, passDoors) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = Math.floor((x + dx * r) / CELL);
        const cz = Math.floor((z + dz * r) / CELL);
        if (!isFloor(cx, cz)) return true;
      }
    }
    /* 道具矩形碰撞 */
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (propOverlap(p, x, z, r)) return true;
    }
    /* 物资箱碰撞（方形，随箱子朝向） */
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (ch.corpse || ch.cr <= 0) continue;
      if (rectOverlap(ch.x, ch.z, ch.yaw || 0, 0.62, x, z, r)) return true;
    }
    if (gapSolidBlocked(x, z, r)) return true;
    if (houseBlocked(x, z, r, passDoors)) return true;
    return false;
  }

  /* 平滑移动：撞到障碍时沿墙/圆形障碍的切向滑动，而不是硬停。
     分小步推进，优先整步，其次单轴滑动，再尝试圆形障碍切线和角度偏转。 */
  /* 子弹障碍：墙体 + 不可互动的场景道具；物资箱/武器箱/尸体不挡子弹 */
  function bulletBlocked(x, z) {
    if (!isFloor(Math.floor(x / CELL), Math.floor(z / CELL))) return true;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.kind === 'barrier') continue;
      if (propOverlap(p, x, z, 0)) return true;
    }
    if (gapSolidBlocked(x, z, 0)) return true;
    if (houseBlocked(x, z, 0)) return true;
    return false;
  }

  /* 玩家附近是否有墙（用于墙体透明） */
  function nearWall(x, z, r) {
    const c = worldToCell(x, z);
    const n = Math.ceil(r / CELL) + 1;
    for (let dz = -n; dz <= n; dz++) {
      for (let dx = -n; dx <= n; dx++) {
        if (isFloor(c.cx + dx, c.cz + dz)) continue;
        const x0 = (c.cx + dx) * CELL, x1 = x0 + CELL;
        const z0 = (c.cz + dz) * CELL, z1 = z0 + CELL;
        const px = Math.max(x0, Math.min(x, x1));
        const pz = Math.max(z0, Math.min(z, z1));
        if (Math.hypot(x - px, z - pz) <= r) return true;
      }
    }
    return false;
  }

  function nearestObstacle(x, z, r) {
    let best = null, bd = Infinity;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!propOverlap(p, x, z, r)) continue;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bd) { bd = d; best = p; }
    }
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (ch.corpse || ch.cr <= 0) continue;
      if (!rectOverlap(ch.x, ch.z, ch.yaw || 0, 0.62, x, z, r)) continue;
      const d = Math.hypot(x - ch.x, z - ch.z);
      if (d < bd) { bd = d; best = ch; }
    }
    return best;
  }

  function moveCircle(x, z, dx, dz, r, passDoors) {
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-6) return { x: x, z: z };
    /* 如果单位已经被挤进墙体 / 门框里，小步移动会一直判定为 blocked，
       永远出不来。先用稍大的半径搜索最近的可站立点，把自己推出去。 */
    if (blocked(x, z, r, passDoors)) {
      let best = null, bd = Infinity;
      for (let rad = 0.15; rad <= 1.2 && !best; rad += 0.15) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          const nx = x + Math.cos(a) * rad;
          const nz = z + Math.sin(a) * rad;
          if (blocked(nx, nz, r, passDoors)) continue;
          const d = Math.hypot(nx - x, nz - z);
          if (d < bd) { bd = d; best = { x: nx, z: nz }; }
        }
      }
      if (best) { x = best.x; z = best.z; }
    }
    const maxStep = Math.max(0.08, Math.min(0.22, r * 0.55));
    const steps = Math.min(14, Math.max(1, Math.ceil(dist / maxStep)));
    const sx = dx / steps, sz = dz / steps;
    const stepLen = Math.hypot(sx, sz);
    const base = Math.atan2(sz, sx);
    let cx = x, cz = z;

    function tryAxis() {
      const firstX = Math.abs(sx) >= Math.abs(sz);
      const tries = firstX
        ? [[sx, 0], [0, sz]]
        : [[0, sz], [sx, 0]];
      for (let k = 0; k < tries.length; k++) {
        const t = tries[k];
        if (Math.abs(t[0]) + Math.abs(t[1]) < 1e-6) continue;
        if (!blocked(cx + t[0], cz + t[1], r, passDoors)) {
          cx += t[0]; cz += t[1];
          return true;
        }
      }
      return false;
    }

    function tryAngles() {
      const angles = [0.22, -0.22, 0.44, -0.44, 0.69, -0.69, 0.96, -0.96, 1.22, -1.22, 1.48, -1.48];
      for (let k = 0; k < angles.length; k++) {
        const a = base + angles[k];
        const ax = Math.cos(a) * stepLen;
        const az = Math.sin(a) * stepLen;
        if (!blocked(cx + ax, cz + az, r, passDoors)) {
          cx += ax; cz += az;
          return true;
        }
      }
      return false;
    }

    function tryCardinal() {
      const card = [[stepLen, 0], [-stepLen, 0], [0, stepLen], [0, -stepLen]];
      for (let k = 0; k < card.length; k++) {
        const t = card[k];
        if (!blocked(cx + t[0], cz + t[1], r, passDoors)) {
          cx += t[0]; cz += t[1];
          return true;
        }
      }
      return false;
    }

    for (let i = 0; i < steps; i++) {
      if (!blocked(cx + sx, cz + sz, r, passDoors)) {
        cx += sx; cz += sz;
        continue;
      }

      const obs = nearestObstacle(cx + sx, cz + sz, r);
      if (obs) {
        /* 圆形障碍：先尝试足够强的切向滑动，避免贴脸时被“吸住” */
        let nx = cx - obs.x, nz = cz - obs.z;
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        const dot = sx * nx + sz * nz;
        if (dot < 0) {
          const tx = sx - nx * dot;
          const tz = sz - nz * dot;
          if (Math.hypot(tx, tz) > stepLen * 0.3 && !blocked(cx + tx, cz + tz, r, passDoors)) {
            cx += tx; cz += tz;
            continue;
          }
        }
        /* 正面撞圆：优先角度偏转，再单轴，再直角 */
        if (tryAngles()) continue;
        if (tryAxis()) continue;
        if (tryCardinal()) continue;
      } else {
        /* 墙体/格子：单轴滑动优先 */
        if (tryAxis()) continue;
        if (tryAngles()) continue;
        if (tryCardinal()) continue;
      }
      break;
    }
    return { x: cx, z: cz };
  }

  /* 射线：返回撞墙距离（没有墙返回 maxD） */
  function rayWall(x0, z0, dx, dz, maxD, step) {
    step = step || 0.35;
    for (let d = 0; d < maxD; d += step) {
      const x = x0 + dx * d, z = z0 + dz * d;
      const c = worldToCell(x, z);
      if (!isFloor(c.cx, c.cz)) return d;
    }
    return maxD;
  }

  /* 精确射线（DDA 逐格步进）：返回撞墙距离与穿越的格子轴。
     axis = 'x' / 'z' / 'both'（正好穿过格角），没有撞墙为 null。
     光学武器用它计算反射面，掠射角下也不会漏掉墙角。 */
  function rayGridWallHit(x0, z0, dx, dz, maxD) {
    let cx = Math.floor(x0 / CELL);
    let cz = Math.floor(z0 / CELL);
    if (!isFloor(cx, cz)) return { d: 0, axis: null };

    const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
    const stepZ = dz > 0 ? 1 : (dz < 0 ? -1 : 0);
    const adx = Math.abs(dx), adz = Math.abs(dz);
    const tdx = adx > 1e-9 ? CELL / adx : Infinity;
    const tdz = adz > 1e-9 ? CELL / adz : Infinity;
    let tmx = adx > 1e-9
      ? (stepX > 0 ? ((cx + 1) * CELL - x0) / adx : (x0 - cx * CELL) / adx)
      : Infinity;
    let tmz = adz > 1e-9
      ? (stepZ > 0 ? ((cz + 1) * CELL - z0) / adz : (z0 - cz * CELL) / adz)
      : Infinity;

    for (let guard = 0; guard < 20000; guard++) {
      let axis, d;
      if (tmx < tmz) {
        d = tmx; cx += stepX; tmx += tdx; axis = 'x';
      } else if (tmz < tmx) {
        d = tmz; cz += stepZ; tmz += tdz; axis = 'z';
      } else {
        d = tmx; cx += stepX; cz += stepZ; tmx += tdx; tmz += tdz; axis = 'both';
      }
      if (d > maxD) return { d: maxD, axis: null };
      if (!isFloor(cx, cz)) return { d: d, axis: axis };
    }
    return { d: maxD, axis: null };
  }

  function rayWallHit(x0, z0, dx, dz, maxD) {
    const grid = rayGridWallHit(x0, z0, dx, dz, maxD);
    let best = grid;
    const hh = houseRayHit(x0, z0, dx, dz, maxD);
    if (hh && hh.d < best.d - 1e-6) {
      best = { d: hh.d, axis: 'house', nx: hh.nx, nz: hh.nz };
    }
    const gh = rayGapHit(x0, z0, dx, dz, maxD);
    if (gh && gh.d < best.d - 1e-6) {
      best = { d: gh.d, axis: 'gap', nx: gh.nx, nz: gh.nz };
    }
    return best;
  }

  /* 视线：两点之间是否被墙挡住 */
  function los(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) return true;
    const hit = rayWallHit(x0, z0, dx / d, dz / d, d);
    return !hit.axis || hit.d >= d - 0.35;
  }

  /* 遮挡视线：墙 + 木箱/设备；物资箱/武器箱不遮挡视野 */
  function sightBlocked(x0, z0, x1, z1, ignoreChest) {
    if (!los(x0, z0, x1, z1)) return true;
    const dx = x1 - x0, dz = z1 - z0;
    const L2 = dx * dx + dz * dz;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.kind === 'barrier') continue;
      let t = 0;
      if (L2 > 1e-6) {
        t = ((p.x - x0) * dx + (p.z - z0) * dz) / L2;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
      }
      const qx = x0 + dx * t, qz = z0 + dz * t;
      const rr = p.kind === 'crate' ? 0.62 : 0.36;
      if (Math.hypot(p.x - qx, p.z - qz) < rr) return true;
    }
    /* los() 已经通过 rayWallHit 覆盖了网格墙、房屋墙和关闭的门；
       这里不再重复跑一遍 houseSegmentBlocked。 */
    return false;
  }

  /* 2m 网格 A*：给 AI 提供绕墙路径。
     opts.blockHouseIds = { houseId: true } 时，这些房屋格不可通行。 */
  function findPath(x0, z0, x1, z1, opts) {
    opts = opts || {};
    const a = worldToCell(x0, z0), b = worldToCell(x1, z1);
    if (!inside(a.cx, a.cz) || !inside(b.cx, b.cz)) return null;
    if (!isFloor(b.cx, b.cz)) {
      /* 目标点贴着墙 / 门框时，2m 网格中心可能不是地板：
         向周围找最近的可行走格，避免整条路径直接失败导致 AI 原地等待。 */
      let fx = 0, fz = 0, fd = Infinity;
      for (let r = 1; r <= 4; r++) {
        for (let ox = -r; ox <= r; ox++) {
          for (let oz = -r; oz <= r; oz++) {
            if (Math.max(Math.abs(ox), Math.abs(oz)) !== r) continue;
            if (!isFloor(b.cx + ox, b.cz + oz)) continue;
            const dd = ox * ox + oz * oz;
            if (dd < fd) { fd = dd; fx = ox; fz = oz; }
          }
        }
        if (fd < Infinity) break;
      }
      if (fd === Infinity) return null;
      b.cx += fx; b.cz += fz;
    }
    const block = opts.blockHouseIds || null;
    const maxNodes = opts.maxNodes || 1300;
    const total = W * H;
    if (pathCap < total) {
      pathCap = total;
      pathG = new Float32Array(total);
      pathF = new Float32Array(total);
      pathParent = new Int32Array(total);
      pathClosed = new Uint8Array(total);
      pathInOpen = new Uint8Array(total);
    }
    const g = pathG, f = pathF, parent = pathParent, closed = pathClosed, inOpen = pathInOpen;
    g.fill(Infinity);
    parent.fill(-1);
    closed.fill(0);
    inOpen.fill(0);
    const start = idx(a.cx, a.cz), goal = idx(b.cx, b.cz);
    const hfn = function (cx, cz) {
      const dx = Math.abs(cx - b.cx), dz = Math.abs(cz - b.cz);
      return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
    };
    const walkable = function (cx, cz) {
      if (!isFloor(cx, cz)) return false;
      /* 木箱 / 设备 / 物资箱附近的格子不可走；目标格本身允许进入，
         这样单位可以走到障碍旁再靠最终接近 / 交互判定处理。 */
      if (navWalk && navWalk[idx(cx, cz)] === 0 && idx(cx, cz) !== goal) return false;
      if (block) {
        const c = cellCenter(cx, cz);
        const h = houseAt(c.x, c.z, 0.01);
        if (h && block[h.id || 'house']) return false;
      }
      return true;
    };
    const open = pathOpen;
    open.length = 0;
    open.push(start);
    inOpen[start] = 1;
    g[start] = 0;
    f[start] = hfn(a.cx, a.cz);
    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]
    ];
    let found = false;
    for (let guard = 0; guard < maxNodes && open.length; guard++) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) {
        if (f[open[i]] < f[open[bi]]) bi = i;
      }
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      inOpen[cur] = 0;
      if (cur === goal) { found = true; break; }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % W, cz = (cur / W) | 0;
      for (let di = 0; di < dirs.length; di++) {
        const d = dirs[di];
        const nx = cx + d[0], nz = cz + d[1];
        if (!inside(nx, nz) || !walkable(nx, nz)) continue;
        if (d[0] && d[1] && (!walkable(cx + d[0], cz) || !walkable(cx, cz + d[1]))) continue;
        /* 预计算的房屋墙体边表：A* 不能从墙格边穿过去，门洞中点仍然可通行。 */
        if (d[0] && d[1]) {
          if (pathEdgeBlocked(cx, cz, cx + d[0], cz) ||
              pathEdgeBlocked(cx, cz, cx, cz + d[1])) continue;
          /* 斜线本身也要检查墙体 / 门框，避免从门角斜穿过去 */
          if (pathCornerIsBlocked(cx, cz, nx, nz)) continue;
        } else if (pathEdgeBlocked(cx, cz, nx, nz)) {
          continue;
        }
        const ni = idx(nx, nz);
        if (closed[ni]) continue;
        const ng = g[cur] + d[2];
        if (ng < g[ni]) {
          g[ni] = ng;
          parent[ni] = cur;
          f[ni] = ng + hfn(nx, nz);
          if (!inOpen[ni]) { open.push(ni); inOpen[ni] = 1; }
        }
      }
    }
    if (!found) return null;
    const cells = [];
    let cur = goal;
    for (let guard = 0; guard < total && cur >= 0; guard++) {
      const cx = cur % W, cz = (cur / W) | 0;
      if (cur !== start) cells.push(cellCenter(cx, cz));
      cur = parent[cur];
    }
    cells.reverse();
    return cells;
  }

  function randomFloorPoint(minDistFrom, minDist) {
    /* 自定义地图没有 room 结构，直接从地板点里挑 */
    if (customMap && floorPoints.length) {
      for (let i = 0; i < 400; i++) {
        const c = floorPoints[Math.floor(rnd() * floorPoints.length)];
        if (minDistFrom && Math.hypot(c.x - minDistFrom.x, c.z - minDistFrom.z) < minDist) continue;
        return c;
      }
      return floorPoints[Math.floor(rnd() * floorPoints.length)];
    }
    for (let i = 0; i < 300; i++) {
      const r = rooms[Math.floor(rnd() * rooms.length)];
      if (!r) break;
      const cx = ri(r.x, r.x + r.w - 1);
      const cz = ri(r.z, r.z + r.h - 1);
      if (!isFloor(cx, cz)) continue;
      const c = cellCenter(cx, cz);
      if (minDistFrom && Math.hypot(c.x - minDistFrom.x, c.z - minDistFrom.z) < minDist) continue;
      return c;
    }
    return { x: spawn.x + 6, z: spawn.z + 6 };
  }

  /* 自定义地图刷新率：每个箱子 / 露天物资 / 敌人刷点独立判定。
     只在自定义地图加载完成后调用；rate=1 表示全部刷新（编辑器试玩）。 */
  function applySpawnFilter(rate) {
    const keepRate = Math.max(0, Math.min(1, isFinite(rate) ? +rate : 0.5));
    const before = { chests: chests.length, loot: loot.length, enemySpawns: enemySpawns.length };
    if (keepRate < 1) {
      for (let i = chests.length - 1; i >= 0; i--) {
        if (Math.random() >= keepRate) chests.splice(i, 1);
      }
      for (let i = loot.length - 1; i >= 0; i--) {
        if (Math.random() >= keepRate) loot.splice(i, 1);
      }
      for (let i = enemySpawns.length - 1; i >= 0; i--) {
        if (Math.random() >= keepRate) enemySpawns.splice(i, 1);
      }
      rebuildNavWalk();
    }
    return {
      rate: keepRate,
      before: before,
      after: { chests: chests.length, loot: loot.length, enemySpawns: enemySpawns.length }
    };
  }

  const api = {
    gen: gen,
    genCity: genCity,
    genTest: genTest,
    applySpawnFilter: applySpawnFilter,
    loadMap: loadMap,
    buildStatic: buildStatic,
    isFloor: isFloor,
    isFloorAt: isFloorAt,
    solidAtCell: solidAtCell,
    isRoad: isRoad,
    roadKind: roadKind,
    isPlaza: isPlaza,
    worldToCell: worldToCell,
    cellCenter: cellCenter,
    blocked: blocked,
    moveLineBlocked: moveLineBlocked,
    bulletBlocked: bulletBlocked,
    nearWall: nearWall,
    moveCircle: moveCircle,
    rayWall: rayWall,
    rayWallHit: rayWallHit,
    los: los,
    sightBlocked: sightBlocked,
    wallSightBlocked: wallSightBlocked,
    findPath: findPath,
    randomFloorPoint: randomFloorPoint,
    updateHouses: updateHouses,
    nearestDoor: nearestDoor,
    toggleDoor: toggleDoor,
    openDoor: openDoor,
    isDoorClosed: doorClosed,
    barrierAt: barrierAt,
    rayBarrierHit: rayBarrierHit,
    doorOccupied: doorOccupied,
    resolveDoorTrap: resolveDoorTrap,
    drawHouseScene: drawHouseScene,
    inAnyHouse: inAnyHouse,
    houseAt: houseAt,
    houseDistance: houseDistance,
    get houses() { return houses; },
    get wallGaps() { return wallGaps; },
    get W() { return W; },
    get H() { return H; },
    get rooms() { return rooms; },
    get spawn() { return spawn; },
    get spawnYaw() { return spawnYaw; },
    get pad() { return pad; },
    get pads() { return pads; },
    get respawn() { return respawn; },
    get test() { return test; },
    get props() { return props; },
    get loot() { return loot; },
    get chests() { return chests; },
    get enemySpawns() { return enemySpawns; },
    get customMap() { return customMap; },
    get mapId() { return mapId; },
    get mapName() { return mapName; },
    get procMap() { return procMap; },
    get cityStyle() { return cityStyle; },
    get laneMarks() { return laneMarks; }
  };
  return api;
})();
