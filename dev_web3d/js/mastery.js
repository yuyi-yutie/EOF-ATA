'use strict';

/* ============================================================
   熟练度 / 科技树 —— 数据与规则
   - 五类武器熟练度：声 / 光 / 热 / 力 / 电，按武器 tag 归类
   - 躯体熟练度：跑动、制造、分解、道具、射击、撤离获得经验
   - 军械库：每类武器 → 每把具体武器分支 → 4 个永久增益节点
   - 躯体打印机：躯体原点 → 4 条躯体分支 → 每条 4 个永久增益节点
   ============================================================ */

const Progression = (function () {
  /* ---------------- 曲线 / 经验 ---------------- */
  const WEAPON_MAX_LEVEL = 20;
  const BODY_MAX_LEVEL = 30;

  const WEAPON_CLASS_DEFS = [
    { id: 'acoustic', name: '声学', tag: '声学', color: '#ffb648', xpMul: 1.15, weapons: [0] },
    { id: 'optical', name: '光学', tag: '光学', color: '#9fe6ff', xpMul: 1.00, weapons: [1] },
    { id: 'thermal', name: '热学', tag: '热学', color: '#ff7043', xpMul: 1.05, weapons: [2] },
    { id: 'kinetic', name: '力学', tag: '力学', color: '#e8e8e8', xpMul: 0.95, weapons: [3, 5] },
    { id: 'voltaic', name: '电学', tag: '电学', color: '#b28cff', xpMul: 1.10, weapons: [4] }
  ];
  const CLASS_BY_ID = {};
  const CLASS_BY_TAG = {};
  WEAPON_CLASS_DEFS.forEach(function (c) {
    CLASS_BY_ID[c.id] = c;
    CLASS_BY_TAG[c.tag] = c;
  });

  const WEAPON_RUN_CAP = 1200;

  /* 单局躯体经验来源；值 = 每次 / 每米 / 每发获得的经验 */
  const BODY_XP = {
    run: 1.0,          // 每米跑动
    shoot: 0.6,        // 每发射击
    craft: 20,         // 每次制造 / 压装弹夹
    dismantle: 15,     // 每件分解
    gadget: 20,        // 每次使用战术道具
    heal: 20,          // 每次数据治疗
    extract: 300       // 撤离成功
  };

  /* ---------------- 科技树：武器 ---------------- */
  const WEAPON_STAGE_REQ = [3, 6, 9, 12];
  const WEAPON_STAGE_COST = [
    { data: 600, el: 60 },
    { data: 1400, el: 120 },
    { data: 2600, el: 220 },
    { data: 4200, el: 360 }
  ];

  /* 每把枪第 4 个节点的专属效果 */
  const WEAPON_UNIQUE = {
    0: { key: 'coneRange', value: 0.12, text: '声域范围 +12%' },
    1: { key: 'bounce', value: 1, text: '激光反射次数 +1' },
    2: { key: 'zoneR', value: 0.15, text: '燃烧区域半径 +15%' },
    3: { key: 'mag', value: 0.20, text: '弹夹容量 +20%' },
    4: { key: 'chain', value: 1, text: '电弧连锁 +1 个目标' },
    5: { key: 'mag', value: 0.25, text: '弹匣容量 +25%' }
  };

  const WEAPON_NODE_DEFS = [
    { name: '校准', suffix: '弹道校准', desc: '伤害 +6%', effect: { dmg: 0.06 } },
    { name: '循环', suffix: '循环加速', desc: '射速 +8%', effect: { rate: 0.08 } },
    { name: '供弹', suffix: '供弹优化', desc: '换弹时间 -10%', effect: { reload: 0.10 } },
    { name: '专精', suffix: '体系专精', desc: '', effect: null }
  ];

  const TECH_NODE_BY_ID = {};
  const WEAPON_TREES = [];
  const BODY_ROOT = {
    id: 'body:root', name: '躯体', desc: '生体打印协议原点', periodic: true, root: true, initial: true,
    x: 0, y: 0, color: '#f0b04c'
  };
  TECH_NODE_BY_ID[BODY_ROOT.id] = BODY_ROOT;

  /* ---------------- 科技树：躯体 ---------------- */
  const BODY_STAGE_REQ = [2, 5, 8, 12];

  function stageReqLevel(kind, stage) {
    const list = kind === 'body' ? BODY_STAGE_REQ : WEAPON_STAGE_REQ;
    const s = Math.max(1, Math.round(Number(stage) || 1));
    return list[Math.min(list.length - 1, s - 1)];
  }
  const BODY_STAGE_COST = [600, 1400, 2600, 4200];
  const BODY_STAGE_EL = [
    { a: 40, b: 20 },
    { a: 70, b: 30 },
    { a: 90, b: 45 },
    { a: 140, b: 70 }
  ];

  const BODY_BRANCH_DEFS = [
    {
      id: 'soma', name: '肌体', tag: 'SOMA', color: '#e2604f', desc: '生命与伤害抗性',
      el: ['kinetic', 'thermal'],
      nodes: [
        { name: '强化心肌', desc: '生命上限 +12', effect: { hp: 12 } },
        { name: '骨骼钙化', desc: '生命上限 +12 · 受到伤害 -2%', effect: { hp: 12, dr: 0.02 } },
        { name: '痛觉抑制', desc: '受到伤害 -3%', effect: { dr: 0.03 } },
        { name: '生体装甲', desc: '生命上限 +24 · 受到伤害 -3%', effect: { hp: 24, dr: 0.03 } }
      ]
    },
    {
      id: 'circulation', name: '循环', tag: 'CIRC', color: '#6fd8ef', desc: '护盾与恢复',
      el: ['optical', 'voltaic'],
      nodes: [
        { name: '次级心脏', desc: '护盾上限 +15', effect: { shield: 15 } },
        { name: '电容血液', desc: '护盾恢复速度 +20%', effect: { shieldRegen: 0.20 } },
        { name: '快速凝血', desc: '护盾恢复延迟 -0.6s', effect: { shieldDelay: -0.6 } },
        { name: '护盾矩阵', desc: '护盾上限 +20 · 恢复速度 +15%', effect: { shield: 20, shieldRegen: 0.15 } }
      ]
    },
    {
      id: 'neural', name: '神经', tag: 'NEUR', color: '#b491f0', desc: '操作与耐力',
      el: ['voltaic', 'acoustic'],
      nodes: [
        { name: '反射弧', desc: '换弹时间 -5%', effect: { reload: 0.05 } },
        { name: '稳定肌群', desc: '后坐力 -8%', effect: { recoil: 0.08 } },
        { name: '无氧耐受', desc: '耐力上限 +15', effect: { stamMax: 15 } },
        { name: '肾上腺素', desc: '耐力恢复 +20% · 移动速度 +2%', effect: { stamRegen: 0.20, move: 0.02 } }
      ]
    },
    {
      id: 'metabolic', name: '代谢', tag: 'META', color: '#5ad46a', desc: '移动与搜刮',
      el: ['thermal', 'acoustic'],
      nodes: [
        { name: '营养循环', desc: '移动速度 +3%', effect: { move: 0.03 } },
        { name: '弹性胃袋', desc: '背包行数 +1', effect: { invRow: 1 } },
        { name: '数据消化', desc: '分解获得数据 +10%', effect: { dismantle: 0.10 } },
        { name: '冷却腺体', desc: '战术道具冷却 -10%', effect: { gadgetCd: 0.10 } }
      ]
    }
  ];

  const BODY_TREE = { root: BODY_ROOT, branches: [] };

  /* ---------------- 构建节点 ---------------- */
  function addNode(node) {
    TECH_NODE_BY_ID[node.id] = node;
    return node;
  }

  function weaponTreeNode(classId) {
    const cls = CLASS_BY_ID[classId];
    if (!cls) return null;
    const root = addNode({
      id: 'wclass:' + cls.id,
      name: cls.name + '系',
      kicker: 'CLASS ORIGIN',
      desc: '五类武器科技分支原点',
      root: true,
      initial: true,
      color: cls.color,
      classId: cls.id,
      reqLevel: 0
    });
    const branches = cls.weapons.map(function (wi) {
      const w = WEAPONS[wi];
      if (!w) return null;
      const wRoot = addNode({
        id: 'wroot:' + wi,
        name: w.name,
        kicker: 'WEAPON BRANCH',
        desc: '已激活 · 可在制造台制造',
        root: true,
        initial: true,
        color: w.color,
        classId: cls.id,
        wi: wi,
        reqLevel: 0
      });
      const nodes = [];
      let parent = wRoot;
      for (let i = 0; i < WEAPON_NODE_DEFS.length; i++) {
        const def = WEAPON_NODE_DEFS[i];
        const stage = WEAPON_STAGE_COST[i];
        const effect = def.effect ? Object.assign({}, def.effect) : {};
        let effectText = def.desc;
        if (i === 3) {
          const u = WEAPON_UNIQUE[wi] || { key: 'dmg', value: 0.05, text: '伤害 +5%' };
          effect[u.key] = (effect[u.key] || 0) + u.value;
          effectText = u.text;
        }
        const node = addNode({
          id: 'w' + wi + 's' + (i + 1),
          name: def.name + ' · ' + def.suffix,
          kicker: 'STAGE ' + ['I', 'II', 'III', 'IV'][i],
          desc: effectText,
          effect: effect,
          classId: cls.id,
          wi: wi,
          parent: parent.id,
          reqLevel: WEAPON_STAGE_REQ[i],
          cost: {
            data: stage.data,
            elements: (function () {
              const o = {};
              o[cls.id] = stage.el;
              return o;
            })()
          },
          color: w.color,
          stage: i + 1,
          maxStage: 4
        });
        nodes.push(node);
        parent = node;
      }
      return { wi: wi, def: w, root: wRoot, nodes: nodes, classId: cls.id };
    }).filter(Boolean);
    return { id: cls.id, def: cls, root: root, branches: branches };
  }

  WEAPON_CLASS_DEFS.forEach(function (cls) {
    WEAPON_TREES.push(weaponTreeNode(cls.id));
  });

  BODY_BRANCH_DEFS.forEach(function (b) {
    const root = addNode({
      id: 'broot:' + b.id,
      name: b.name,
      kicker: 'BODY ' + b.tag,
      desc: b.desc + ' · 已激活',
      root: true,
      initial: true,
      color: b.color,
      bodyBranch: b.id,
      reqLevel: 0
    });
    const nodes = [];
    let parent = root;
    for (let i = 0; i < b.nodes.length; i++) {
      const def = b.nodes[i];
      const el = {};
      el[b.el[0]] = BODY_STAGE_EL[i].a;
      el[b.el[1]] = BODY_STAGE_EL[i].b;
      const node = addNode({
        id: 'b:' + b.id + ':' + (i + 1),
        name: def.name,
        kicker: 'STAGE ' + ['I', 'II', 'III', 'IV'][i],
        desc: def.desc,
        effect: Object.assign({}, def.effect),
        bodyBranch: b.id,
        parent: parent.id,
        reqLevel: BODY_STAGE_REQ[i],
        cost: { data: BODY_STAGE_COST[i], elements: el },
        color: b.color,
        stage: i + 1,
        maxStage: 4
      });
      nodes.push(node);
      parent = node;
    }
    BODY_TREE.branches.push({ id: b.id, def: b, root: root, nodes: nodes });
  });

  /* ---------------- 等级 / 经验 ---------------- */
  function levelStep(kind, lv) {
    const growth = kind === 'body' ? 1.16 : 1.18;
    return Math.round(100 * Math.pow(growth, lv - 1));
  }

  function maxLevel(kind) {
    return kind === 'body' ? BODY_MAX_LEVEL : WEAPON_MAX_LEVEL;
  }

  function levelInfo(kind, xp) {
    xp = Math.max(0, Number(xp) || 0);
    const maxLv = maxLevel(kind);
    let lv = 1;
    let rem = xp;
    while (lv < maxLv) {
      const need = levelStep(kind, lv);
      if (rem < need) break;
      rem -= need;
      lv++;
    }
    const need = lv >= maxLv ? 0 : levelStep(kind, lv);
    return {
      level: lv,
      maxLevel: maxLv,
      xp: xp,
      into: rem,
      need: need,
      pct: need > 0 ? Math.max(0, Math.min(1, rem / need)) : 1,
      maxed: lv >= maxLv
    };
  }

  function storedWeaponXp(classId) {
    const m = Store.mastery();
    const rec = m.weapons && m.weapons[classId];
    return Math.max(0, rec ? (Number(rec.xp) || 0) : 0);
  }

  function storedBodyXp() {
    const m = Store.mastery();
    return Math.max(0, (m.body && Number(m.body.xp)) || 0);
  }

  /* ---------------- 运行期经验缓冲 ---------------- */
  let activeRun = false;
  let trainingRun = false;
  let runBody = 0;          // 本局累计（无上限，用于进度展示）
  let pendingBody = 0;      // 尚未写入存档的经验
  let runWeapon = {};       // 本局每系累计（用于单局上限）
  let pendingWeapon = {};   // 尚未写入存档的经验
  let dirty = false;
  let flushT = 0;

  WEAPON_CLASS_DEFS.forEach(function (c) {
    runWeapon[c.id] = 0;
    pendingWeapon[c.id] = 0;
  });

  function resetRunTotals() {
    runBody = 0;
    pendingBody = 0;
    for (let i = 0; i < WEAPON_CLASS_DEFS.length; i++) {
      const id = WEAPON_CLASS_DEFS[i].id;
      runWeapon[id] = 0;
      pendingWeapon[id] = 0;
    }
  }

  function beginRun(isTraining) {
    endRun(true);
    activeRun = !isTraining;
    trainingRun = !!isTraining;
    resetRunTotals();
    dirty = false;
    flushT = 0;
  }

  function endRun(silent) {
    if (!activeRun) {
      resetRunTotals();
      dirty = false;
      activeRun = false;
      trainingRun = false;
      return;
    }
    flushRun();
    activeRun = false;
    trainingRun = false;
    resetRunTotals();
    dirty = false;
  }

  function flushRun() {
    if (!dirty) return;
    if (pendingBody > 0.0001) {
      Store.addMasteryXp('body', null, pendingBody);
      pendingBody = 0;
    }
    for (let i = 0; i < WEAPON_CLASS_DEFS.length; i++) {
      const c = WEAPON_CLASS_DEFS[i];
      if (pendingWeapon[c.id] > 0.0001) {
        Store.addMasteryXp('weapon', c.id, pendingWeapon[c.id]);
        pendingWeapon[c.id] = 0;
      }
    }
    dirty = false;
  }

  function tick(dt) {
    if (!activeRun || !dirty) return;
    flushT += dt;
    if (flushT >= 4) {
      flushT = 0;
      flushRun();
    }
  }

  function notice(kind, oldXp, newXp, label) {
    const a = levelInfo(kind, oldXp);
    const b = levelInfo(kind, newXp);
    if (b.level <= a.level) return;
    const text = (label || (kind === 'body' ? '躯体熟练度' : '武器熟练度')) + '提升至 Lv.' + b.level;
    if (typeof HUD !== 'undefined' && HUD.toast) HUD.toast(text, 'good');
    else if (typeof UI !== 'undefined' && UI.toast) UI.toast(text, 'good');
  }

  function awardWeaponDamage(wi, damage) {
    if (!activeRun || trainingRun) return 0;
    const w = WEAPONS[wi];
    if (!w || !(damage > 0)) return 0;
    const cls = CLASS_BY_TAG[w.tag];
    if (!cls) return 0;
    const remain = Math.max(0, WEAPON_RUN_CAP - (runWeapon[cls.id] || 0));
    const gain = Math.min(remain, damage * cls.xpMul);
    if (!(gain > 0)) return 0;
    const before = storedWeaponXp(cls.id) + (pendingWeapon[cls.id] || 0);
    runWeapon[cls.id] = (runWeapon[cls.id] || 0) + gain;
    pendingWeapon[cls.id] = (pendingWeapon[cls.id] || 0) + gain;
    dirty = true;
    notice(cls.id, before, storedWeaponXp(cls.id) + pendingWeapon[cls.id], cls.name + '熟练度');
    return gain;
  }

  function bodyAmount(source, count) {
    const base = BODY_XP[source] || 0;
    return base * (count === undefined ? 1 : count);
  }

  function awardRunBody(source, count) {
    if (!activeRun || trainingRun) return 0;
    const gain = bodyAmount(source, count);
    if (!(gain > 0)) return 0;
    const before = storedBodyXp() + pendingBody;
    runBody += gain;
    pendingBody += gain;
    dirty = true;
    notice('body', before, storedBodyXp() + pendingBody);
    return gain;
  }

  /* 局外制造 / 分解：直接写入存档，不走单局缓冲 */
  function awardBodyGlobal(source, count) {
    const gain = bodyAmount(source, count);
    if (!(gain > 0)) return 0;
    const before = storedBodyXp();
    Store.addMasteryXp('body', null, gain);
    notice('body', before, storedBodyXp());
    return gain;
  }

  function currentWeaponXp(classId) {
    return storedWeaponXp(classId) + (pendingWeapon[classId] || 0);
  }

  function currentBodyXp() {
    return storedBodyXp() + pendingBody;
  }

  function currentRunWeaponXp(classId) {
    return runWeapon[classId] || 0;
  }

  function currentRunBodyXp() {
    return runBody;
  }

  function weaponLevelInfo(classId) {
    return levelInfo('weapon', currentWeaponXp(classId));
  }

  function bodyLevelInfo() {
    return levelInfo('body', currentBodyXp());
  }

  /* 作弊：五类武器熟练度 + 躯体各升一级（MAX 时跳过） */
  function levelUpAll() {
    flushRun();
    const out = { weapons: [], body: null };
    WEAPON_CLASS_DEFS.forEach(function (c) {
      const info = levelInfo('weapon', currentWeaponXp(c.id));
      if (info.maxed) return;
      const need = info.need - info.into;
      if (need > 0) Store.addMasteryXp('weapon', c.id, need);
      out.weapons.push({ id: c.id, name: c.name, before: info.level, after: info.level + 1 });
    });
    const b = levelInfo('body', currentBodyXp());
    if (!b.maxed) {
      const need = b.need - b.into;
      if (need > 0) Store.addMasteryXp('body', null, need);
      out.body = { before: b.level, after: b.level + 1 };
    }
    return out;
  }

  function weaponInfo(wi) {
    const w = WEAPONS[wi];
    const cls = w ? CLASS_BY_TAG[w.tag] : null;
    return cls ? weaponLevelInfo(cls.id) : null;
  }

  function weaponLevelOf(wi) {
    const info = weaponInfo(wi);
    return info ? info.level : 1;
  }

  /* ---------------- 科技节点 / 解锁 ---------------- */
  function techNode(id) { return TECH_NODE_BY_ID[id] || null; }

  function allWeaponNodes(classId) {
    const tree = WEAPON_TREES.find(function (t) { return t.id === classId; });
    if (!tree) return [];
    const out = [tree.root];
    tree.branches.forEach(function (b) {
      out.push(b.root);
      for (let i = 0; i < b.nodes.length; i++) out.push(b.nodes[i]);
    });
    return out;
  }

  function allBodyNodes() {
    const out = [BODY_ROOT];
    BODY_TREE.branches.forEach(function (b) {
      out.push(b.root);
      for (let i = 0; i < b.nodes.length; i++) out.push(b.nodes[i]);
    });
    return out;
  }

  function techUnlocked(id) {
    const n = TECH_NODE_BY_ID[id];
    if (!n) return false;
    if (n.initial) return true;
    return !!(Store.mastery().tech && Store.mastery().tech[id]);
  }

  function nodeLevel(node) {
    if (node.classId) return weaponLevelInfo(node.classId).level;
    return bodyLevelInfo().level;
  }

  function canAfford(cost) {
    if (!cost) return true;
    if (Store.bank() < (cost.data || 0)) return false;
    if (cost.elements && ITEMS.elementTotal(cost.elements) > 0) {
      return Store.canAffordElements(cost.elements);
    }
    return true;
  }

  function nodeParents(node) {
    if (node && Array.isArray(node.parents) && node.parents.length) return node.parents;
    return (node && node.parent) ? [node.parent] : [];
  }

  function techState(node) {
    if (!node) return 'locked';
    if (techUnlocked(node.id)) return 'unlocked';
    const parents = nodeParents(node);
    for (let i = 0; i < parents.length; i++) {
      if (!techUnlocked(parents[i])) return 'locked-prereq';
    }
    if (node.reqLevel && nodeLevel(node) < node.reqLevel) return 'locked-level';
    if (!canAfford(node.cost)) return 'locked-cost';
    return 'available';
  }

  function costText(node) {
    if (!node.cost) return '';
    const parts = [];
    if (node.cost.data) parts.push(node.cost.data + ' NB');
    if (node.cost.elements) {
      const list = ITEMS.elementEntries(node.cost.elements);
      for (let i = 0; i < list.length; i++) parts.push(list[i].name + ' ' + list[i].amount);
    }
    return parts.join(' · ');
  }

  function unlockTech(id) {
    const node = TECH_NODE_BY_ID[id];
    if (!node) return { ok: false, msg: '未知科技节点' };
    if (techUnlocked(id)) return { ok: false, msg: '该节点已激活' };
    const parents = nodeParents(node);
    for (let i = 0; i < parents.length; i++) {
      if (!techUnlocked(parents[i])) return { ok: false, msg: '需要先激活全部前置节点' };
    }
    if (node.reqLevel && nodeLevel(node) < node.reqLevel) {
      return { ok: false, msg: '熟练度不足 · 需要 Lv.' + node.reqLevel };
    }
    if (!canAfford(node.cost)) {
      if (node.cost && Store.bank() < (node.cost.data || 0)) return { ok: false, msg: '数据不足 · 需要 ' + node.cost.data + ' NB' };
      return { ok: false, msg: '元素不足 · 需要 ' + ITEMS.elementSummary(node.cost.elements) };
    }
    if (node.cost && node.cost.data) Store.spend(node.cost.data);
    if (node.cost && node.cost.elements) Store.spendElements(node.cost.elements);
    Store.unlockTech(id);
    return { ok: true, msg: node.name + ' 已激活', node: node };
  }

  /* ---------------- 科技效果 ---------------- */
  function sumEffects(list, key) {
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      if (!techUnlocked(list[i].id) || !list[i].effect) continue;
      if (list[i].effect[key] !== undefined) n += list[i].effect[key];
    }
    return n;
  }

  function weaponNodeList(wi) {
    const out = [];
    WEAPON_TREES.forEach(function (tree) {
      if (Array.isArray(tree.flatNodes)) {
        tree.flatNodes.forEach(function (node) {
          if (!node || node.kind !== 'tech') return;
          if (node.wi === wi || (Array.isArray(node.wiList) && node.wiList.indexOf(wi) >= 0)) out.push(node);
        });
        return;
      }
      tree.branches.forEach(function (b) {
        if (b.wi === wi) {
          for (let i = 0; i < b.nodes.length; i++) out.push(b.nodes[i]);
        }
      });
    });
    return out;
  }

  function weaponMods(wi) {
    const list = weaponNodeList(wi);
    return {
      dmg: sumEffects(list, 'dmg'),
      rate: sumEffects(list, 'rate'),
      reload: sumEffects(list, 'reload'),
      recoil: sumEffects(list, 'recoil'),
      coneRange: sumEffects(list, 'coneRange'),
      bounce: sumEffects(list, 'bounce'),
      zoneR: sumEffects(list, 'zoneR'),
      pierce: sumEffects(list, 'pierce'),
      chain: sumEffects(list, 'chain'),
      mag: sumEffects(list, 'mag'),
      spare: sumEffects(list, 'spare')
    };
  }

  function clampMods(m) {
    m.rate = Math.min(0.6, m.rate);
    m.reload = Math.min(0.6, m.reload);
    m.recoil = Math.min(0.75, m.recoil);
    m.coneRange = Math.min(1.2, m.coneRange);
    m.zoneR = Math.min(1.0, m.zoneR);
    m.bounce = Math.min(3, m.bounce);
    m.pierce = Math.min(3, m.pierce);
    m.chain = Math.min(3, m.chain);
    m.mag = Math.min(0.5, m.mag);
    m.spare = Math.min(3, m.spare);
    return m;
  }

  function weaponMag(wi) {
    const w = WEAPONS[wi];
    if (!w) return 0;
    return Math.max(1, Math.round(w.mag * (1 + Math.min(0.5, weaponMods(wi).mag))));
  }

  function weaponMaxSpare(wi) {
    const w = WEAPONS[wi];
    if (!w) return 0;
    return Math.max(0, (w.maxSpare || 0) + Math.round(weaponMods(wi).spare || 0));
  }

  function weaponChipSlots(wi) {
    for (let i = 0; i < WEAPON_TREES.length; i++) {
      const branches = WEAPON_TREES[i].branches || [];
      for (let k = 0; k < branches.length; k++) {
        if (branches[k].wi !== wi) continue;
        const root = branches[k].root;
        const n = root && root.chipSlots !== undefined ? Number(root.chipSlots) : 3;
        return Math.max(0, Math.min(3, isFinite(n) ? n : 3));
      }
    }
    return 3;
  }

  function bodyEffect(key) {
    return sumEffects(allBodyNodes(), key);
  }

  function bodyDamageMul() {
    return Math.max(0.55, 1 - Math.max(0, Math.min(0.45, bodyEffect('dr'))));
  }

  function bodyMoveMul() {
    return 1 + Math.max(0, Math.min(0.35, bodyEffect('move')));
  }

  function bodyReloadMul() {
    return Math.max(0.55, 1 - Math.max(0, Math.min(0.35, bodyEffect('reload'))));
  }

  function bodyRecoilMul() {
    return Math.max(0.55, 1 - Math.max(0, Math.min(0.35, bodyEffect('recoil'))));
  }

  function bodyGadgetCdMul() {
    return Math.max(0.55, 1 - Math.max(0, Math.min(0.35, bodyEffect('gadgetCd'))));
  }

  function bodyDismantleMul() {
    return 1 + Math.max(0, Math.min(0.5, bodyEffect('dismantle')));
  }

  function bodyStamMax() {
    return Math.max(0, bodyEffect('stamMax'));
  }

  function bodyStamRegenMul() {
    return 1 + Math.max(0, Math.min(0.6, bodyEffect('stamRegen')));
  }

  function bodyShieldRegenMul() {
    return 1 + Math.max(0, Math.min(0.6, bodyEffect('shieldRegen')));
  }

  function bodyShieldDelay() {
    /* 节点里用负数表示缩短恢复延迟 */
    return bodyEffect('shieldDelay');
  }

  function bodyInvRows() {
    return Math.max(0, Math.round(bodyEffect('invRow')));
  }

  function bodyShieldDr() {
    return Math.max(0, Math.min(0.60, bodyEffect('shieldDr')));
  }

  function bodyShieldSlots() {
    return Math.max(0, Math.round(bodyEffect('shieldSlot')));
  }

  function bodyExoMax() {
    return Math.max(0, Math.round(bodyEffect('exoMax')));
  }

  function bodyExoDr() {
    return Math.max(0, Math.min(0.45, bodyEffect('exoDr')));
  }

  function bodyExoSlots() {
    return Math.max(0, Math.round(bodyEffect('exoSlot')));
  }

  function bodyLootSpeedMul() {
    return 1 + Math.max(0, Math.min(0.8, bodyEffect('lootSpeed')));
  }

  function bodyDismantleSpeedMul() {
    return 1 + Math.max(0, Math.min(0.8, bodyEffect('dismantleSpeed')));
  }

  function bodyHealTimeMul() {
    return Math.max(0.3, 1 - Math.max(0, Math.min(0.7, bodyEffect('healSpeed'))));
  }

  function bodyHealCostMul() {
    return Math.max(0.2, 1 - Math.max(0, Math.min(0.8, bodyEffect('healCost'))));
  }

  function shieldUnlocked(id) {
    if (id === 'standard' || id === 'vanguard') return true;
    if (id === 'exoskeleton') return bodyEffect('exoUnlock') > 0;
    return true;
  }

  /* ---------------- 展示 ---------------- */
  function badgeHtml(wi, opts) {
    opts = opts || {};
    const w = WEAPONS[wi];
    if (!w) return '';
    const cls = CLASS_BY_TAG[w.tag];
    if (!cls) return '';
    const info = levelInfo('weapon', currentWeaponXp(cls.id));
    const pct = info.maxed ? 100 : info.pct * 100;
    return '<span class="ms-badge' + (opts.mini ? ' mini' : '') + (opts.compact ? ' compact' : '') +
      '" style="--msc:' + cls.color + '" data-ms-badge="' + wi + '">' +
      '<b class="ms-lv">' + (info.maxed ? 'MAX' : 'Lv.' + info.level) + '</b>' +
      '<i class="ms-track"><u style="width:' + pct.toFixed(1) + '%"></u></i>' +
      '</span>';
  }

  function masteryLine(wi) {
    const w = WEAPONS[wi];
    if (!w) return '';
    const cls = CLASS_BY_TAG[w.tag];
    if (!cls) return '';
    const info = levelInfo('weapon', currentWeaponXp(cls.id));
    return '<div class="dt-line"><span>武器熟练度</span><b style="color:' + cls.color + '">' +
      cls.name + ' · Lv.' + info.level + (info.maxed ? ' MAX' : '') + '</b></div>';
  }

  function overviewWeapons() {
    return WEAPON_TREES.map(function (tree) {
      const info = levelInfo('weapon', currentWeaponXp(tree.id));
      return {
        id: tree.id,
        def: tree.def,
        info: info,
        runXp: runWeapon[tree.id] || 0,
        cap: WEAPON_RUN_CAP,
        weapons: tree.branches.map(function (b) { return b.def; })
      };
    });
  }

  function bodyOverview() {
    let branches = BODY_TREE.branches.map(function (b) {
      return {
        id: b.id,
        def: b.def,
        active: b.nodes.filter(function (n) { return techUnlocked(n.id); }).length,
        total: b.nodes.length
      };
    });
    /* 新躯体树是扁平结构，没有 branch 节点；给商店总览一个合成分支 */
    if (!branches.length && Array.isArray(BODY_TREE.flatNodes)) {
      const tech = BODY_TREE.flatNodes.filter(function (n) {
        return n && n.kind === 'tech';
      });
      branches = [{
        id: 'body',
        def: { id: 'body', name: '躯体', color: '#f0b04c', desc: '核心躯体科技' },
        active: tech.filter(function (n) { return techUnlocked(n.id); }).length,
        total: tech.length
      }];
    }
    return {
      info: bodyLevelInfo(),
      runXp: runBody,
      branches: branches
    };
  }

  function treeForClass(classId) {
    return WEAPON_TREES.find(function (t) { return t.id === classId; }) || null;
  }

  function hasWeaponBranch(wi) {
    if (!WEAPONS[wi]) return false;
    return WEAPON_TREES.some(function (tree) {
      return (tree.branches || []).some(function (b) { return b.wi === wi; });
    });
  }

  /* ---------------- 编辑器设计快照 ---------------- */
  function copyElements(src) {
    const out = {};
    if (!src) return out;
    for (const id in src) out[id] = Number(src[id]) || 0;
    return out;
  }

  function copyCost(cost) {
    if (!cost) return { data: 0, elements: {} };
    return { data: Number(cost.data) || 0, elements: copyElements(cost.elements) };
  }

  function effectList(effect) {
    const out = [];
    if (!effect) return out;
    for (const key in effect) out.push({ key: key, value: Number(effect[key]) || 0 });
    return out;
  }

  function designWeaponTree(tree) {
    const cls = tree.def;
    const nodes = [];
    const count = tree.branches.length;
    const startX = -((count - 1) * 280) * 0.5;
    nodes.push({
      id: tree.root.id,
      kind: 'origin',
      name: tree.root.name,
      kicker: tree.root.kicker || 'CLASS ORIGIN',
      desc: tree.root.desc || '',
      parents: [],
      x: 0, y: 20,
      initial: true,
      color: cls.color,
      reqLevel: 0,
      cost: { data: 0, elements: {} },
      effects: [],
      implOverride: '',
      implNote: '',
      aiHint: ''
    });
    tree.branches.forEach(function (b, bi) {
      const bx = startX + bi * 280;
      nodes.push({
        id: b.root.id,
        kind: 'weapon',
        name: b.root.name,
        kicker: b.root.kicker || 'WEAPON BRANCH',
        desc: b.root.desc || '',
        parents: [tree.root.id],
        x: bx, y: 154,
        initial: true,
        weaponId: b.wi,
        chipSlots: b.root && b.root.chipSlots !== undefined ? b.root.chipSlots : 3,
        color: b.def.color,
        reqLevel: 0,
        cost: { data: 0, elements: {} },
        effects: [],
        implOverride: '',
        implNote: '',
        aiHint: ''
      });
      b.nodes.forEach(function (n, i) {
        nodes.push({
          id: n.id,
          kind: 'tech',
          name: n.name,
          kicker: n.kicker || ('STAGE ' + (i + 1)),
          desc: n.desc || '',
          parents: Array.isArray(n.parents) && n.parents.length ? n.parents.slice() : (n.parent ? [n.parent] : []),
          x: bx + (i % 2 ? 42 : -42),
          y: 286 + i * 122,
          initial: false,
          weaponId: b.wi,
          classId: tree.id,
          color: n.color || b.def.color,
          stage: n.stage || (i + 1),
          maxStage: n.maxStage || 4,
          reqLevel: n.reqLevel || 0,
          cost: copyCost(n.cost),
          effects: effectList(n.effect),
          implOverride: '',
          implNote: '',
          aiHint: ''
        });
      });
    });
    return {
      id: tree.id,
      name: cls.name,
      kind: 'weapon',
      color: cls.color,
      masteryId: cls.id,
      xpMul: cls.xpMul,
      maxLevel: WEAPON_MAX_LEVEL,
      description: cls.name + '武器科技树',
      nodes: nodes
    };
  }

  function designBodyTree() {
    const nodes = [{
      id: BODY_ROOT.id,
      kind: 'origin',
      name: BODY_ROOT.name,
      kicker: 'BODY ORIGIN',
      desc: BODY_ROOT.desc || '',
      parents: [],
      x: 0, y: 20,
      initial: true,
      color: '#f0b04c',
      reqLevel: 0,
      cost: { data: 0, elements: {} },
      effects: [],
      implOverride: '',
      implNote: '',
      aiHint: ''
    }];
    const count = BODY_TREE.branches.length;
    const startX = -((count - 1) * 282) * 0.5;
    BODY_TREE.branches.forEach(function (b, bi) {
      const bx = startX + bi * 282;
      nodes.push({
        id: b.root.id,
        kind: 'branch',
        name: b.root.name,
        kicker: b.root.kicker || 'BODY BRANCH',
        desc: b.root.desc || '',
        parents: [BODY_ROOT.id],
        x: bx, y: 154,
        initial: true,
        branchId: b.id,
        color: b.def.color,
        reqLevel: 0,
        cost: { data: 0, elements: {} },
        effects: [],
        implOverride: '',
        implNote: '',
        aiHint: ''
      });
      b.nodes.forEach(function (n, i) {
        nodes.push({
          id: n.id,
          kind: 'tech',
          name: n.name,
          kicker: n.kicker || ('STAGE ' + (i + 1)),
          desc: n.desc || '',
          parents: Array.isArray(n.parents) && n.parents.length ? n.parents.slice() : (n.parent ? [n.parent] : []),
          x: bx + (i % 2 ? 34 : -34),
          y: 286 + i * 122,
          initial: false,
          branchId: b.id,
          color: n.color || b.def.color,
          stage: n.stage || (i + 1),
          maxStage: n.maxStage || 4,
          reqLevel: n.reqLevel || 0,
          cost: copyCost(n.cost),
          effects: effectList(n.effect),
          implOverride: '',
          implNote: '',
          aiHint: ''
        });
      });
    });
    return {
      id: 'body',
      name: '躯体',
      kind: 'body',
      color: '#f0b04c',
      masteryId: 'body',
      maxLevel: BODY_MAX_LEVEL,
      description: '躯体打印机科技树',
      nodes: nodes
    };
  }

  function designSnapshot() {
    return {
      schema: 'eofata3d.techdesign',
      version: 1,
      revision: DESIGN_REVISION,
      name: 'EOFATA 科技树设计稿',
      generatedFrom: 'mastery.js',
      generatedAt: new Date().toISOString(),
      runtime: { unimplemented: 'hide' },
      codeAnchorsVersion: 1,
      trees: WEAPON_TREES.map(designWeaponTree).concat([designBodyTree()])
    };
  }

  /* ---------------- 设计稿接入游戏 ----------------
     只接入效果目录中已实现的效果：
     - 含未知 / 未实现效果的科技节点整棵子树隐藏
     - 手动标记未实现、无效果绑定、无效武器分支、无效躯体分支同样隐藏
     - 布局直接使用编辑器保存的 x / y
     - 找不到有效原点、节点 ID 重复等异常时回退到内置默认树
     ------------------------------------------------- */
  const DESIGN_KEY = 'eofata3d.techdesign.v1';
  const DESIGN_REVISION = '20261201-1052';
  let designApplied = false;

  function catalogEffect(key) {
    if (typeof TECH_EFFECT_BY_KEY === 'undefined') return null;
    return TECH_EFFECT_BY_KEY[key] || null;
  }

  function designNodeEffects(node) {
    let list = node && node.effects;
    if (list && !Array.isArray(list) && typeof list === 'object') {
      list = Object.keys(list).map(function (key) { return { key: key, value: list[key] }; });
    }
    if (!Array.isArray(list) || !list.length) return null;
    const out = {};
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e) return null;
      const def = catalogEffect(e.key);
      if (!def || !def.implemented) return null;
      const v = Number(e.value);
      if (!isFinite(v)) return null;
      out[e.key] = v;
    }
    return Object.keys(out).length ? out : null;
  }

  function designNodeBaseValid(node, treeKind) {
    const kind = node.kind;
    if (kind === 'origin') return true;
    if (node.implOverride === 'todo') return false;
    if (kind === 'weapon') {
      if (treeKind !== 'weapon') return false;
      const wi = Number(node.weaponId);
      return isFinite(wi) && !!WEAPONS[wi];
    }
    if (kind === 'branch') {
      return treeKind === 'body' && !!node.branchId;
    }
    if (kind === 'tech') {
      return !!designNodeEffects(node);
    }
    return false;
  }

  function prepareDesignTree(designTree, treeKind) {
    if (!designTree || !Array.isArray(designTree.nodes) || !designTree.nodes.length) return null;
    const list = [];
    const byId = {};
    let origin = null;
    for (let i = 0; i < designTree.nodes.length; i++) {
      const raw = designTree.nodes[i];
      if (!raw || typeof raw !== 'object') continue;
      const id = String(raw.id || '').trim();
      if (!id || byId[id]) return null;
      const srcParents = Array.isArray(raw.parents) ? raw.parents : (raw.parent ? [raw.parent] : []);
      const parents = [];
      srcParents.forEach(function (pid) {
        const value = String(pid == null ? '' : pid);
        if (value && value !== id && parents.indexOf(value) < 0) parents.push(value);
      });
      const node = {
        id: id,
        kind: String(raw.kind || 'tech'),
        name: String(raw.name || '未命名'),
        kicker: String(raw.kicker || ''),
        desc: String(raw.desc || ''),
        parents: parents,
        initial: !!raw.initial,
        color: String(raw.color || ''),
        reqLevel: Math.max(0, Number(raw.reqLevel) || 0),
        stage: Math.max(0, Number(raw.stage) || 0),
        maxStage: Math.max(1, Number(raw.maxStage) || 4),
        cost: copyCost(raw.cost),
        effects: raw.effects,
        implOverride: raw.implOverride === 'todo' ? 'todo' : (raw.implOverride === 'done' ? 'done' : ''),
        weaponId: raw.weaponId == null ? null : Number(raw.weaponId),
        branchId: raw.branchId == null ? '' : String(raw.branchId),
        chipSlots: raw.chipSlots == null ? null : Number(raw.chipSlots),
        classId: raw.classId,
        x: isFinite(Number(raw.x)) ? Number(raw.x) : 0,
        y: isFinite(Number(raw.y)) ? Number(raw.y) : 0,
        _baseValid: false,
        _badParent: false
      };
      if (node.kind === 'tech' && !node.reqLevel) {
        node.reqLevel = stageReqLevel(treeKind, node.stage);
      }
      /* 有熟练度门槛的科技节点不能被“初始激活”绕过 */
      if (node.kind === 'tech' && (node.stage > 1 || Number(raw.reqLevel) > 0)) {
        node.initial = false;
      }
      byId[id] = node;
      list.push(node);
      if (node.kind === 'origin') {
        if (origin) return null;
        origin = node;
      }
    }
    if (!origin) return null;

    list.forEach(function (node) {
      if (node.kind === 'origin') { node.parents = []; return; }
      if (!node.parents.length) node._badParent = true;
      node.parents.forEach(function (pid) {
        if (pid === node.id || !byId[pid]) node._badParent = true;
      });
      node._baseValid = !node._badParent && designNodeBaseValid(node, treeKind);
    });

    /* 多父节点：只有全部父节点都已被保留时，子节点才保留 */
    const kept = {};
    const meta = {};
    kept[origin.id] = true;
    meta[origin.id] = { wi: null, branchId: treeKind === 'body' ? 'body' : '' };
    let changed = true;
    while (changed) {
      changed = false;
      list.forEach(function (node) {
        if (kept[node.id] || !node._baseValid || node.kind === 'origin') return;
        if (!node.parents.length) return;
        for (let i = 0; i < node.parents.length; i++) {
          if (!kept[node.parents[i]]) return;
        }
        let wi = null;
        let branchId = '';
        let wiList = [];
        let branchIdList = [];
        if (treeKind === 'weapon') {
          if (node.kind === 'branch') return;
          if (node.kind === 'weapon') {
            wi = Number(node.weaponId);
            wiList = [wi];
          } else {
            for (let i = 0; i < node.parents.length; i++) {
              const pm = meta[node.parents[i]];
              if (pm && pm.wi !== null && pm.wi !== undefined && wiList.indexOf(pm.wi) < 0) wiList.push(pm.wi);
            }
            if (!wiList.length) return;
            wi = wiList[0];
          }
        } else {
          if (node.kind === 'weapon') return;
          if (node.kind === 'branch') {
            branchId = String(node.branchId);
            branchIdList = [branchId];
          } else {
            for (let i = 0; i < node.parents.length; i++) {
              const pm = meta[node.parents[i]];
              if (pm && pm.branchId && branchIdList.indexOf(pm.branchId) < 0) branchIdList.push(pm.branchId);
            }
            if (!branchIdList.length) return;
            branchId = branchIdList[0];
          }
        }
        kept[node.id] = true;
        meta[node.id] = { wi: wi, branchId: branchId, wiList: wiList, branchIdList: branchIdList };
        changed = true;
      });
    }

    const runtime = {};
    list.forEach(function (node) {
      if (!kept[node.id]) return;
      const m = meta[node.id] || { wi: null, branchId: '' };
      const isRoot = node.kind === 'origin' || node.kind === 'weapon' || node.kind === 'branch';
      const effect = node.kind === 'tech' ? designNodeEffects(node) : {};
      runtime[node.id] = {
        id: node.id,
        kind: node.kind,
        name: node.name,
        kicker: node.kicker,
        desc: node.desc,
        parents: node.parents.slice(),
        parent: node.parents[0] || null,
        root: isRoot,
        initial: isRoot ? true : !!node.initial,
        color: node.color,
        reqLevel: node.reqLevel,
        stage: node.stage,
        maxStage: node.maxStage,
        cost: node.cost,
        effect: effect || {},
        effects: effectList(effect || {}),
        wi: node.kind === 'weapon' ? Number(node.weaponId) : m.wi,
        wiList: node.kind === 'weapon' ? [Number(node.weaponId)] : (m.wiList || []),
        bodyBranch: node.kind === 'branch' ? String(node.branchId) : m.branchId,
        chipSlots: node.kind === 'weapon'
          ? Math.max(0, Math.min(3, isFinite(node.chipSlots) ? Number(node.chipSlots) : 3))
          : undefined,
        x: node.x,
        y: node.y,
        classId: node.classId
      };
    });

    const root = runtime[origin.id];
    if (!root) return null;
    const branchRoots = list.filter(function (node) {
      return kept[node.id] && (treeKind === 'weapon' ? node.kind === 'weapon' : node.kind === 'branch');
    }).map(function (node) { return runtime[node.id]; });

    const seen = {};
    const branches = [];
    let duplicateBranch = false;
    branchRoots.forEach(function (branchRoot) {
      let key;
      if (treeKind === 'weapon') key = 'w:' + branchRoot.wi;
      else key = 'b:' + branchRoot.bodyBranch;
      if (seen[key]) { duplicateBranch = true; return; }
      seen[key] = true;
      const branch = {
        id: treeKind === 'body' ? branchRoot.bodyBranch : branchRoot.wi,
        wi: treeKind === 'weapon' ? branchRoot.wi : undefined,
        def: treeKind === 'weapon'
          ? WEAPONS[branchRoot.wi]
          : { id: branchRoot.bodyBranch, name: branchRoot.name, color: branchRoot.color, desc: branchRoot.desc, tag: 'BODY' },
        root: branchRoot,
        nodes: []
      };
      if (treeKind === 'weapon') branch.classId = designTree.id;
      branches.push(branch);
    });
    if (duplicateBranch) return null;
    /* 新躯体树没有 branch 节点：为商店总览补一个合成核心分支 */
    if (treeKind === 'body' && !branches.length) {
      branches.push({
        id: 'body',
        def: { id: 'body', name: '躯体', color: root.color || '#f0b04c', desc: '核心躯体科技', tag: 'BODY' },
        root: root,
        nodes: []
      });
    }

    list.forEach(function (node) {
      if (!kept[node.id] || node.kind !== 'tech') return;
      const rt = runtime[node.id];
      if (treeKind === 'weapon') {
        const branch = branches.filter(function (b) { return b.wi === rt.wi; })[0];
        if (branch) branch.nodes.push(rt);
      } else {
        const branch = branches.filter(function (b) { return b.id === rt.bodyBranch; })[0];
        if (branch) branch.nodes.push(rt);
      }
    });

    const flatNodes = list.map(function (node) { return runtime[node.id]; }).filter(Boolean);
    return {
      id: designTree.id,
      name: String(designTree.name || ''),
      kind: treeKind,
      color: String(designTree.color || ''),
      xpMul: Number(designTree.xpMul) || 1,
      maxLevel: Number(designTree.maxLevel) || (treeKind === 'body' ? BODY_MAX_LEVEL : WEAPON_MAX_LEVEL),
      description: String(designTree.description || ''),
      root: root,
      branches: branches,
      flatNodes: flatNodes,
      design: true
    };
  }

  function buildDesignWeaponTree(designTree, cls) {
    const built = prepareDesignTree(designTree, 'weapon');
    if (!built) return null;
    built.id = cls.id;
    built.name = built.name || cls.name;
    built.color = built.color || cls.color;
    built.def = {
      id: cls.id,
      name: built.name,
      color: built.color,
      xpMul: built.xpMul || cls.xpMul,
      weapons: cls.weapons,
      masteryId: cls.id
    };
    return built;
  }

  function buildDesignBodyTree(designTree) {
    const built = prepareDesignTree(designTree, 'body');
    if (!built) return null;
    built.id = 'body';
    built.name = built.name || '躯体';
    built.color = built.color || '#f0b04c';
    built.def = { id: 'body', name: built.name, color: built.color };
    return built;
  }

  function removeTreeNodes(tree) {
    if (!tree) return;
    const list = Array.isArray(tree.flatNodes) ? tree.flatNodes.slice() : [];
    [tree.root].concat((tree.branches || []).map(function (b) { return b.root; }))
      .concat((tree.branches || []).reduce(function (out, b) { return out.concat(b.nodes || []); }, []))
      .concat(list)
      .forEach(function (node) { if (node && node.id) delete TECH_NODE_BY_ID[node.id]; });
  }

  function addTreeNodes(tree) {
    if (!tree) return;
    if (Array.isArray(tree.flatNodes)) {
      tree.flatNodes.forEach(function (node) { if (node && node.id) TECH_NODE_BY_ID[node.id] = node; });
      return;
    }
    [tree.root].concat((tree.branches || []).map(function (b) { return b.root; }))
      .concat((tree.branches || []).reduce(function (out, b) { return out.concat(b.nodes || []); }, []))
      .forEach(function (node) { if (node && node.id) TECH_NODE_BY_ID[node.id] = node; });
  }

  function applyDesignObject(design) {
    if (!design || !Array.isArray(design.trees)) return false;
    let applied = false;

    WEAPON_CLASS_DEFS.forEach(function (cls) {
      const dt = design.trees.filter(function (t) {
        return t && (t.id === cls.id || t.masteryId === cls.id);
      })[0];
      if (!dt) return;
      const built = buildDesignWeaponTree(dt, cls);
      if (!built) return;
      let idx = -1;
      for (let i = 0; i < WEAPON_TREES.length; i++) {
        if (WEAPON_TREES[i].id === cls.id) { idx = i; break; }
      }
      if (idx < 0) return;
      removeTreeNodes(WEAPON_TREES[idx]);
      WEAPON_TREES[idx] = built;
      addTreeNodes(built);
      applied = true;
    });

    const bodyDt = design.trees.filter(function (t) {
      return t && (t.kind === 'body' || t.id === 'body' || t.masteryId === 'body');
    })[0];
    if (bodyDt) {
      const built = buildDesignBodyTree(bodyDt);
      if (built) {
        removeTreeNodes(BODY_TREE);
        BODY_TREE.root = built.root;
        BODY_TREE.branches = built.branches;
        BODY_TREE.def = built.def;
        BODY_TREE.flatNodes = built.flatNodes;
        addTreeNodes(built);
        applied = true;
      }
    }

    designApplied = applied;
    return applied;
  }

  function applyBuiltinDesign() {
    if (typeof BUILTIN_TECH_DESIGN === 'undefined' || !BUILTIN_TECH_DESIGN) return false;
    return applyDesignObject(BUILTIN_TECH_DESIGN);
  }

  function applyDesignOverride() {
    let raw = null;
    try { raw = localStorage.getItem(DESIGN_KEY); } catch (e) { raw = null; }
    if (!raw) return false;
    let design = null;
    try { design = JSON.parse(raw); } catch (e) { return false; }
    /* 只接受当前修订版；旧版设计稿不再覆盖内置科技树 */
    if (!design || !Array.isArray(design.trees) || design.revision !== DESIGN_REVISION) return false;
    return applyDesignObject(design);
  }

  /* 内置当前科技树；编辑器保存的同修订版设计稿可覆盖。
     ?selftest=1 / ?nodesign=1 仍跳过设计稿，方便测试默认树。 */
  if (typeof document !== 'undefined' &&
      !(typeof QS !== 'undefined' && (QS.get('selftest') === '1' || QS.get('nodesign') === '1'))) {
    try {
      applyBuiltinDesign();
      applyDesignOverride();
    } catch (e) {
      if (typeof console !== 'undefined') console.warn('tech design apply failed', e);
    }
  }

  return {
    WEAPON_CLASS_DEFS: WEAPON_CLASS_DEFS,
    CLASS_BY_ID: CLASS_BY_ID,
    CLASS_BY_TAG: CLASS_BY_TAG,
    WEAPON_TREES: WEAPON_TREES,
    BODY_TREE: BODY_TREE,
    WEAPON_RUN_CAP: WEAPON_RUN_CAP,
    BODY_XP: BODY_XP,
    levelInfo: levelInfo,
    maxLevel: maxLevel,
    stageReqLevel: stageReqLevel,
    levelUpAll: levelUpAll,
    currentWeaponXp: currentWeaponXp,
    currentBodyXp: currentBodyXp,
    currentRunWeaponXp: currentRunWeaponXp,
    currentRunBodyXp: currentRunBodyXp,
    weaponLevelInfo: weaponLevelInfo,
    bodyLevelInfo: bodyLevelInfo,
    weaponInfo: weaponInfo,
    weaponLevelOf: weaponLevelOf,
    beginRun: beginRun,
    endRun: endRun,
    flushRun: flushRun,
    tick: tick,
    awardWeaponDamage: awardWeaponDamage,
    awardRunBody: awardRunBody,
    awardBodyGlobal: awardBodyGlobal,
    techNode: techNode,
    techUnlocked: techUnlocked,
    techState: techState,
    nodeLevel: nodeLevel,
    costText: costText,
    unlockTech: unlockTech,
    allWeaponNodes: allWeaponNodes,
    allBodyNodes: allBodyNodes,
    treeForClass: treeForClass,
    hasWeaponBranch: hasWeaponBranch,
    designSnapshot: designSnapshot,
    usingDesign: function () { return designApplied; },
    weaponMods: weaponMods,
    clampMods: clampMods,
    weaponMag: weaponMag,
    weaponMaxSpare: weaponMaxSpare,
    weaponChipSlots: weaponChipSlots,
    bodyEffect: bodyEffect,
    bodyDamageMul: bodyDamageMul,
    bodyMoveMul: bodyMoveMul,
    bodyReloadMul: bodyReloadMul,
    bodyRecoilMul: bodyRecoilMul,
    bodyGadgetCdMul: bodyGadgetCdMul,
    bodyDismantleMul: bodyDismantleMul,
    bodyStamMax: bodyStamMax,
    bodyStamRegenMul: bodyStamRegenMul,
    bodyShieldRegenMul: bodyShieldRegenMul,
    bodyShieldDelay: bodyShieldDelay,
    bodyShieldDr: bodyShieldDr,
    bodyShieldSlots: bodyShieldSlots,
    bodyExoMax: bodyExoMax,
    bodyExoDr: bodyExoDr,
    bodyExoSlots: bodyExoSlots,
    bodyLootSpeedMul: bodyLootSpeedMul,
    bodyDismantleSpeedMul: bodyDismantleSpeedMul,
    bodyHealTimeMul: bodyHealTimeMul,
    bodyHealCostMul: bodyHealCostMul,
    shieldUnlocked: shieldUnlocked,
    bodyInvRows: bodyInvRows,
    badgeHtml: badgeHtml,
    masteryLine: masteryLine,
    overviewWeapons: overviewWeapons,
    bodyOverview: bodyOverview
  };
})();
