'use strict';

/* ============================================================
   联络台 / COMMS
   - 任务列表：已接取 + 可接取；每日 3 条委托按本地日期刷新
   - 地才（发明家） / 轮子（拾荒者）：固定任务线 + 聊天窗口
   - 当前任务只做占位状态：接取后记录在存档里，不接入战斗进度
   ============================================================ */

const Comms = (function () {
  const NPC_IDS = ['dicai', 'lunzi'];

  const NPCS = {
    dicai: {
      id: 'dicai',
      name: '地才',
      role: '发明家',
      mark: '才',
      color: '#f0b04c',
      greeting: [
        '信号接通了。你来得正好，我手上的东西刚炸过一次。',
        '这次只炸了半间屋子，算进步。'
      ],
      tasks: [
        {
          id: 'dicai_arm',
          title: '旧世代的机械臂',
          desc: '去废弃工厂拆一条还能动的机械臂回来，别把关节砸变形。',
          reward: 420
        },
        {
          id: 'dicai_core',
          title: '稳定核心测试',
          desc: '带一个完好的能量核心回来，我要测测它到底会不会炸。',
          reward: 320
        },
        {
          id: 'dicai_chip',
          title: '芯片校准',
          desc: '找三块同型号的校准芯片，烧坏的别拿来糊弄我。',
          reward: 260
        }
      ],
      replies: [
        {
          label: '最近在忙什么？',
          text: '最近在忙什么？',
          reply: '在改一台会自己走路的发电机。现在它只会走路，不会发电。'
        },
        {
          label: '有活给我吗？',
          text: '有活给我吗？',
          reply: '左边任务栏。能接就接，别把我的零件当废铁卖了。'
        },
        {
          label: '你的发明靠谱吗？',
          text: '你的发明靠谱吗？',
          reply: '当然靠谱。上次失败是因为它自己不同意测试方案。'
        },
        {
          label: '先走了。',
          text: '先走了。',
          reply: '行，记得下次带点能用的零件回来。'
        }
      ]
    },
    lunzi: {
      id: 'lunzi',
      name: '轮子',
      role: '拾荒者',
      mark: '轮',
      color: '#6fd8ef',
      greeting: [
        '喂？联络台？这破频段终于有人接了。',
        '我是轮子，捡东西的。先说好，我只跟活人合作。'
      ],
      tasks: [
        {
          id: 'lunzi_route',
          title: '踩一条新路线',
          desc: '替我在东区踩一条能绕开清剿队的小路，别走太宽的大街。',
          reward: 240
        },
        {
          id: 'lunzi_supply',
          title: '补给单',
          desc: '把一箱压缩饼干和两罐净水带到联络台，路上别自己先吃了。',
          reward: 180
        },
        {
          id: 'lunzi_probe',
          title: '失踪的探测器',
          desc: '我的探测器丢在旧地铁口了，帮我捡回来，上面的划痕好认。',
          reward: 360
        }
      ],
      replies: [
        {
          label: '最近在哪发财？',
          text: '最近在哪发财？',
          reply: '发财谈不上，昨天捡到半箱子弹，今天就剩半盒了。'
        },
        {
          label: '有活给我吗？',
          text: '有活给我吗？',
          reply: '有。腿脚勤快的话，任务栏那几条都能接。'
        },
        {
          label: '清剿队最近很凶？',
          text: '清剿队最近很凶？',
          reply: '凶。看见黄色描边别犹豫，他们翻脸比翻箱还快。'
        },
        {
          label: '先走了。',
          text: '先走了。',
          reply: '成，活着回来。死了就别浪费我时间。'
        }
      ]
    }
  };

  /* 每日委托池：每天从中确定性地抽 3 条 */
  const DAILY_POOL = [
    { id: 'kills', title: '清剿协议', desc: '单局击杀 8 个敌人。', reward: 180 },
    { id: 'loot', title: '回收清单', desc: '单局拾取 5 件物资。', reward: 160 },
    { id: 'haul', title: '满载而归', desc: '单次撤离带出价值 500 NB 的物资。', reward: 220 },
    { id: 'data', title: '数据采掘', desc: '累计分解 800 NB 的物资。', reward: 200 },
    { id: 'spitter', title: '抑制喷吐体', desc: '累计击杀 5 只喷吐僵尸。', reward: 240 },
    { id: 'extract', title: '活着回来', desc: '成功撤离 1 次。', reward: 200 }
  ];

  let bound = false;
  let chats = {};
  let usedReplies = {};
  let chatTimers = [];

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function dayKey(d) {
    const t = d || new Date();
    return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate());
  }

  function dayLabel(d) {
    const t = d || new Date();
    return pad2(t.getMonth() + 1) + '.' + pad2(t.getDate());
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

  function state() {
    const raw = Store.raw();
    if (!raw.comms || typeof raw.comms !== 'object') {
      raw.comms = { dailyKey: '', dailyAccepted: {}, npcAccepted: {} };
    }
    if (!raw.comms.dailyAccepted) raw.comms.dailyAccepted = {};
    if (!raw.comms.npcAccepted) raw.comms.npcAccepted = {};
    return raw.comms;
  }

  function ensureDay() {
    const s = state();
    const key = dayKey();
    if (s.dailyKey !== key) {
      s.dailyKey = key;
      s.dailyAccepted = {};
      Store.save();
    }
  }

  function dailyTasks() {
    const key = dayKey();
    const rnd = seededRandom(hash32(key));
    const pool = DAILY_POOL.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, 3).map(function (t) {
      return {
        id: key + ':' + t.id,
        title: t.title,
        desc: t.desc,
        reward: t.reward,
        source: 'daily'
      };
    });
  }

  function npcTasks(id) {
    const npc = NPCS[id];
    if (!npc) return [];
    return npc.tasks.map(function (t) {
      return {
        id: t.id,
        title: t.title,
        desc: t.desc,
        reward: t.reward,
        source: id
      };
    });
  }

  function allNpcTasks() {
    let out = [];
    for (let i = 0; i < NPC_IDS.length; i++) out = out.concat(npcTasks(NPC_IDS[i]));
    return out;
  }

  function isAccepted(task) {
    const s = state();
    if (task.source === 'daily') return !!s.dailyAccepted[task.id];
    return !!s.npcAccepted[task.id];
  }

  function acceptedTasks() {
    return dailyTasks().filter(isAccepted).concat(allNpcTasks().filter(isAccepted));
  }

  function availableTasks() {
    return dailyTasks().filter(function (t) { return !isAccepted(t); })
      .concat(allNpcTasks().filter(function (t) { return !isAccepted(t); }));
  }

  function sourceText(task) {
    if (task.source === 'daily') return '每日委托';
    const npc = NPCS[task.source];
    return npc ? npc.name + ' · ' + npc.role : '联络台';
  }

  function taskCard(task, accepted) {
    return '<div class="comms-task-card ' + (accepted ? 'accepted' : 'available') + '">' +
      '<div class="ct-top">' +
        '<span class="ct-source ' + UI.esc(task.source) + '">' + UI.esc(sourceText(task)) + '</span>' +
        '<span class="ct-title">' + UI.esc(task.title) + '</span>' +
        '<span class="ct-reward">' + UI.fmt(task.reward) + ' NB</span>' +
      '</div>' +
      '<div class="ct-desc">' + UI.esc(task.desc) + '</div>' +
      '<div class="ct-foot">' +
        '<span class="ct-state">' + (accepted ? '已接取 · 进行中' : '可接取') + '</span>' +
        (accepted ? '' : '<button class="btn-mini" type="button" data-accept="' + UI.esc(task.id) + '">接取</button>') +
      '</div>' +
    '</div>';
  }

  function bindAcceptButtons(root) {
    if (!root) return;
    const buttons = root.querySelectorAll('[data-accept]');
    for (let i = 0; i < buttons.length; i++) {
      const b = buttons[i];
      b.addEventListener('click', function () {
        acceptTask(b.getAttribute('data-accept'));
      });
    }
  }

  function findTask(id) {
    const daily = dailyTasks();
    for (let i = 0; i < daily.length; i++) if (daily[i].id === id) return daily[i];
    const npc = allNpcTasks();
    for (let i = 0; i < npc.length; i++) if (npc[i].id === id) return npc[i];
    return null;
  }

  function acceptTask(id) {
    const task = findTask(id);
    if (!task) return;
    const s = state();
    if (task.source === 'daily') s.dailyAccepted[id] = true;
    else s.npcAccepted[id] = true;
    Store.save();
    refresh();
    UI.toast('已接取：' + task.title, 'good');
  }

  function renderTaskPage() {
    const s = state();
    const daily = dailyTasks();
    const accepted = acceptedTasks();
    const available = availableTasks();

    const acceptedBox = UI.$('commsAcceptedList');
    const availableBox = UI.$('commsAvailableList');
    if (acceptedBox) {
      acceptedBox.innerHTML = accepted.length
        ? accepted.map(function (t) { return taskCard(t, true); }).join('')
        : '<div class="comms-empty">还没有已接取的任务。去可接取列表或联系人页面看看。</div>';
      bindAcceptButtons(acceptedBox);
    }
    if (availableBox) {
      availableBox.innerHTML = available.length
        ? available.map(function (t) { return taskCard(t, false); }).join('')
        : '<div class="comms-empty">今天的任务已经全部接取。</div>';
      bindAcceptButtons(availableBox);
    }

    const setTxt = function (id, txt) {
      const n = UI.$(id);
      if (n) n.textContent = txt;
    };
    setTxt('commsAcceptedCount', String(accepted.length));
    setTxt('commsAvailableCount', String(available.length));
    setTxt('commsDailyDate', '今日委托 · ' + dayLabel());
    setTxt('commsDailyStamp', dayKey());
    const dailyAccepted = daily.filter(isAccepted).length;
    setTxt('commsDailyAccepted', dailyAccepted + ' / 3');
  }

  function seedChat(npc) {
    if (!npc) return;
    if (chats[npc.id] && chats[npc.id].length) return;
    chats[npc.id] = npc.greeting.map(function (text) {
      return { from: 'npc', text: text };
    });
  }

  /* 聊天记录不写入存档：关闭 / 重新打开联络台时清空 */
  function resetChats() {
    for (let i = 0; i < chatTimers.length; i++) clearTimeout(chatTimers[i]);
    chatTimers = [];
    chats = {};
    usedReplies = {};
  }

  function chatMessage(npc, msg) {
    const you = msg.from === 'you';
    const cls = 'ata-dialogue chat-dialogue ' + (you ? 'player-dialogue' : 'npc-dialogue') +
      (msg.typing ? ' typing' : '');
    const mark = you ? '你' : npc.mark;
    const speaker = you ? 'YOU' : npc.name;
    return '<div class="' + cls + '">' +
      '<div class="ata-dialogue-box">' +
        '<div class="ata-dialogue-head">' +
          '<span class="ata-dialogue-mark">' + UI.esc(mark) + '</span>' +
          '<span class="ata-dialogue-speaker">' + UI.esc(speaker) + '</span>' +
          '<span class="ata-dialogue-tag">' + (you ? '// 你' : '// 私聊') + '</span>' +
        '</div>' +
        '<div class="ata-dialogue-text">' + UI.esc(msg.text) + '</div>' +
      '</div>' +
    '</div>';
  }

  function renderContact(id) {
    const npc = NPCS[id];
    const pane = UI.$('paneComms' + id.charAt(0).toUpperCase() + id.slice(1));
    if (!npc || !pane) return;
    seedChat(npc);
    const s = state();
    const chat = chats[id] || [];
    const used = usedReplies[id] || {};
    const typing = chat.some(function (m) { return m.typing; });
    const tasks = npcTasks(id);
    const accepted = tasks.filter(function (t) { return !!s.npcAccepted[t.id]; }).length;
    const pendingOptions = npc.replies.map(function (q, i) {
      return { q: q, i: i };
    }).filter(function (item) { return !used[item.i]; });
    const pendingHtml = (!typing && pendingOptions.length)
      ? '<div class="ata-dialogue chat-dialogue player-dialogue pending-options">' +
          '<div class="ata-dialogue-box">' +
            '<div class="ata-dialogue-head">' +
              '<span class="ata-dialogue-mark">你</span>' +
              '<span class="ata-dialogue-speaker">YOU</span>' +
              '<span class="ata-dialogue-tag">// 点击序号发送</span>' +
            '</div>' +
            '<div class="pd-options">' +
              pendingOptions.map(function (item, n) {
                return '<button class="pd-option" type="button" data-reply="' + item.i + '">' +
                  '<span class="pd-num">' + (n + 1) + '</span>' +
                  '<span class="pd-label">' + UI.esc(item.q.label) + '</span>' +
                '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
        '</div>'
      : (!typing && !pendingOptions.length
        ? '<div class="chat-done">本轮能问的都问完了，先这样吧。</div>'
        : '');

    pane.innerHTML =
      '<div class="comms-contact">' +
        '<div class="comms-profile">' +
          '<span class="comms-avatar" style="--cc:' + npc.color + '">' + UI.esc(npc.mark) + '</span>' +
          '<div class="comms-profile-main">' +
            '<b>' + UI.esc(npc.name) + '</b>' +
            '<em>' + UI.esc(npc.role) + ' · 在线</em>' +
          '</div>' +
          '<span class="comms-profile-tag">固定任务线 · ' + accepted + ' / ' + tasks.length + ' 已接取</span>' +
        '</div>' +
        '<div class="comms-contact-body">' +
          '<div class="comms-contact-tasks">' +
            '<div class="sec-head">固定任务 <em>' + accepted + ' / ' + tasks.length + '</em></div>' +
            (tasks.map(function (t) { return taskCard(t, !!s.npcAccepted[t.id]); }).join('')) +
          '</div>' +
          '<div class="comms-chat">' +
            '<div class="chat-head"><span>私聊 / ' + UI.esc(npc.name) + '</span><em>端到端加密</em></div>' +
            '<div class="chat-log" data-chat="' + id + '">' +
              chat.map(function (m) { return chatMessage(npc, m); }).join('') +
              pendingHtml +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    bindAcceptButtons(pane);
    const replyButtons = pane.querySelectorAll('[data-reply]');
    for (let i = 0; i < replyButtons.length; i++) {
      const b = replyButtons[i];
      b.addEventListener('click', function () {
        sendReply(id, parseInt(b.getAttribute('data-reply'), 10));
      });
    }
    scrollChat(id);
  }

  function scrollChat(id) {
    const pane = UI.$('paneComms' + id.charAt(0).toUpperCase() + id.slice(1));
    if (!pane) return;
    const log = pane.querySelector('.chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  function sendReply(id, index) {
    const npc = NPCS[id];
    if (!npc || !npc.replies[index]) return;
    if (!chats[id]) chats[id] = [];
    const list = chats[id];
    if (list.some(function (m) { return m.typing; })) return;
    const used = usedReplies[id] || (usedReplies[id] = {});
    if (used[index]) return;
    used[index] = true;

    const q = npc.replies[index];
    list.push({ from: 'you', text: q.text });
    const pending = { from: 'npc', text: '...', typing: true };
    list.push(pending);
    renderContact(id);

    const wait = 1050 + Math.min(750, q.reply.length * 18);
    const timer = setTimeout(function () {
      chatTimers = chatTimers.filter(function (t) { return t !== timer; });
      if (chats[id] && chats[id].indexOf(pending) >= 0) {
        pending.typing = false;
        pending.text = q.reply;
        renderContact(id);
      }
    }, wait);
    chatTimers.push(timer);
  }

  function showPage(name) {
    if (name === 'commsDicai') scrollChat('dicai');
    else if (name === 'commsLunzi') scrollChat('lunzi');
  }

  function refresh() {
    ensureDay();
    renderTaskPage();
    renderContact('dicai');
    renderContact('lunzi');
  }

  function init() {
    if (bound) return;
    bound = true;
    const archiveBtn = UI.$('commsArchiveBtn');
    if (archiveBtn) {
      archiveBtn.addEventListener('click', function () {
        if (typeof Lobby !== 'undefined') Lobby.setTab('archive');
      });
    }
    const archiveBack = UI.$('commsArchiveBack');
    if (archiveBack) {
      archiveBack.addEventListener('click', function () {
        if (typeof Lobby !== 'undefined') Lobby.setTab('commsTasks');
      });
    }
    /* PC 数字键：在当前联系人的待选气泡里选择对应序号 */
    window.addEventListener('keydown', function (e) {
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
      if (!m) return;
      const pane = document.querySelector('#paneCommsDicai.on, #paneCommsLunzi.on');
      if (!pane) return;
      const buttons = pane.querySelectorAll('.pending-options [data-reply]');
      const idx = parseInt(m[1], 10) - 1;
      if (idx >= 0 && idx < buttons.length) {
        e.preventDefault();
        buttons[idx].click();
      }
    });
    refresh();
  }

  return {
    init: init,
    refresh: refresh,
    showPage: showPage,
    resetChats: resetChats,
    dailyTasks: dailyTasks,
    NPCS: NPCS
  };
})();
