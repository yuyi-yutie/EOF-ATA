'use strict';

/* ============================================================
   Store — 局外存档（localStorage）
   - 数据账户 / 仓库 / 战术道具 / 永久强化 / 合约 / 战绩 / 配装
   - 所有写操作立即落盘；读到坏档自动回退到新档
   ============================================================ */

const Store = (function () {
  const KEY = 'eofata3d.save.v1';
  const SAVE_VERSION = 10;
  const CHAR_COUNT = 12;
  const MASTERY_CLASS_IDS = ['acoustic', 'optical', 'thermal', 'kinetic', 'voltaic'];

  const data = defaults();

  function defaultMastery() {
    const weapons = {};
    MASTERY_CLASS_IDS.forEach(function (id) { weapons[id] = { xp: 0 }; });
    return { weapons: weapons, body: { xp: 0 }, tech: {} };
  }

  function defaults() {
    return {
      version: SAVE_VERSION,
      bank: CFG.START_BANK,
      elements: ITEMS.fullElementPool(CFG.START_ELEMENTS),
      mastery: defaultMastery(),
      stash: [],
      augments: { armor: 0, vitality: 0, pack: 0, loader: 0 },
      contracts: [],
      comms: { dailyKey: '', dailyAccepted: {}, npcAccepted: {} },
      quests: { dailyKey: '', accepted: {}, progress: {}, completed: {}, claimed: {} },
      stats: {
        runs: 0, extracts: 0, deaths: 0,
        kills: 0, looted: 0, dismantled: 0,
        bestHaul: 0, bestKills: 0, time: 0
      },
      history: [],
      char: 0,
      loadout: {
        weapons: [null, null], mags: [0, 0], carry: 0,
        gadgets: ['knife', 'grenade'], shield: 'standard',
        shieldChips: { standard: [], exoskeleton: [] }
      },
      settings: { pitch: CFG.CAM.PITCH }
    };
  }

  function num(v, d) {
    const n = parseInt(v, 10);
    return isFinite(n) ? n : d;
  }

  function clampInt(v, a, b, d) {
    const n = num(v, d);
    return n < a ? a : (n > b ? b : n);
  }

  function sanitizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.kind !== 'weapon' && !raw.name) return null;
    const tierId = TIER_BY_ID[raw.tierId] ? raw.tierId : 'common';
    const t = TIER_BY_ID[tierId];
    if (raw.kind === 'weapon') {
      const w = WEAPONS[raw.weaponId];
      if (!w) return null;
      const wt = TIER_BY_ID[w.tierId] || TIER_BY_ID.rare;
      const chips = [];
      const maxChips = chipSlotsFor(raw.weaponId);
      if (Array.isArray(raw.chips)) {
        for (let i = 0; i < raw.chips.length && chips.length < maxChips; i++) {
          const c = sanitizeChipEntry(raw.chips[i]);
          if (c) chips.push(c);
        }
      }
      return {
        kind: 'weapon',
        weaponId: raw.weaponId,
        name: w.name,
        tierId: wt.id,
        w: 3, h: 1,
        value: clampInt(raw.value, 0, 9999, w.value || 0),
        time: Math.max(1, Math.min(8, parseFloat(raw.time) || 2.6)),
        chips: chips,
        elements: raw.elements !== undefined
          ? ITEMS.cleanElements(raw.elements)
          : ITEMS.elementsForWeapon(raw.weaponId),
        gx: 0, gy: 0, rot: 0
      };
    }
    if (raw.kind === 'chip') {
      const def = CHIP_BY_ID[raw.chipId];
      if (!def) return null;
      return {
        kind: 'chip',
        chipId: def.id,
        name: def.name,
        tierId: tierId,
        w: 1, h: 1,
        value: clampInt(raw.value, 0, 9999, t.min),
        time: Math.max(0.4, Math.min(6, parseFloat(raw.time) || t.time)),
        elements: raw.elements !== undefined
          ? ITEMS.cleanElements(raw.elements)
          : ITEMS.elementsForChip(def.id),
        gx: 0, gy: 0, rot: 0
      };
    }
    return {
      kind: 'material',
      name: String(raw.name).slice(0, 24),
      tierId: tierId,
      w: clampInt(raw.w, 1, CFG.STASH_COLS, 1),
      h: clampInt(raw.h, 1, CFG.STASH_ROWS, 1),
      value: clampInt(raw.value, 0, 9999, t.min),
      time: Math.max(0.4, Math.min(6, parseFloat(raw.time) || t.time)),
      elements: raw.elements !== undefined
        ? ITEMS.cleanElements(raw.elements)
        : ITEMS.elementsForMaterial(String(raw.name), tierId),
      gx: 0, gy: 0, rot: 0
    };
  }

  function sanitizeChipEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const def = CHIP_BY_ID[raw.chipId];
    if (!def) return null;
    const tierId = TIER_BY_ID[raw.tierId] ? raw.tierId : 'common';
    return {
      chipId: def.id,
      tierId: tierId,
      value: clampInt(raw.value, 0, 9999, TIER_BY_ID[tierId].min),
      elements: raw.elements !== undefined
        ? ITEMS.cleanElements(raw.elements)
        : ITEMS.elementsForChip(def.id)
    };
  }

  function chipSlotsFor(wi) {
    if (typeof Progression !== 'undefined' && Progression.weaponChipSlots) {
      return Math.max(0, Math.min(3, Progression.weaponChipSlots(wi)));
    }
    return 3;
  }

  function makeExtraChipItems(eq, out) {
    if (!eq || eq.kind !== 'weapon') return;
    const max = chipSlotsFor(eq.weaponId);
    if (!Array.isArray(eq.chips) || eq.chips.length <= max) return;
    const extra = eq.chips.splice(max);
    for (let i = 0; i < extra.length; i++) {
      const item = ITEMS.makeChipItem(extra[i]);
      if (item) out.push(item);
    }
  }

  function returnExtraChips() {
    const extra = [];
    for (let i = 0; i < data.stash.length; i++) makeExtraChipItems(data.stash[i], extra);
    for (let i = 0; i < data.loadout.weapons.length; i++) makeExtraChipItems(data.loadout.weapons[i], extra);
    if (!extra.length) return false;
    for (let i = 0; i < extra.length; i++) {
      const item = extra[i];
      if (Grid.autoPlace(data.stash, item, CFG.STASH_COLS, CFG.STASH_ROWS)) data.stash.push(item);
      else addBank(item.value || 0);
    }
    return true;
  }

  function sanitizeEquippedWeapon(raw, legacyChips) {
    let base = raw;
    if (typeof raw === 'number') {
      base = ITEMS.makeWeaponItem(raw, { found: true });
      if (!base) return null;
      base = { weaponId: base.weaponId, value: base.value, elements: base.elements, chips: legacyChips || [] };
    }
    if (!base || typeof base !== 'object') return null;
    const w = WEAPONS[base.weaponId];
    if (!w) return null;
    const wt = TIER_BY_ID[w.tierId] || TIER_BY_ID.rare;
    const chips = [];
    /* 先保留最多 3 块芯片；超出当前武器槽数的部分由 returnExtraChips 退回仓库 */
    if (Array.isArray(base.chips)) {
      for (let i = 0; i < base.chips.length && chips.length < 3; i++) {
        const c = sanitizeChipEntry(base.chips[i]);
        if (c) chips.push(c);
      }
    }
    return {
      kind: 'weapon',
      weaponId: base.weaponId,
      name: w.name,
      tierId: wt.id,
      value: clampInt(base.value, 0, 9999, w.value || 0),
      time: 2.6,
      chips: chips,
      elements: base.elements !== undefined
        ? ITEMS.cleanElements(base.elements)
        : ITEMS.elementsForWeapon(base.weaponId)
    };
  }

  /* 道具配置：两个槽位（Q / E），最多两种不同道具；空槽用 null */
  function sanitizeGadgets(raw) {
    const out = [null, null];
    const src = Array.isArray(raw) ? raw : [];
    for (let i = 0; i < 2 && i < src.length; i++) {
      const id = src[i];
      if (!GADGET_BY_ID[id]) continue;
      if (out.indexOf(id) >= 0) continue;
      out[i] = id;
    }
    return out;
  }

  function sanitizeMastery(raw) {
    const out = defaultMastery();
    if (!raw || typeof raw !== 'object') return out;
    const ws = raw.weapons && typeof raw.weapons === 'object' ? raw.weapons : {};
    MASTERY_CLASS_IDS.forEach(function (id) {
      const rec = ws[id];
      const xp = rec && isFinite(Number(rec.xp)) ? Number(rec.xp) : 0;
      out.weapons[id].xp = Math.max(0, Math.min(9999999, xp));
    });
    const bodyXp = raw.body && isFinite(Number(raw.body.xp)) ? Number(raw.body.xp) : 0;
    out.body.xp = Math.max(0, Math.min(9999999, bodyXp));
    if (raw.tech && typeof raw.tech === 'object') {
      let n = 0;
      for (const id in raw.tech) {
        if (!raw.tech[id]) continue;
        if (n++ >= 256) break;
        out.tech[String(id).slice(0, 64)] = true;
      }
    }
    return out;
  }

  function equippedWeapon(slot) { return data.loadout.weapons[slot] || null; }
  function equippedByWeaponId(wi) {
    const list = data.loadout.weapons;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].weaponId === wi) return list[i];
    }
    return null;
  }

  function load() {
    let raw = null;
    try {
      const s = localStorage.getItem(KEY);
      raw = s ? JSON.parse(s) : null;
    } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return false;

    data.bank = Math.max(0, num(raw.bank, CFG.START_BANK));
    data.elements = ITEMS.elementPool(raw.elements);
    data.mastery = sanitizeMastery(raw.mastery);
    /* v8：旧档如果还没有任何元素库存，补发一次新档初始元素，避免旧存档无法制造 */
    if ((!raw.version || raw.version < 8) && ITEMS.elementTotal(data.elements) === 0) {
      data.elements = ITEMS.fullElementPool(CFG.START_ELEMENTS);
    }
    data.char = clampInt(raw.char, 0, CHAR_COUNT - 1, 0);

    data.stats.runs = Math.max(0, num(raw.stats && raw.stats.runs, 0));
    data.stats.extracts = Math.max(0, num(raw.stats && raw.stats.extracts, 0));
    data.stats.deaths = Math.max(0, num(raw.stats && raw.stats.deaths, 0));
    data.stats.kills = Math.max(0, num(raw.stats && raw.stats.kills, 0));
    data.stats.looted = Math.max(0, num(raw.stats && raw.stats.looted, 0));
    data.stats.dismantled = Math.max(0, num(raw.stats && raw.stats.dismantled, 0));
    data.stats.bestHaul = Math.max(0, num(raw.stats && raw.stats.bestHaul, 0));
    data.stats.bestKills = Math.max(0, num(raw.stats && raw.stats.bestKills, 0));
    data.stats.time = Math.max(0, num(raw.stats && raw.stats.time, 0));

    AUGMENTS.forEach(function (a) {
      data.augments[a.id] = clampInt(raw.augments && raw.augments[a.id], 0, a.max, 0);
    });

    data.stash = [];
    if (Array.isArray(raw.stash)) {
      for (let i = 0; i < raw.stash.length; i++) {
        const it = sanitizeItem(raw.stash[i]);
        if (it && Grid.autoPlace(data.stash, it, CFG.STASH_COLS, CFG.STASH_ROWS)) data.stash.push(it);
      }
    }

    data.contracts = [];
    if (Array.isArray(raw.contracts)) {
      for (let i = 0; i < raw.contracts.length && i < 3; i++) {
        const c = raw.contracts[i];
        if (!c || !c.kind) continue;
        data.contracts.push({
          kind: String(c.kind),
          title: String(c.title || '合约'),
          desc: String(c.desc || ''),
          target: Math.max(1, num(c.target, 1)),
          reward: Math.max(0, num(c.reward, 100)),
          progress: Math.max(0, num(c.progress, 0)),
          claimed: !!c.claimed
        });
      }
    }

    /* 联络台：每日任务接取状态 / NPC 固定任务 */
    const cm = raw.comms && typeof raw.comms === 'object' ? raw.comms : null;
    data.comms = { dailyKey: '', dailyAccepted: {}, npcAccepted: {} };
    if (cm) {
      data.comms.dailyKey = typeof cm.dailyKey === 'string' ? cm.dailyKey.slice(0, 24) : '';
      if (cm.dailyAccepted && typeof cm.dailyAccepted === 'object') {
        for (const k in cm.dailyAccepted) {
          if (cm.dailyAccepted[k]) data.comms.dailyAccepted[String(k).slice(0, 64)] = true;
        }
      }
      if (cm.npcAccepted && typeof cm.npcAccepted === 'object') {
        for (const k in cm.npcAccepted) {
          if (cm.npcAccepted[k]) data.comms.npcAccepted[String(k).slice(0, 64)] = true;
        }
      }
    }

    /* 正式任务系统：接取 / 进度 / 完成 / 已领取 */
    data.quests = { dailyKey: '', accepted: {}, progress: {}, completed: {}, claimed: {} };
    const qs = raw.quests && typeof raw.quests === 'object' ? raw.quests : null;
    if (qs) {
      if (typeof qs.dailyKey === 'string') data.quests.dailyKey = qs.dailyKey.slice(0, 24);
      ['accepted', 'completed', 'claimed'].forEach(function (name) {
        const src = qs[name];
        if (!src || typeof src !== 'object') return;
        let n = 0;
        for (const k in src) {
          if (!src[k]) continue;
          if (n++ >= 512) break;
          data.quests[name][String(k).slice(0, 128)] = true;
        }
      });
      if (qs.progress && typeof qs.progress === 'object') {
        let n = 0;
        for (const k in qs.progress) {
          const v = Math.max(0, num(qs.progress[k], 0));
          if (v <= 0) continue;
          if (n++ >= 512) break;
          data.quests.progress[String(k).slice(0, 128)] = v;
        }
      }
    }

    data.history = [];
    if (Array.isArray(raw.history)) {
      for (let i = 0; i < raw.history.length && i < 12; i++) {
        const h = raw.history[i];
        if (!h) continue;
        data.history.push({
          win: !!h.win,
          kills: Math.max(0, num(h.kills, 0)),
          loot: Math.max(0, num(h.loot, 0)),
          data: Math.max(0, num(h.data, 0)),
          value: Math.max(0, num(h.value, 0)),
          time: Math.max(0, num(h.time, 0))
        });
      }
    }

    const lo = raw.loadout || {};
    data.loadout.shield = shieldDef(lo.shield).id;
    data.loadout.shieldChips = sanitizeShieldChips(lo.shieldChips);
    const src = Array.isArray(lo.weapons) ? lo.weapons : [];
    const eq = [null, null];
    for (let i = 0; i < src.length && i < 2; i++) {
      const s = src[i];
      if (s === undefined || s === null) continue;
      let legacy = null;
      if (typeof s === 'number' && Array.isArray(raw.weaponChips)) {
        const old = raw.weaponChips[s] || [];
        legacy = [];
        /* 先保留最多 3 块旧芯片，载入后再按武器实际槽数退回仓库 */
        for (let k = 0; k < old.length && legacy.length < 3; k++) {
          const c = sanitizeChipEntry(old[k]);
          if (c) legacy.push(c);
        }
      }
      const item = sanitizeEquippedWeapon(s, legacy);
      if (item) eq[i] = item;
    }
    data.loadout.weapons = eq;
    data.loadout.mags = [
      clampInt(lo.mags && lo.mags[0], 0, CFG.CARRY_MAX_MAGS, 0),
      clampInt(lo.mags && lo.mags[1], 0, CFG.CARRY_MAX_MAGS, 0)
    ];
    data.loadout.carry = Math.max(0, Math.floor(num(lo.carry, 0) / CFG.CARRY_UNIT) * CFG.CARRY_UNIT);
    /* 旧档没有道具字段：给出默认两种，方便直接进入新系统 */
    data.loadout.gadgets = Array.isArray(lo.gadgets)
      ? sanitizeGadgets(lo.gadgets)
      : defaults().loadout.gadgets.slice();
    data.settings.pitch = clampInt(raw.settings && raw.settings.pitch, 30, 90, CFG.CAM.PITCH);
    /* v5：默认俯角统一回到 70°（旧档曾被迁移成 80°） */
    if (!raw.version || raw.version < 5) data.settings.pitch = 70;
    if (returnExtraChips()) save();

    return true;
  }

  function serialize() {
    return {
      version: SAVE_VERSION,
      bank: Math.round(data.bank),
      elements: ITEMS.elementPool(data.elements),
      mastery: {
        weapons: (function () {
          const ws = {};
          MASTERY_CLASS_IDS.forEach(function (id) {
            const rec = data.mastery.weapons[id];
            ws[id] = { xp: Math.max(0, Math.round((rec ? rec.xp : 0) * 10) / 10) };
          });
          return ws;
        })(),
        body: { xp: Math.max(0, Math.round(data.mastery.body.xp * 10) / 10) },
        tech: data.mastery.tech
      },
      stash: data.stash.map(function (it) {
        const o = {
          kind: it.kind || 'material',
          name: it.name, tierId: it.tierId, w: it.w, h: it.h,
          value: it.value, time: it.time, gx: it.gx, gy: it.gy, rot: it.rot,
          elements: ITEMS.cleanElements(it.elements)
        };
        if (o.kind === 'chip') o.chipId = it.chipId;
        if (o.kind === 'weapon') {
          o.weaponId = it.weaponId;
          o.chips = Array.isArray(it.chips) ? it.chips.map(function (c) {
            return {
              chipId: c.chipId,
              tierId: c.tierId,
              value: c.value | 0,
              elements: ITEMS.cleanElements(c.elements)
            };
          }) : [];
        }
        return o;
      }),
      augments: {
        armor: data.augments.armor, vitality: data.augments.vitality,
        pack: data.augments.pack, loader: data.augments.loader
      },
      contracts: data.contracts,
      comms: data.comms,
      quests: data.quests,
      stats: data.stats,
      history: data.history,
      char: data.char,
      loadout: data.loadout,
      settings: data.settings
    };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(serialize())); } catch (e) { /* ignore */ }
  }

  function reset() {
    const d = defaults();
    for (const k in d) data[k] = d[k];
    save();
  }

  /* ---------------- 账户 ---------------- */
  function bank() { return Math.floor(data.bank); }
  function addBank(n) { data.bank = Math.max(0, data.bank + n); return bank(); }
  function spend(n) {
    n = Math.round(n);
    if (n <= 0) return true;
    if (data.bank < n) return false;
    data.bank -= n;
    return true;
  }

  /* ---------------- 元素资源 ---------------- */
  function elements() { return data.elements; }
  function element(id) { return data.elements[id] || 0; }
  function addElements(map) {
    ITEMS.addElements(data.elements, map);
    return data.elements;
  }
  function canAffordElements(cost) {
    const clean = ITEMS.cleanElements(cost);
    for (const id in clean) {
      if ((data.elements[id] || 0) < clean[id]) return false;
    }
    return true;
  }
  function spendElements(cost) {
    if (!canAffordElements(cost)) return false;
    const clean = ITEMS.cleanElements(cost);
    for (const id in clean) data.elements[id] = (data.elements[id] || 0) - clean[id];
    return true;
  }

  /* ---------------- 熟练度 / 科技树 ---------------- */
  function mastery() { return data.mastery; }

  function addMasteryXp(kind, id, amount) {
    const n = Math.max(0, Number(amount) || 0);
    if (!(n > 0)) return 0;
    if (kind === 'body') {
      data.mastery.body.xp = Math.min(9999999, data.mastery.body.xp + n);
    } else {
      const rec = data.mastery.weapons[id] || (data.mastery.weapons[id] = { xp: 0 });
      rec.xp = Math.min(9999999, rec.xp + n);
    }
    save();
    return n;
  }

  function unlockTech(id) {
    if (!id) return false;
    data.mastery.tech[String(id)] = true;
    save();
    return true;
  }

  /* ---------------- 仓库 ---------------- */
  function stashAdd(item) {
    const it = Grid.cloneItem(item);
    if (!Grid.autoPlace(data.stash, it, CFG.STASH_COLS, CFG.STASH_ROWS)) return false;
    data.stash.push(it);
    return true;
  }

  /* 返回 { stored, overflowValue, overflowCount, overflowElements } */
  function stashAddMany(list) {
    let stored = 0, overflowValue = 0, overflowCount = 0;
    const overflowElements = {};
    for (let i = 0; i < list.length; i++) {
      const it = Grid.cloneItem(list[i]);
      if (Grid.autoPlace(data.stash, it, CFG.STASH_COLS, CFG.STASH_ROWS)) {
        data.stash.push(it);
        stored++;
      } else {
        overflowValue += it.value || 0;
        overflowCount++;
        ITEMS.addElements(overflowElements, it.elements);
        if (it.kind === 'weapon' && Array.isArray(it.chips)) {
          for (let k = 0; k < it.chips.length; k++) {
            ITEMS.addElements(overflowElements, it.chips[k].elements);
          }
        }
      }
    }
    if (overflowValue > 0) addBank(overflowValue);
    if (ITEMS.elementTotal(overflowElements) > 0) addElements(overflowElements);
    return {
      stored: stored,
      overflowValue: overflowValue,
      overflowCount: overflowCount,
      overflowElements: overflowElements
    };
  }

  function stashRemove(it) {
    const i = data.stash.indexOf(it);
    if (i < 0) return false;
    data.stash.splice(i, 1);
    return true;
  }

  /* 任务上交：从仓库移除指定数量的芯片，优先移除数据价值最低的。 */
  function removeStashChips(n) {
    n = Math.max(0, n | 0);
    if (!n) return true;
    const chips = data.stash.filter(function (it) { return it && it.kind === 'chip'; });
    if (chips.length < n) return false;
    chips.sort(function (a, b) { return (a.value || 0) - (b.value || 0); });
    const remove = new Set(chips.slice(0, n));
    data.stash = data.stash.filter(function (it) { return !remove.has(it); });
    save();
    return true;
  }

  function stashDismantle(it) {
    if (!stashRemove(it)) return 0;
    let v = Math.max(0, it.value || 0);
    if (typeof Progression !== 'undefined') v = Math.round(v * Progression.bodyDismantleMul());
    addBank(v);
    addElements(it.elements);
    data.stats.dismantled += v;
    save();
    if (typeof Progression !== 'undefined') Progression.awardBodyGlobal('dismantle', 1);
    return v;
  }

  function stashDismantleAll() {
    let sum = 0;
    const keep = [];
    const gainedElements = {};
    const dm = typeof Progression !== 'undefined' ? Progression.bodyDismantleMul() : 1;
    for (let i = 0; i < data.stash.length; i++) {
      const it = data.stash[i];
      if (it.kind === 'weapon') { keep.push(it); continue; }
      sum += Math.round(Math.max(0, it.value || 0) * dm);
      ITEMS.addElements(gainedElements, it.elements);
    }
    const n = data.stash.length - keep.length;
    data.stash = keep;
    addBank(sum);
    addElements(gainedElements);
    data.stats.dismantled += sum;
    save();
    if (n > 0 && typeof Progression !== 'undefined') Progression.awardBodyGlobal('dismantle', n);
    return { value: sum, count: n, elements: gainedElements };
  }

  function stashRepack() {
    data.stash = Grid.repack(data.stash, CFG.STASH_COLS, CFG.STASH_ROWS);
    save();
  }

  function stashCount() { return data.stash.length; }
  function stashValue() {
    return data.stash.reduce(function (s, it) { return s + (it.value || 0); }, 0);
  }
  function stashCells() { return Grid.usedCells(data.stash); }

  /* ---------------- 强化 ---------------- */
  function buyAugment(id) {
    const a = AUGMENTS.find(function (x) { return x.id === id; });
    if (!a) return { ok: false, msg: '未知强化' };
    const lv = data.augments[id] || 0;
    if (lv >= a.max) return { ok: false, msg: '已满级' };
    const cost = a.costs[lv];
    if (!spend(cost)) return { ok: false, msg: '数据不足' };
    data.augments[id] = lv + 1;
    save();
    return { ok: true, msg: a.name + ' → Lv.' + (lv + 1) };
  }

  /* ---------------- 配装 ---------------- */
  function loadout() { return data.loadout; }

  function setLoadout(lo) {
    const ws = [null, null];
    const src = lo && Array.isArray(lo.weapons) ? lo.weapons : [];
    for (let i = 0; i < 2; i++) {
      let s = src[i];
      if (s === undefined || s === null) continue;
      if (typeof s === 'number') s = ITEMS.makeWeaponItem(s, { found: true });
      const item = sanitizeEquippedWeapon(s);
      if (item) ws[i] = item;
    }
    data.loadout.weapons = ws;
    data.loadout.mags = [
      clampInt(lo && lo.mags && lo.mags[0], 0, CFG.CARRY_MAX_MAGS, 0),
      clampInt(lo && lo.mags && lo.mags[1], 0, CFG.CARRY_MAX_MAGS, 0)
    ];
    data.loadout.carry = Math.max(0, Math.floor((lo && lo.carry || 0) / CFG.CARRY_UNIT) * CFG.CARRY_UNIT);
    if (lo && Array.isArray(lo.gadgets)) data.loadout.gadgets = sanitizeGadgets(lo.gadgets);
    if (lo && lo.shield) data.loadout.shield = shieldDef(lo.shield).id;
    if (lo && lo.shieldChips) data.loadout.shieldChips = sanitizeShieldChips(lo.shieldChips);
    returnExtraChips();
    save();
  }

  /* 只改道具配置，不影响武器 / 弹夹 / 携带数据 */
  function setGadgets(list) {
    data.loadout.gadgets = sanitizeGadgets(list);
    save();
    return data.loadout.gadgets;
  }

  function equipWeapon(slot, item) {
    if (slot < 0 || slot > 1) return { ok: false, msg: '未知配装槽' };
    if (data.loadout.weapons[slot]) return { ok: false, msg: '该配装槽已被占用' };
    if (!item || item.kind !== 'weapon') return { ok: false, msg: '这不是武器' };
    const w = WEAPONS[item.weaponId];
    if (!w) return { ok: false, msg: '未知武器' };
    const at = data.stash.indexOf(item);
    if (at < 0) return { ok: false, msg: '武器不在仓库中' };
    const eq = sanitizeEquippedWeapon(item);
    if (!eq) return { ok: false, msg: '无法装备该武器' };
    data.stash.splice(at, 1);
    data.loadout.weapons[slot] = eq;
    returnExtraChips();
    save();
    return { ok: true, msg: w.name + ' 已装备' };
  }

  function unequipWeapon(slot) {
    const eq = data.loadout.weapons[slot];
    if (!eq) return { ok: false, msg: '该槽位没有武器' };
    const item = ITEMS.makeWeaponItem(eq.weaponId);
    if (!item) return { ok: false, msg: '无法卸下武器' };
    item.value = eq.value || item.value;
    item.tierId = eq.tierId || item.tierId;
    item.elements = eq.elements !== undefined
      ? ITEMS.cleanElements(eq.elements)
      : ITEMS.elementsForWeapon(eq.weaponId);
    item.chips = (eq.chips || []).map(function (c) { return ITEMS.cloneChipEntry(c); }).filter(Boolean);
    if (!Grid.autoPlace(data.stash, item, CFG.STASH_COLS, CFG.STASH_ROWS)) {
      return { ok: false, msg: '仓库已满 · 无法卸下武器' };
    }
    data.stash.push(item);
    data.loadout.weapons[slot] = null;
    save();
    return { ok: true, msg: '武器已放回仓库', item: item };
  }

  function clearLoadoutWeapons() {
    data.loadout.weapons = [null, null];
    save();
  }

  /* ---------------- 武器芯片（跟随具体武器物品，按配装槽独立） ---------------- */
  function weaponChips(loadoutSlot) {
    const eq = equippedWeapon(loadoutSlot);
    return eq && Array.isArray(eq.chips) ? eq.chips : [];
  }

  function installChip(loadoutSlot, item) {
    const eq = equippedWeapon(loadoutSlot);
    if (!eq) return { ok: false, msg: '该武器尚未装备' };
    const wi = eq.weaponId;
    const list = eq.chips || (eq.chips = []);
    const maxSlots = chipSlotsFor(wi);
    if (list.length >= maxSlots) return { ok: false, msg: '芯片槽已满（最多 ' + maxSlots + ' 个）' };
    const entry = ITEMS.chipEntry(item);
    if (!entry) return { ok: false, msg: '这不是芯片' };
    if (!ITEMS.chipFitsWeapon(entry, wi)) {
      const def = CHIP_BY_ID[entry.chipId];
      if (def && def.forShield) return { ok: false, msg: '该芯片只能装入护盾插槽' };
      const tag = ITEMS.chipRestriction(entry);
      return { ok: false, msg: '该芯片只能装在「' + tag + '」武器上' };
    }
    const at = data.stash.indexOf(item);
    if (at < 0) return { ok: false, msg: '芯片不在仓库中' };
    data.stash.splice(at, 1);
    list.push(entry);
    save();
    return { ok: true, msg: eq.name + ' 已装入 ' + (CHIP_BY_ID[entry.chipId] || {}).name };
  }

  function uninstallChip(loadoutSlot, chipSlot) {
    const eq = equippedWeapon(loadoutSlot);
    if (!eq) return { ok: false, msg: '该武器尚未装备' };
    const list = eq.chips || [];
    if (!list[chipSlot]) return { ok: false, msg: '该槽位没有芯片' };
    const item = ITEMS.makeChipItem(list[chipSlot]);
    if (!item || !Grid.autoPlace(data.stash, item, CFG.STASH_COLS, CFG.STASH_ROWS)) {
      return { ok: false, msg: '仓库已满 · 无法卸下芯片' };
    }
    data.stash.push(item);
    list.splice(chipSlot, 1);
    save();
    return { ok: true, msg: '芯片已卸回仓库', item: item };
  }

  /* 机库制造：消耗数据制造芯片 / 武器，成品直接进仓库 */
  function craftChip(chipId) {
    const def = CHIP_BY_ID[chipId];
    if (!def) return { ok: false, msg: '未知芯片' };
    const price = def.price || 0;
    const elemCost = ITEMS.elementsForChip(def.id);
    const elemText = ITEMS.elementSummary(elemCost);
    if (data.bank < price) return { ok: false, msg: '数据不足 · 需要 ' + price + ' NB' };
    if (elemText && !canAffordElements(elemCost)) {
      return { ok: false, msg: '元素不足 · 需要 ' + elemText };
    }
    /* 制造品不带元素：消耗元素只作为制造门槛 */
    const item = ITEMS.makeChipItem({
      chipId: def.id,
      tierId: def.tierId || 'fine',
      value: def.value
    });
    if (!item) return { ok: false, msg: '无法制造该芯片' };
    if (!Grid.autoPlace(data.stash, item, CFG.STASH_COLS, CFG.STASH_ROWS)) {
      return { ok: false, msg: '仓库已满 · 请先整理仓库' };
    }
    if (!spend(price)) return { ok: false, msg: '数据不足' };
    if (elemText) spendElements(elemCost);
    data.stash.push(item);
    save();
    if (typeof Progression !== 'undefined') Progression.awardBodyGlobal('craft', 1);
    return {
      ok: true,
      msg: def.name + ' 制造完成 · 数据 -' + price + (elemText ? ' · 元素 -' + elemText : ''),
      item: item,
      value: def.value,
      elements: elemCost
    };
  }

  function craftWeapon(wi) {
    const w = WEAPONS[wi];
    if (!w) return { ok: false, msg: '未知武器' };
    if (typeof Progression !== 'undefined' && Progression.hasWeaponBranch && !Progression.hasWeaponBranch(wi)) {
      return { ok: false, msg: '军械库科技树中未激活该武器分支' };
    }
    const price = w.craft || 0;
    const elemCost = ITEMS.elementsForWeapon(wi);
    const elemText = ITEMS.elementSummary(elemCost);
    if (data.bank < price) return { ok: false, msg: '数据不足 · 需要 ' + price + ' NB' };
    if (elemText && !canAffordElements(elemCost)) {
      return { ok: false, msg: '元素不足 · 需要 ' + elemText };
    }
    const item = ITEMS.makeWeaponItem(wi);
    if (!item) return { ok: false, msg: '无法制造该武器' };
    if (!Grid.autoPlace(data.stash, item, CFG.STASH_COLS, CFG.STASH_ROWS)) {
      return { ok: false, msg: '仓库已满 · 请先整理仓库' };
    }
    if (!spend(price)) return { ok: false, msg: '数据不足' };
    if (elemText) spendElements(elemCost);
    data.stash.push(item);
    save();
    if (typeof Progression !== 'undefined') Progression.awardBodyGlobal('craft', 1);
    return {
      ok: true,
      msg: w.name + ' 制造完成 · 数据 -' + price + (elemText ? ' · 元素 -' + elemText : ''),
      item: item,
      value: w.value,
      elements: elemCost
    };
  }

  /* 芯片修正：加法叠加，射速/换弹/后坐力设一个上限防止数值失控 */
  function weaponMods(loadoutSlot) {
    return ITEMS.computeMods(weaponChips(loadoutSlot));
  }

  function modsSummary(loadoutSlot) {
    const m = weaponMods(loadoutSlot);
    const parts = [];
    if (m.dmg) parts.push('伤害 +' + Math.round(m.dmg * 100) + '%');
    if (m.rate) parts.push('射速 +' + Math.round(m.rate * 100) + '%');
    if (m.reload) parts.push('换弹 +' + Math.round(m.reload * 100) + '%');
    if (m.recoil) parts.push('后坐 -' + Math.round(m.recoil * 100) + '%');
    if (m.coneRange) parts.push('声域 +' + Math.round(m.coneRange * 100) + '%');
    if (m.bounce) parts.push('反射 +' + m.bounce);
    if (m.zoneR) parts.push('燃域 +' + Math.round(m.zoneR * 100) + '%');
    if (m.pierce) parts.push('穿透 +' + m.pierce);
    if (m.chain) parts.push('链 +' + m.chain);
    return parts.join(' · ');
  }

  function aug(id) { return data.augments[id] || 0; }
  function char() { return data.char; }
  function setChar(i) { data.char = clampInt(i, 0, CHAR_COUNT - 1, 0); save(); }

  /* ---------------- 护盾 ---------------- */
  function shieldDef(id) {
    const list = CFG.SHIELDS || [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return list[0] || {
      id: 'standard', name: '标准护盾', short: 'SHD', color: '#6fd8ef',
      max: null, regen: true, reduction: 0, penetration: 0
    };
  }

  function shieldUnlocked(id) {
    if (typeof Progression !== 'undefined' && Progression.shieldUnlocked) {
      return Progression.shieldUnlocked(id);
    }
    return true;
  }

  function bodyVal(key) {
    return (typeof Progression !== 'undefined' && Progression.bodyEffect)
      ? Progression.bodyEffect(key) : 0;
  }

  function shieldProfileFor(id) {
    const def = shieldDef(id);
    const out = {};
    for (const k in def) out[k] = def[k];
    const chip = shieldChipMods(def.id);
    if (def.id === 'exoskeleton') {
      out.max = (def.max || 360) + Math.max(0, Math.round(bodyVal('exoMax'))) + Math.max(0, Math.round(chip.shield || 0));
      out.reduction = Math.max(0, Math.min(0.75, 0.30 + bodyVal('exoDr') + (chip.shieldDr || 0)));
      out.penetration = 0.30;
      out.slots = 1 + Math.max(0, Math.round(bodyVal('exoSlot')));
      out.regen = false;
    } else {
      out.max = CFG.PLAYER.shield + aug('armor') * 12 + bodyVal('shield') + Math.max(0, Math.round(chip.shield || 0));
      out.reduction = Math.max(0, Math.min(0.60, bodyVal('shieldDr') + (chip.shieldDr || 0)));
      out.penetration = 0;
      out.slots = Math.max(0, Math.round(bodyVal('shieldSlot')));
      out.regen = true;
    }
    out.locked = !shieldUnlocked(def.id);
    return out;
  }

  function shieldProfile() {
    const def = shieldDef(data.loadout && data.loadout.shield);
    if (!shieldUnlocked(def.id)) return shieldProfileFor('standard');
    return shieldProfileFor(def.id);
  }

  function shield() {
    return shieldProfile().id;
  }

  function setShield(id) {
    const def = shieldDef(id);
    if (!shieldUnlocked(def.id)) return shield();
    data.loadout.shield = def.id;
    save();
    return data.loadout.shield;
  }

  function sanitizeShieldChips(raw) {
    const out = {};
    const list = CFG.SHIELDS || [];
    for (let i = 0; i < list.length; i++) {
      const id = list[i].id;
      out[id] = [];
      const src = raw && Array.isArray(raw[id]) ? raw[id] : [];
      for (let k = 0; k < src.length; k++) {
        const c = sanitizeChipEntry(src[k]);
        if (c && ITEMS.chipFitsShield(c, id)) out[id].push(c);
      }
    }
    return out;
  }

  function shieldChips(id) {
    const key = shieldDef(id).id;
    if (!data.loadout.shieldChips) data.loadout.shieldChips = sanitizeShieldChips(null);
    if (!Array.isArray(data.loadout.shieldChips[key])) data.loadout.shieldChips[key] = [];
    return data.loadout.shieldChips[key];
  }

  function shieldChipMods(id) {
    const key = shieldDef(id === undefined ? shield() : id).id;
    const out = {};
    const list = shieldChips(key);
    for (let i = 0; i < list.length; i++) {
      const def = CHIP_BY_ID[list[i].chipId];
      if (!def || !def.bonus) continue;
      for (const k in def.bonus) {
        out[k] = (out[k] || 0) + (Number(def.bonus[k]) || 0);
      }
    }
    return out;
  }

  function bodyChipBonus(key, id) {
    return Math.max(0, Number((shieldChipMods(id) || {})[key]) || 0);
  }

  function bodyChipMul(key, id) {
    return 1 + Math.max(0, Math.min(0.6, bodyChipBonus(key, id)));
  }

  function bodyChipTimeMul(key, id) {
    return Math.max(0.35, 1 - Math.max(0, Math.min(0.6, bodyChipBonus(key, id))));
  }

  function shieldChipSlots(id) {
    return shieldProfileFor(id).slots;
  }

  function installShieldChip(id, item) {
    if (typeof G !== 'undefined' && G.mode === 'mission') {
      return { ok: false, msg: '局内不能更换躯体芯片' };
    }
    const key = shieldDef(id).id;
    if (!shieldUnlocked(key)) return { ok: false, msg: '该护盾尚未解锁' };
    const list = shieldChips(key);
    const slots = shieldChipSlots(key);
    if (list.length >= slots) return { ok: false, msg: '护盾插槽已满（最多 ' + slots + ' 个）' };
    const entry = ITEMS.chipEntry(item);
    if (!entry) return { ok: false, msg: '这不是芯片' };
    if (!ITEMS.chipFitsShield(entry, key)) return { ok: false, msg: '该芯片不能装入这个护盾' };
    const at = data.stash.indexOf(item);
    if (at < 0) return { ok: false, msg: '芯片不在仓库中' };
    data.stash.splice(at, 1);
    list.push(entry);
    save();
    const def = CHIP_BY_ID[entry.chipId];
    return { ok: true, msg: (def ? def.name : '芯片') + ' 已装入护盾' };
  }

  function uninstallShieldChip(id, chipSlot) {
    if (typeof G !== 'undefined' && G.mode === 'mission') {
      return { ok: false, msg: '局内不能更换躯体芯片' };
    }
    const key = shieldDef(id).id;
    const list = shieldChips(key);
    if (!list[chipSlot]) return { ok: false, msg: '该槽位没有芯片' };
    const item = ITEMS.makeChipItem(list[chipSlot]);
    if (!item || !Grid.autoPlace(data.stash, item, CFG.STASH_COLS, CFG.STASH_ROWS)) {
      return { ok: false, msg: '仓库已满 · 无法卸下芯片' };
    }
    data.stash.push(item);
    list.splice(chipSlot, 1);
    save();
    return { ok: true, msg: '芯片已卸回仓库', item: item };
  }

  /* ---------------- 派生数值 ---------------- */
  function maxHp() {
    const body = typeof Progression !== 'undefined' ? Progression.bodyEffect('hp') : 0;
    return CFG.PLAYER.hp + aug('vitality') * 12 + body + Math.round(bodyChipBonus('hp'));
  }
  function maxShield() {
    return shieldProfile().max;
  }
  function invRows() {
    const body = typeof Progression !== 'undefined' ? Progression.bodyInvRows() : 0;
    return CFG.INV_ROWS + aug('pack') + body;
  }
  function reloadMul() {
    const body = typeof Progression !== 'undefined' ? Progression.bodyReloadMul() : 1;
    return (1 - aug('loader') * 0.08) * body * bodyChipTimeMul('reload');
  }

  /* ---------------- 战绩 ---------------- */
  function recordRun(r) {
    const s = data.stats;
    s.runs++;
    s.kills += r.kills;
    s.looted += r.loot;
    s.time += Math.round(r.time);
    if (r.win) s.extracts++; else s.deaths++;
    if (r.win) {
      if (r.haul > s.bestHaul) s.bestHaul = r.haul;
      if (r.kills > s.bestKills) s.bestKills = r.kills;
    }
    data.history.unshift({
      win: !!r.win, kills: r.kills, loot: r.loot,
      data: Math.round(r.data), value: Math.round(r.haul), time: Math.round(r.time)
    });
    if (data.history.length > 12) data.history.length = 12;
    save();
  }

  function stats() { return data.stats; }
  function history() { return data.history; }
  function best() { return data.stats.bestHaul; }

  /* ---------------- 合约 ---------------- */
  function contracts() { return data.contracts; }
  function setContracts(list) { data.contracts = list; save(); }

  /* ---------------- 正式任务 ---------------- */
  function quests() { return data.quests; }

  /* ---------------- 调试：填充一套展示用存档 ---------------- */
  function demo() {
    reset();
    data.bank = 10000;
    data.elements = ITEMS.fullElementPool(CFG.START_ELEMENTS);
    data.augments = { armor: 2, vitality: 1, pack: 1, loader: 2 };
    data.stats = {
      runs: 14, extracts: 9, deaths: 5, kills: 187, looted: 142,
      dismantled: 6120, bestHaul: 1460, bestKills: 21, time: 6320
    };
    data.history = [
      { win: true, kills: 14, loot: 11, data: 780, value: 940, time: 412 },
      { win: false, kills: 6, loot: 4, data: 210, value: 240, time: 236 },
      { win: true, kills: 19, loot: 13, data: 1240, value: 1460, time: 508 }
    ];
    let seed = 20261124;
    const rnd = function () {
      seed ^= seed << 13; seed >>>= 0;
      seed ^= seed >> 17;
      seed ^= seed << 5; seed >>>= 0;
      return (seed >>> 0) / 4294967296;
    };
    data.stash = [];
    for (let i = 0; i < 22; i++) {
      const it = ITEMS.roll(null, rnd, 0.5);
      if (Grid.autoPlace(data.stash, it, CFG.STASH_COLS, CFG.STASH_ROWS)) data.stash.push(it);
    }
    for (let i = 0; i < 4; i++) {
      const chip = ITEMS.rollChip(rnd, 0.7);
      if (Grid.autoPlace(data.stash, chip, CFG.STASH_COLS, CFG.STASH_ROWS)) data.stash.push(chip);
    }
    [1, 2, 4].forEach(function (wi) {
      const w = ITEMS.makeWeaponItem(wi, { found: true });
      if (Grid.autoPlace(data.stash, w, CFG.STASH_COLS, CFG.STASH_ROWS)) data.stash.push(w);
    });
    data.loadout.weapons = [
      sanitizeEquippedWeapon({
        weaponId: 3, value: WEAPONS[3].value,
        chips: [
          { chipId: 'power', tierId: 'fine', value: 90 },
          { chipId: 'cycle', tierId: 'fine', value: 80 }
        ]
      }),
      sanitizeEquippedWeapon({ weaponId: 0, value: WEAPONS[0].value, chips: [] })
    ];
    data.loadout.mags = [1, 0];
    data.loadout.carry = 100;
    data.loadout.gadgets = ['knife', 'grenade'];
    data.loadout.shield = 'standard';
    data.loadout.shieldChips = { standard: [], exoskeleton: [] };
    data.mastery = defaultMastery();
    data.mastery.weapons.acoustic.xp = 4200;
    data.mastery.weapons.optical.xp = 2600;
    data.mastery.weapons.thermal.xp = 1800;
    data.mastery.weapons.kinetic.xp = 7200;
    data.mastery.weapons.voltaic.xp = 3100;
    data.mastery.body.xp = 5600;
    ['w3s1', 'w3s2', 'w5s1', 'w0s1', 'b:soma:1', 'b:circulation:1', 'b:neural:1'].forEach(function (id) {
      data.mastery.tech[id] = true;
    });
    save();
  }

  return {
    load: load, save: save, reset: reset, demo: demo,
    bank: bank, addBank: addBank, spend: spend,
    elements: elements, element: element, addElements: addElements,
    canAffordElements: canAffordElements, spendElements: spendElements,
    mastery: mastery, addMasteryXp: addMasteryXp, unlockTech: unlockTech,
    stash: function () { return data.stash; },
    stashAdd: stashAdd, stashAddMany: stashAddMany, stashRemove: stashRemove,
    stashDismantle: stashDismantle, stashDismantleAll: stashDismantleAll, stashRepack: stashRepack,
    removeStashChips: removeStashChips,
    stashCount: stashCount, stashValue: stashValue, stashCells: stashCells,
    buyAugment: buyAugment,
    loadout: loadout, setLoadout: setLoadout, setGadgets: setGadgets,
    equipWeapon: equipWeapon, unequipWeapon: unequipWeapon,
    equippedWeapon: equippedWeapon, clearLoadoutWeapons: clearLoadoutWeapons,
    weaponChips: weaponChips,
    installChip: installChip, uninstallChip: uninstallChip,
    craftChip: craftChip, craftWeapon: craftWeapon,
    weaponMods: weaponMods, modsSummary: modsSummary,
    aug: aug, augments: function () { return data.augments; },
    char: char, setChar: setChar,
    shield: shield, setShield: setShield, shieldProfile: shieldProfile,
    shieldProfileFor: shieldProfileFor, shieldUnlocked: shieldUnlocked,
    shieldChipSlots: shieldChipSlots, shieldChips: shieldChips,
    shieldChipMods: shieldChipMods, bodyChipBonus: bodyChipBonus,
    bodyChipMul: bodyChipMul, bodyChipTimeMul: bodyChipTimeMul,
    installShieldChip: installShieldChip, uninstallShieldChip: uninstallShieldChip,
    maxHp: maxHp, maxShield: maxShield, invRows: invRows, reloadMul: reloadMul,
    recordRun: recordRun, stats: stats, history: history, best: best,
    contracts: contracts, setContracts: setContracts,
    quests: quests,
    raw: function () { return data; }
  };
})();
