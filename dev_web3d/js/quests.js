'use strict';

/* ============================================================
   正式任务系统 / QUESTS
   - 运行时读取 js/questdesign_builtin.js
   - 任务节点按前置关系解锁；接取后记录进度，完成可领取奖励
   - hidden: true 的占位任务不会进入游戏，但仍保留在设计稿里
   - 检测目标：击杀 / 拾取 / 带出 / 数据 / 分解 / 撤离
   ============================================================ */

const Quests = (function () {
  const OBJECTIVES = {
    none: { label: '无检测目标', unit: '' },
    kill: { label: '击杀敌对单位', unit: '个', live: true },
    kills: { label: '单局击杀', unit: '个', runEnd: true },
    loot: { label: '拾取物资', unit: '件', live: true },
    haul: { label: '单次撤离带出价值', unit: 'NB', runEnd: true },
    data: { label: '获取数据', unit: 'NB', runEnd: true },
    spitter: { label: '击杀喷吐体', unit: '只', live: true },
    extract: { label: '成功撤离', unit: '次', runEnd: true },
    dismantle: { label: '分解物资价值', unit: 'NB', runEnd: true },
    chips: { label: '上交芯片', unit: '个' },
    enter_map: { label: '进入指定地图', unit: '次' },
    bring_item: { label: '带出指定物品', unit: '个', runEnd: true },
    mag_kills: { label: '单弹夹击杀', unit: '个', live: true },
    chain_kills: { label: '连锁伤害击杀', unit: '个', live: true }
  };

  const ENEMY_FILTERS = {
    any: '任意敌对单位',
    spitter: '喷吐体',
    gunner: '拾荒者 / 清剿队',
    undead: '亡灵'
  };

  let cache = null;
  let magStreaks = {};
  let chainKills = {};

  function design() {
    return (typeof QUESTDESIGN_BUILTIN !== 'undefined' && QUESTDESIGN_BUILTIN)
      ? QUESTDESIGN_BUILTIN
      : { questlines: [], contracts: { enabled: false, daily: [] } };
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function dayKey(d) {
    const t = d || new Date();
    return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate());
  }
  function hash32(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function seededRandom(seed) {
    let s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function normalizeObjective(raw) {
    const o = (raw && typeof raw === 'object') ? raw : {};
    return {
      type: OBJECTIVES[o.type] ? o.type : 'none',
      count: Math.max(0, Math.floor(Number(o.count) || 0)),
      enemy: ENEMY_FILTERS[o.enemy] ? o.enemy : 'any',
      mode: o.mode === 'best' ? 'best' : 'add',
      mapFilter: String(o.mapFilter || '').slice(0, 32),
      itemName: String(o.itemName || '').slice(0, 64),
      weaponTag: String(o.weaponTag || '').slice(0, 12),
      requireExtract: !!o.requireExtract,
      noKills: !!o.noKills
    };
  }

  function buildTasks() {
    const out = [];
    const lines = design().questlines || [];
    lines.forEach(function (line) {
      if (!line || !line.id) return;
      const lineHidden = !!(line.hidden || line.pending);
      (line.nodes || []).forEach(function (node) {
        if (!node || !node.id) return;
        out.push({
          key: line.id + '/' + node.id,
          lineId: line.id,
          lineName: String(line.name || line.id),
          nodeId: node.id,
          title: String(node.title || '未命名任务'),
          desc: String(node.desc || ''),
          reward: Math.max(0, Math.floor(Number(node.reward) || 0)),
          hidden: lineHidden || !!(node.hidden || node.pending),
          pending: !!node.pending,
          parents: (node.parents || []).map(function (pid) { return line.id + '/' + pid; }),
          objective: normalizeObjective(node.objective)
        });
      });
    });
    return out;
  }

  function tasks() {
    if (!cache) cache = buildTasks();
    return cache;
  }

  function visibleTasks() {
    return tasks().filter(function (t) { return !t.hidden; });
  }

  function tasksForLine(lineId) {
    return visibleTasks().filter(function (t) { return t.lineId === lineId; });
  }

  function ensureDaily() {
    const st = state();
    const key = dayKey();
    if (st.dailyKey === key) return;
    st.dailyKey = key;
    ['accepted', 'progress', 'completed', 'claimed'].forEach(function (name) {
      const map = st[name];
      for (const k in map) {
        if (k.indexOf('daily:') === 0 && k.indexOf('daily:' + key + ':') !== 0) delete map[k];
      }
    });
    Store.save();
  }

  function dailyTasks() {
    if (!contractsEnabled()) return [];
    ensureDaily();
    const key = dayKey();
    const pool = (design().contracts.daily || []).slice();
    if (!pool.length) return [];
    const rnd = seededRandom(hash32('daily:' + key));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, 3).map(function (t) {
      return {
        key: 'daily:' + key + ':' + t.id,
        lineId: 'daily',
        lineName: '每日委托',
        nodeId: String(t.id || ''),
        title: String(t.title || '每日委托'),
        desc: String(t.desc || ''),
        reward: Math.max(0, Math.floor(Number(t.reward) || 0)),
        hidden: false,
        parents: [],
        objective: normalizeObjective(t.objective),
        source: 'daily'
      };
    });
  }

  function runtimeTasks() {
    return visibleTasks().concat(dailyTasks());
  }

  function get(key) {
    if (key && key.indexOf('daily:') === 0) {
      const daily = dailyTasks();
      for (let i = 0; i < daily.length; i++) if (daily[i].key === key) return daily[i];
      return null;
    }
    const list = tasks();
    for (let i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    return null;
  }

  function state() {
    const raw = Store.raw();
    if (!raw.quests || typeof raw.quests !== 'object') raw.quests = {};
    const q = raw.quests;
    if (!q.accepted || typeof q.accepted !== 'object') q.accepted = {};
    if (!q.progress || typeof q.progress !== 'object') q.progress = {};
    if (!q.completed || typeof q.completed !== 'object') q.completed = {};
    if (!q.claimed || typeof q.claimed !== 'object') q.claimed = {};
    if (typeof q.dailyKey !== 'string') q.dailyKey = '';
    return q;
  }

  function targetOf(task) {
    return task && task.objective ? task.objective.count : 0;
  }

  function mapMatches(obj, info) {
    const filter = obj && obj.mapFilter ? String(obj.mapFilter) : '';
    if (!filter || filter === 'any') return true;
    info = info || {};
    if (filter === 'procedural' || filter === 'random') return !!info.procedural;
    if (filter === 'custom') return !!info.custom;
    return String(info.mapName || '').indexOf(filter) >= 0 ||
      String(info.mapId || '') === filter ||
      String(info.mapId || '').indexOf(filter) >= 0;
  }

  function stashChipCount() {
    if (typeof Store === 'undefined' || !Store.stash) return 0;
    const stash = Store.stash() || [];
    let n = 0;
    for (let i = 0; i < stash.length; i++) if (stash[i] && stash[i].kind === 'chip') n++;
    return n;
  }

  function progress(key) {
    const t = get(key);
    if (!t) return 0;
    if (t.objective.type === 'chips') {
      if (state().claimed[key] || state().completed[key]) return targetOf(t);
      return Math.min(targetOf(t), stashChipCount());
    }
    const value = Math.max(0, Math.floor(Number(state().progress[key]) || 0));
    return t ? Math.min(targetOf(t), value) : value;
  }

  function isAccepted(key) {
    return !!state().accepted[key];
  }

  function isClaimed(key) {
    return !!state().claimed[key];
  }

  function isComplete(taskOrKey) {
    const t = typeof taskOrKey === 'string' ? get(taskOrKey) : taskOrKey;
    if (!t) return false;
    const key = t.key;
    if (state().completed[key]) return true;
    const target = targetOf(t);
    if (t.objective.requireExtract) return false;
    return target > 0 && progress(key) >= target;
  }

  function parentsSatisfied(task) {
    if (!task || !task.parents || !task.parents.length) return true;
    for (let i = 0; i < task.parents.length; i++) {
      const parent = get(task.parents[i]);
      if (!parent || parent.hidden) continue;
      if (!isComplete(parent)) return false;
    }
    return true;
  }

  function isUnlocked(taskOrKey) {
    const t = typeof taskOrKey === 'string' ? get(taskOrKey) : taskOrKey;
    if (!t || t.hidden) return false;
    return parentsSatisfied(t);
  }

  function toast(text, type) {
    if (typeof HUD !== 'undefined' && HUD.toast &&
        typeof G !== 'undefined' && G.mode === 'mission') {
      HUD.toast(text, type);
    } else if (typeof UI !== 'undefined' && UI.toast) {
      UI.toast(text, type);
    }
  }

  function trackerText() {
    const list = runtimeTasks().filter(function (t) {
      return isAccepted(t.key) && !isClaimed(t.key);
    });
    if (!list.length) return '';
    return list.slice(0, 2).map(function (t) {
      if (isComplete(t)) return t.title + ' · 可领取';
      return t.title + ' ' + progress(t.key) + ' / ' + targetOf(t);
    }).join(' · ');
  }

  function refreshHud() {
    if (typeof HUD !== 'undefined' && HUD.task) HUD.task(trackerText());
  }

  /* 返回本任务是否真的发生变化；调用方负责统一保存 */
  function bump(task, amount, mode) {
    const st = state();
    if (!task || !st.accepted[task.key] || st.claimed[task.key]) return false;
    if (isComplete(task)) return false;
    const target = targetOf(task);
    if (target <= 0) return false;
    const cur = progress(task.key);
    const nextValue = (mode || task.objective.mode) === 'best'
      ? Math.max(cur, Math.floor(Number(amount) || 0))
      : cur + Math.max(0, Math.floor(Number(amount) || 0));
    const next = Math.min(target, Math.max(cur, nextValue));
    if (next === cur) return false;
    st.progress[task.key] = next;
    if (next >= target && !task.objective.requireExtract) st.completed[task.key] = true;
    return true;
  }

  function afterProgress(changed, completed) {
    if (!changed) return;
    Store.save();
    refreshHud();
    if (completed.length) {
      toast('任务完成：' + completed.join(' / ') + ' · 回联络台领取奖励', 'good');
    } else {
      toast('任务进度 · ' + trackerText(), 'good');
    }
  }

  function enemyMatches(task, enemy) {
    if (!enemy) return true;
    const filter = task.objective.enemy || 'any';
    if (filter === 'any') return true;
    if (filter === 'spitter') return enemy.type === 'spitter';
    if (filter === 'gunner') return !!enemy.gunner;
    if (filter === 'undead') return !enemy.gunner;
    return true;
  }

  function onRunStart() {
    magStreaks = {};
    chainKills = {};
    const st = state();
    let changed = false;
    const list = runtimeTasks();
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!isAccepted(t.key) || isClaimed(t.key) || st.completed[t.key]) continue;
      const type = t.objective.type;
      const reset = type === 'mag_kills' || type === 'chain_kills' ||
        t.objective.requireExtract || (type === 'extract' && t.objective.noKills);
      if (reset && st.progress[t.key]) {
        st.progress[t.key] = 0;
        changed = true;
      }
    }
    if (changed) Store.save();
    refreshHud();
  }

  function onMagazineChanged() {
    magStreaks = {};
  }

  function onMapEnter(info) {
    info = info || {};
    const list = runtimeTasks();
    let changed = false;
    const completed = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.objective.type !== 'enter_map' || !isAccepted(t.key) || isClaimed(t.key)) continue;
      if (isComplete(t) || !mapMatches(t.objective, info)) continue;
      const st = state();
      st.progress[t.key] = targetOf(t);
      st.completed[t.key] = true;
      changed = true;
      completed.push(t.title);
    }
    afterProgress(changed, completed);
  }

  function questItemForRun(info) {
    const list = runtimeTasks();
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.objective.type !== 'bring_item') continue;
      if (!isAccepted(t.key) || isClaimed(t.key) || isComplete(t)) continue;
      if (!t.objective.itemName) continue;
      if (!mapMatches(t.objective, info || {})) continue;
      return t.objective.itemName;
    }
    return '';
  }

  function onKill(enemy, info) {
    info = info || {};
    const tag = String(info.weaponTag || '');
    if (tag) {
      magStreaks[tag] = (magStreaks[tag] || 0) + 1;
      if (info.chain) chainKills[tag] = (chainKills[tag] || 0) + 1;
    }
    const list = runtimeTasks();
    let changed = false;
    const completed = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!isAccepted(t.key) || isClaimed(t.key)) continue;
      const type = t.objective.type;
      if (type === 'kill' || type === 'spitter') {
        if (type === 'spitter' && (!enemy || enemy.type !== 'spitter')) continue;
        if (type === 'kill' && !enemyMatches(t, enemy)) continue;
        if (bump(t, 1, 'add')) {
          changed = true;
          if (isComplete(t)) completed.push(t.title);
        }
      } else if (type === 'mag_kills') {
        if (!tag || tag !== t.objective.weaponTag) continue;
        if (bump(t, magStreaks[tag] || 0, 'best')) {
          changed = true;
          if (isComplete(t)) completed.push(t.title);
        }
      } else if (type === 'chain_kills') {
        if (!info.chain || !tag || tag !== t.objective.weaponTag) continue;
        if (bump(t, chainKills[tag] || 0, 'best')) {
          changed = true;
          if (isComplete(t)) completed.push(t.title);
        }
      }
    }
    afterProgress(changed, completed);
  }

  function onLoot(n) {
    const list = runtimeTasks();
    let changed = false;
    const completed = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.objective.type !== 'loot' || t.objective.mode === 'best' ||
          !isAccepted(t.key) || isClaimed(t.key)) continue;
      if (bump(t, n, 'add')) {
        changed = true;
        if (isComplete(t)) completed.push(t.title);
      }
    }
    afterProgress(changed, completed);
  }

  /* result: { win, kills, loot, data, haul, spitters, dismantled, items, procedural, custom, mapName, mapId } */
  function onRunEnd(result) {
    result = result || {};
    const list = runtimeTasks();
    const st = state();
    let changed = false;
    const completed = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!isAccepted(t.key) || isClaimed(t.key) || isComplete(t)) continue;
      const o = t.objective;
      const type = o.type;
      const target = targetOf(t);

      /* 击杀 + 撤离：击杀进度只在本次行动内累计，撤离成功才完成。 */
      if (o.requireExtract) {
        if (result.win && progress(t.key) >= target) {
          st.completed[t.key] = true;
          changed = true;
          completed.push(t.title);
        } else if (st.progress[t.key]) {
          st.progress[t.key] = 0;
          changed = true;
        }
        continue;
      }

      if (type === 'extract') {
        if (o.noKills) {
          if (result.win && (result.kills || 0) === 0) {
            if (bump(t, 1, 'add')) {
              changed = true;
              if (isComplete(t)) completed.push(t.title);
            }
          } else if (st.progress[t.key]) {
            st.progress[t.key] = 0;
            changed = true;
          }
        } else if (result.win && mapMatches(o, result)) {
          if (bump(t, 1, 'add')) {
            changed = true;
            if (isComplete(t)) completed.push(t.title);
          }
        }
        continue;
      }

      if (type === 'bring_item') {
        if (result.win && mapMatches(o, result) && o.itemName &&
            (result.items || []).indexOf(o.itemName) >= 0) {
          if (bump(t, 1, 'add')) {
            changed = true;
            if (isComplete(t)) completed.push(t.title);
          }
        }
        continue;
      }

      /* 单弹夹 / 连锁击杀是单局挑战：没完成就把本局进度清掉。 */
      if (type === 'mag_kills' || type === 'chain_kills') {
        if (st.progress[t.key]) {
          st.progress[t.key] = 0;
          changed = true;
        }
        continue;
      }

      if (type === 'enter_map' || type === 'chips' || type === 'none') continue;

      let amount = 0;
      let mode = o.mode;
      if (type === 'haul') {
        if (result.win) amount = result.haul || 0;
        mode = 'best';
      } else if (type === 'kills') {
        amount = result.kills || 0;
        mode = 'best';
      } else if (type === 'loot') {
        if (mode !== 'best') continue;
        amount = result.loot || 0;
      } else if (type === 'data') {
        amount = result.data || 0;
      } else if (type === 'dismantle') {
        amount = result.dismantled || 0;
      } else {
        continue;
      }
      if (amount <= 0) continue;
      if (bump(t, amount, mode)) {
        changed = true;
        if (isComplete(t)) completed.push(t.title);
      }
    }
    afterProgress(changed, completed);
  }

  function accept(key) {
    const t = get(key);
    if (!t || t.hidden) return { ok: false, msg: '任务不存在' };
    if (isAccepted(key)) return { ok: false, msg: '任务已接取' };
    if (!isUnlocked(t)) return { ok: false, msg: '前置任务尚未完成' };
    if (targetOf(t) <= 0) return { ok: false, msg: '任务缺少可检测目标' };
    state().accepted[key] = true;
    Store.save();
    refreshHud();
    toast('已接取任务：' + t.title, 'good');
    return { ok: true, msg: '已接取：' + t.title };
  }

  function claim(key) {
    const t = get(key);
    if (!t) return { ok: false, msg: '任务不存在' };
    if (!isAccepted(key)) return { ok: false, msg: '任务尚未接取' };
    if (isClaimed(key)) return { ok: false, msg: '奖励已领取' };
    if (!isComplete(t)) return { ok: false, msg: '任务尚未完成' };
    if (t.objective.type === 'chips') {
      const need = targetOf(t);
      if (!Store.removeStashChips || !Store.removeStashChips(need)) {
        return { ok: false, msg: '仓库里的芯片不足 ' + need + ' 个' };
      }
    }
    state().claimed[key] = true;
    Store.addBank(t.reward);
    Store.save();
    refreshHud();
    toast('任务完成 · +' + (typeof UI !== 'undefined' ? UI.fmt(t.reward) : t.reward) + ' NB', 'good');
    if (typeof Lobby !== 'undefined' && Lobby.refreshBank) Lobby.refreshBank();
    return { ok: true, msg: '已领取 · +' + t.reward + ' NB' };
  }

  function progressText(task) {
    if (!task) return '';
    const target = targetOf(task);
    if (target <= 0) return '无检测目标';
    return progress(task.key) + ' / ' + target;
  }

  function mapLabel(filter) {
    if (!filter || filter === 'any') return '任意地图';
    if (filter === 'procedural' || filter === 'random') return '混乱区';
    if (filter === 'custom') return '自定义地图';
    return filter;
  }

  function objectiveText(task) {
    if (!task) return '';
    const o = task.objective;
    const meta = OBJECTIVES[o.type] || OBJECTIVES.none;
    if (o.type === 'none') return meta.label;
    if (o.type === 'chips') return '上交芯片 ' + progressText(task) + ' 个';
    if (o.type === 'enter_map') return '进入' + mapLabel(o.mapFilter) + ' ' + progressText(task) + ' 次';
    if (o.type === 'bring_item') return '带出「' + (o.itemName || '任务物品') + '」 ' + progressText(task) + ' 个';
    if (o.type === 'mag_kills') return (o.weaponTag || '任意') + '武器单弹夹击杀 ' + progressText(task) + ' 个';
    if (o.type === 'chain_kills') return (o.weaponTag || '任意') + '武器连锁击杀 ' + progressText(task) + ' 个';
    if (o.type === 'extract' && o.noKills) return '零击杀撤离 ' + progressText(task) + ' 次';
    if (o.type === 'extract' && o.mapFilter) return '在' + mapLabel(o.mapFilter) + '撤离 ' + progressText(task) + ' 次';
    if (o.type === 'kill' && o.requireExtract) {
      const filter = ENEMY_FILTERS[o.enemy] || ENEMY_FILTERS.any;
      return filter + ' ' + progressText(task) + ' 个并成功撤离';
    }
    const filter = o.type === 'kill' ? (ENEMY_FILTERS[o.enemy] || ENEMY_FILTERS.any) : meta.label;
    return filter + ' ' + progressText(task) + (meta.unit ? ' ' + meta.unit : '');
  }

  function contractPool() {
    const c = design().contracts;
    return c && Array.isArray(c.daily) ? c.daily : [];
  }

  function contractsEnabled() {
    const c = design().contracts;
    return !!(c && c.enabled);
  }

  return {
    OBJECTIVES: OBJECTIVES,
    ENEMY_FILTERS: ENEMY_FILTERS,
    tasks: tasks,
    visibleTasks: visibleTasks,
    dailyTasks: dailyTasks,
    runtimeTasks: runtimeTasks,
    ensureDaily: ensureDaily,
    tasksForLine: tasksForLine,
    get: get,
    progress: progress,
    targetOf: targetOf,
    progressText: progressText,
    objectiveText: objectiveText,
    isAccepted: isAccepted,
    isComplete: isComplete,
    isClaimed: isClaimed,
    isUnlocked: isUnlocked,
    accept: accept,
    claim: claim,
    trackerText: trackerText,
    refreshHud: refreshHud,
    onRunStart: onRunStart,
    onMagazineChanged: onMagazineChanged,
    onMapEnter: onMapEnter,
    questItemForRun: questItemForRun,
    onKill: onKill,
    onLoot: onLoot,
    onRunEnd: onRunEnd,
    contractPool: contractPool,
    contractsEnabled: contractsEnabled
  };
})();
