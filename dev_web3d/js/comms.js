'use strict';

/* ============================================================
   联络台 / COMMS
   - 任务来自正式任务系统 js/quests.js
   - hidden 占位任务不会出现在游戏内
   - 每日委托已恢复：每天从候选池抽取 3 条，使用正式任务系统检测与领奖
   ============================================================ */

const Comms = (function () {
  /* 联系人资料 / 固定任务；聊天内容改由 DialogueGraph 读取。
     greeting / replies 是旧版遗留数据，运行时不再使用。 */
  const NPCS = {
    dicai: {
      id: 'dicai',
      name: '地才',
      role: '芯片发明家',
      mark: '才',
      color: '#f0b04c',
      greeting: [
        '信号接通了。你来得正好，我手上的芯片刚烧过一次。',
        '这次只烧了半间屋子，算进步。'
      ],
      tasks: [
        {
          id: 'dicai_arm',
          title: '旧机械臂里的芯片',
          desc: '从废弃机械臂的关节控制器里拆一枚还能读写的芯片，别把针脚掰断。',
          reward: 420
        },
        {
          id: 'dicai_core',
          title: '核心芯片取样',
          desc: '带一枚完好的核心控制芯片回来，我要做稳定性测试。',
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
          reply: '在给一枚旧芯片重新烧录固件。它现在会自己重启，算是会思考了。'
        },
        {
          label: '有活给我吗？',
          text: '有活给我吗？',
          reply: '左边任务栏。芯片、核心、校准，能接就接，别把针脚弄弯。'
        },
        {
          label: '你的发明靠谱吗？',
          text: '你的发明靠谱吗？',
          reply: '当然靠谱。上次失败是因为它自己不同意测试方案。'
        },
        {
          label: '离开聊天',
          text: '先走了。',
          reply: '行，记得下次带点能用的零件回来。',
          leave: true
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
          label: '离开聊天',
          text: '先走了。',
          reply: '成，活着回来。死了就别浪费我时间。',
          leave: true
        }
      ]
    },
    daoyou: {
      id: 'daoyou',
      name: '导游',
      role: '地图测绘员',
      mark: '导',
      color: '#5ad46a',
      greeting: [
        '喂，能听到吗？我是导游，专带人走地图上没有的路。',
        '先说好，我带路，不负责替你挡子弹。'
      ],
      tasks: [
        {
          id: 'daoyou_map_edge',
          title: '边界测绘',
          desc: '去西区断桥附近记录地形，把能走和不能走的边界标在地图上。',
          reward: 220
        },
        {
          id: 'daoyou_beacon',
          title: '信标复核',
          desc: '检查三座旧信标是否还亮着，坏掉的做记号，别自己拆。',
          reward: 260
        },
        {
          id: 'daoyou_shortcut',
          title: '撤离捷径',
          desc: '找一条从旧商场到撤离点的捷径，要求能背着货跑通。',
          reward: 340
        }
      ],
      replies: [
        {
          label: '这附近还有路吗？',
          text: '这附近还有路吗？',
          reply: '有，只是地图上没画。断桥下面能绕，别踩积水。'
        },
        {
          label: '你为什么干这行？',
          text: '你为什么干这行？',
          reply: '以前跑运输，后来路都没了，我就改画路。'
        },
        {
          label: '有活给我吗？',
          text: '有活给我吗？',
          reply: '任务栏。先去把边界走一遍，活着回来我再标下一段。'
        },
        {
          label: '离开聊天',
          text: '先走了。',
          reply: '行，跟着标记走。走丢了就抬头找信号塔。',
          leave: true
        }
      ]
    },
    laobing: {
      id: 'laobing',
      name: '老兵',
      role: '退役教官',
      mark: '兵',
      color: '#e2604f',
      greeting: [
        '联络台？我是老兵。枪还在，人也在，就是膝盖不太同意。',
        '想学怎么活下来，就先学会怎么保养手里的东西。'
      ],
      tasks: [
        {
          id: 'laobing_rifle',
          title: '枪械保养',
          desc: '把一支旧步枪拆到零件状态再装回去，少一个销钉都算不合格。',
          reward: 300
        },
        {
          id: 'laobing_body',
          title: '躯体耐力测试',
          desc: '背着标准负重跑完训练路线，中途别把装备扔了。',
          reward: 360
        },
        {
          id: 'laobing_drill',
          title: '实弹校准',
          desc: '在靶场打出稳定弹着点，顺便记录这把枪的后坐力。',
          reward: 420
        }
      ],
      replies: [
        {
          label: '你以前在哪支部队？',
          text: '你以前在哪支部队？',
          reply: '番号忘了，枪没忘。'
        },
        {
          label: '我的枪最近不准。',
          text: '我的枪最近不准。',
          reply: '先检查枪管和瞄具，再谈手抖。'
        },
        {
          label: '有活给我吗？',
          text: '有活给我吗？',
          reply: '任务栏。枪和身体，至少练一样。'
        },
        {
          label: '离开聊天',
          text: '先走了。',
          reply: '去吧。回来的时候，枪要擦干净。',
          leave: true
        }
      ]
    },
    ata: {
      id: 'ata',
      name: 'ATA',
      role: '主线联络员',
      mark: 'A',
      color: '#b491f0',
      greeting: [
        '信道已建立。这里是 ATA，正在记录本次联络。',
        '主线任务已同步到任务板。准备好之后，我们再谈设施深处的东西。'
      ],
      tasks: [
        {
          id: 'ata_signal',
          title: '接入旧信号',
          desc: '在废弃中继站接入 ATA 的旧信道，确认还能收到来自设施深处的广播。',
          reward: 500
        },
        {
          id: 'ata_core',
          title: '取回设施数据',
          desc: '进入旧设施取回一块数据核心，不要接入未知终端。',
          reward: 650
        },
        {
          id: 'ata_truth',
          title: '继续深入',
          desc: '沿着 ATA 标记的路线深入封锁区，确认信号源是否仍然存在。',
          reward: 800
        }
      ],
      replies: [
        {
          label: '你到底是谁？',
          text: '你到底是谁？',
          reply: 'ATA。记录、导航、回收，以及在你失联时替你保存最后一份日志。'
        },
        {
          label: '主线该往哪走？',
          text: '主线该往哪走？',
          reply: '任务栏第一项。别跳步，设施不会因为你着急就开门。'
        },
        {
          label: '为什么选中我？',
          text: '为什么选中我？',
          reply: '因为你还能走到这里。这个理由暂时够用。'
        },
        {
          label: '离开聊天',
          text: '先走了。',
          reply: '联络暂时中断。我会继续记录。',
          leave: true
        }
      ]
    }
  };

  const NPC_IDS = Object.keys(NPCS);

  /* 每日委托入口由内置设计稿的 contracts.enabled 控制。 */
  const DAILY_ENABLED = !!(typeof Quests !== 'undefined' && Quests.contractsEnabled && Quests.contractsEnabled());

  let bound = false;
  let chats = {};
  let dialogueState = {};
  let chatTimers = [];
  let chatOpen = {};
  let leaving = {};
  let chatEntering = {};
  let selectedTask = {};
  NPC_IDS.forEach(function (id) { selectedTask[id] = ''; });

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function dayKey(d) {
    const t = d || new Date();
    return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate());
  }

  function dayLabel(d) {
    const t = d || new Date();
    return pad2(t.getMonth() + 1) + '.' + pad2(t.getDate());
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
    if (typeof Quests !== 'undefined' && Quests.ensureDaily) Quests.ensureDaily();
  }

  function dailyTasks() {
    if (typeof Quests === 'undefined' || !Quests.dailyTasks) return [];
    return Quests.dailyTasks().map(function (t) {
      return {
        id: t.key,
        key: t.key,
        title: t.title,
        desc: t.desc,
        reward: t.reward,
        objective: t.objective,
        source: 'daily'
      };
    });
  }

  function npcTasks(id) {
    const npc = NPCS[id];
    if (!npc) return [];
    if (typeof Quests === 'undefined') return [];
    return Quests.tasksForLine(id).map(function (t) {
      return {
        id: t.key,
        key: t.key,
        title: t.title,
        desc: t.desc,
        reward: t.reward,
        objective: t.objective,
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
    if (!task) return false;
    if (typeof Quests !== 'undefined') return Quests.isAccepted(task.key || task.id);
    return !!state().npcAccepted[task.id];
  }

  function acceptedTasks() {
    return dailyTasks().filter(isAccepted).concat(allNpcTasks().filter(isAccepted));
  }

  function availableTasks() {
    return dailyTasks().filter(function (t) { return !isAccepted(t); })
      .concat(allNpcTasks().filter(function (t) {
        if (isAccepted(t)) return false;
        return typeof Quests === 'undefined' || Quests.isUnlocked(t.key);
      }));
  }

  function taskQuestState(task) {
    if (!task || typeof Quests === 'undefined') {
      const accepted = isAccepted(task);
      return {
        accepted: accepted, complete: false, claimed: false,
        progress: 0, target: 0, pct: 0, objective: ''
      };
    }
    const def = Quests.get(task.key);
    const target = Quests.targetOf(def);
    const progress = Quests.progress(task.key);
    return {
      accepted: Quests.isAccepted(task.key),
      complete: Quests.isComplete(task.key),
      claimed: Quests.isClaimed(task.key),
      progress: progress,
      target: target,
      pct: target > 0 ? Math.min(100, progress / target * 100) : 0,
      objective: Quests.objectiveText(def)
    };
  }

  function taskActionButton(task, q) {
    const id = UI.esc(task.id);
    if (q.claimed) return '<button class="btn-mini" type="button" disabled>已领取</button>';
    if (!q.accepted) return '<button class="btn-mini" type="button" data-accept="' + id + '">接取</button>';
    if (q.complete) return '<button class="btn-mini ready" type="button" data-claim="' + id + '">领取奖励</button>';
    return '<button class="btn-mini" type="button" disabled>进行中</button>';
  }

  function sourceText(task) {
    if (task.source === 'daily') return '每日委托';
    const npc = NPCS[task.source];
    return npc ? npc.name + ' · ' + npc.role : '联络台';
  }

  function taskCard(task, accepted) {
    const q = taskQuestState(task);
    const stateText = q.claimed ? '已领取'
      : (q.complete ? '已完成 · 可领取' : (q.accepted ? '已接取 · 进行中' : '可接取'));
    return '<div class="comms-task-card ' + (q.accepted ? 'accepted' : 'available') +
        (q.complete && !q.claimed ? ' complete' : '') + (q.claimed ? ' claimed' : '') + '">' +
      '<div class="ct-top">' +
        '<span class="ct-source ' + UI.esc(task.source) + '">' + UI.esc(sourceText(task)) + '</span>' +
        '<span class="ct-title">' + UI.esc(task.title) + '</span>' +
        '<span class="ct-reward">' + UI.fmt(task.reward) + ' NB</span>' +
      '</div>' +
      '<div class="ct-desc">' + UI.esc(task.desc) + '</div>' +
      (q.target > 0
        ? '<div class="ct-progress"><i style="width:' + q.pct.toFixed(1) + '%"></i></div>' +
          '<div class="ct-objective">' + UI.esc(q.objective) + '</div>'
        : '') +
      '<div class="ct-foot">' +
        '<span class="ct-state">' + stateText + '</span>' +
        taskActionButton(task, q) +
      '</div>' +
    '</div>';
  }

  function contactTaskCard(task, accepted, selected) {
    const q = taskQuestState(task);
    const stateText = q.claimed ? '已领取'
      : (q.complete ? '已完成 · 可领取' : (q.accepted ? '已接取 · 进行中' : '可接取'));
    return '<div class="comms-task-card contact-task' +
        (q.accepted ? ' accepted' : ' available') +
        (q.complete && !q.claimed ? ' complete' : '') +
        (q.claimed ? ' claimed' : '') +
        (selected ? ' selected' : '') + '"' +
        ' role="button" tabindex="0" data-task-id="' + UI.esc(task.id) + '">' +
      '<div class="ct-top">' +
        '<span class="ct-source ' + UI.esc(task.source) + '">' + UI.esc(sourceText(task)) + '</span>' +
        '<span class="ct-title">' + UI.esc(task.title) + '</span>' +
        '<span class="ct-reward">' + UI.fmt(task.reward) + ' NB</span>' +
      '</div>' +
      '<div class="ct-desc">' + UI.esc(task.desc) + '</div>' +
      (q.target > 0
        ? '<div class="ct-progress"><i style="width:' + q.pct.toFixed(1) + '%"></i></div>' +
          '<div class="ct-objective">' + UI.esc(q.objective) + '</div>'
        : '') +
      '<div class="ct-foot">' +
        '<span class="ct-state">' + stateText + '</span>' +
        '<span class="ct-open">查看详情 →</span>' +
      '</div>' +
    '</div>';
  }

  function taskDetailHtml(id) {
    const list = npcTasks(id);
    let task = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === selectedTask[id]) { task = list[i]; break; }
    }
    if (!task) {
      return '<div class="comms-task-detail empty">' +
        '<div class="detail-kicker">任务详情</div>' +
        '<p>' + (list.length ? '点击左侧任意任务，在这里查看完整说明、奖励和进度。' : '该联系人当前没有投放中的任务。') + '</p>' +
      '</div>';
    }
    const q = taskQuestState(task);
    const stateText = q.claimed ? '已领取'
      : (q.complete ? '已完成 · 可领取' : (q.accepted ? '已接取 · 进行中' : '可接取'));
    let action;
    if (q.claimed) action = '<div class="ct-detail-note">奖励已经领取。</div>';
    else if (q.complete) action = '<button class="comms-enter-chat" type="button" data-claim="' + UI.esc(task.id) + '">领取奖励</button>';
    else if (q.accepted) action = '<div class="ct-detail-note">这条任务已经在你的任务板里，进度会在局内实时记录。</div>';
    else action = '<button class="comms-enter-chat" type="button" data-accept="' + UI.esc(task.id) + '">接取任务</button>';
    return '<div class="comms-task-detail">' +
      '<span class="ct-source ' + UI.esc(task.source) + '">' + UI.esc(sourceText(task)) + '</span>' +
      '<h3>' + UI.esc(task.title) + '</h3>' +
      '<div class="ct-detail-reward">' + UI.fmt(task.reward) + ' <em>NB</em></div>' +
      '<p>' + UI.esc(task.desc) + '</p>' +
      (q.target > 0
        ? '<div class="ct-detail-meta"><span>目标</span><b>' + UI.esc(q.objective) + '</b></div>' +
          '<div class="ct-progress"><i style="width:' + q.pct.toFixed(1) + '%"></i></div>'
        : '') +
      '<div class="ct-detail-meta"><span>状态</span><b class="' + (q.complete || q.claimed ? 'done' : '') + '">' +
        stateText +
      '</b></div>' +
      action +
      '<div class="pane-tip">接取后，局内击杀 / 拾取 / 撤离等行为会实时写入任务进度。</div>' +
    '</div>';
  }

  function bindAcceptButtons(root) {
    if (!root) return;
    const accepts = root.querySelectorAll('[data-accept]');
    for (let i = 0; i < accepts.length; i++) {
      const b = accepts[i];
      b.addEventListener('click', function () {
        acceptTask(b.getAttribute('data-accept'));
      });
    }
    const claims = root.querySelectorAll('[data-claim]');
    for (let i = 0; i < claims.length; i++) {
      const b = claims[i];
      b.addEventListener('click', function () {
        claimTask(b.getAttribute('data-claim'));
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
    const r = typeof Quests !== 'undefined' ? Quests.accept(id) : { ok: false, msg: '任务系统不可用' };
    refresh();
    if (!r.ok) UI.toast(r.msg || '接取失败', 'warn');
  }

  function claimTask(id) {
    if (typeof Quests === 'undefined') return;
    const r = Quests.claim(id);
    refresh();
    if (!r.ok) UI.toast(r.msg || '领取失败', 'warn');
  }

  function renderTaskPage() {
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
        : '<div class="comms-empty">当前没有可接取的任务。</div>';
      bindAcceptButtons(availableBox);
    }

    const setTxt = function (id, txt) {
      const n = UI.$(id);
      if (n) n.textContent = txt;
    };
    setTxt('commsAcceptedCount', String(accepted.length));
    setTxt('commsAvailableCount', String(available.length));
    setTxt('commsDailyDate', DAILY_ENABLED ? ('今日委托 · ' + dayLabel()) : 'ATA 主线 · 初生');
    setTxt('commsDailyStamp', DAILY_ENABLED ? dayKey() : '—');
    const dailyAccepted = daily.filter(isAccepted).length;
    setTxt('commsDailyAccepted', DAILY_ENABLED ? (dailyAccepted + ' / ' + daily.length) : '—');
  }

  function graphFor(id) {
    if (typeof DialogueGraph === 'undefined') return null;
    return DialogueGraph.character(id);
  }

  function addNpcLine(npc, text, immediate, done) {
    if (!npc || !chatOpen[npc.id]) return;
    if (!chats[npc.id]) chats[npc.id] = [];
    const pending = { from: 'npc', text: immediate ? text : '...', typing: !immediate };
    chats[npc.id].push(pending);
    renderContact(npc.id);
    if (immediate) {
      pending.fresh = true;
      renderContact(npc.id);
      pending.fresh = false;
      if (done) done();
      return;
    }
    const wait = 900 + Math.min(520, String(text).length * 12);
    const timer = setTimeout(function () {
      chatTimers = chatTimers.filter(function (t) { return t !== timer; });
      if (!chatOpen[npc.id] || chats[npc.id].indexOf(pending) < 0) return;
      pending.typing = false;
      pending.text = text;
      pending.fresh = true;
      renderContact(npc.id);
      pending.fresh = false;
      if (done) setTimeout(done, 90);
    }, wait);
    chatTimers.push(timer);
  }

  function addNpcLines(npc, lines, done) {
    const list = (lines || []).filter(function (text) { return !!text; });
    let i = 0;
    function step() {
      if (i >= list.length) {
        if (done) done();
        return;
      }
      addNpcLine(npc, list[i++], false, step);
    }
    step();
  }

  function seedChat(npc) {
    if (!npc) return;
    if (dialogueState[npc.id]) return;
    chats[npc.id] = [];
    dialogueState[npc.id] = { nodeId: '', options: [], ended: false };
    const ch = graphFor(npc.id);
    const node = ch ? DialogueGraph.startNode(ch) : null;
    if (!node) {
      dialogueState[npc.id].ended = true;
      addNpcLine(npc, '信号中断。', true);
      return;
    }
    dialogueState[npc.id].nodeId = node.id;
    dialogueState[npc.id].options = DialogueGraph.optionsOf(node);
    dialogueState[npc.id].ended = !dialogueState[npc.id].options.length;
    const line = DialogueGraph.randomLine(node);
    if (line) addNpcLine(npc, line, false);
    else renderContact(npc.id);
  }

  function cancelTimers() {
    for (let i = 0; i < chatTimers.length; i++) clearTimeout(chatTimers[i]);
    chatTimers = [];
  }

  function resetChatFor(id) {
    cancelTimers();
    chats[id] = [];
    dialogueState[id] = null;
    leaving[id] = false;
    chatOpen[id] = false;
    chatEntering[id] = false;
  }

  /* 聊天记录不写入存档：关闭 / 重新打开联络台时清空 */
  function resetChats() {
    cancelTimers();
    chats = {};
    dialogueState = {};
    chatOpen = {};
    leaving = {};
    chatEntering = {};
    selectedTask = {};
    NPC_IDS.forEach(function (id) { selectedTask[id] = ''; });
  }

  /* 从人物任务页进入全屏聊天：每次进入都重新开始 */
  function openChat(id) {
    if (!NPCS[id]) return;
    resetChatFor(id);
    chatOpen[id] = true;
    chatEntering[id] = true;
    renderContact(id);
  }

  /* 离开聊天：回到该人物的固定任务页，并清空本轮对话 */
  function leaveChat(id) {
    resetChatFor(id);
    renderContact(id);
  }

  function chatMessage(npc, msg) {
    const you = msg.from === 'you';
    const cls = 'ata-dialogue chat-dialogue ' + (you ? 'player-dialogue' : 'npc-dialogue') +
      (msg.typing ? ' typing' : '') + (msg.fresh ? ' fresh' : '');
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

  function paneName(id) {
    return 'paneComms' + id.charAt(0).toUpperCase() + id.slice(1);
  }

  function renderContact(id) {
    const npc = NPCS[id];
    const pane = UI.$(paneName(id));
    if (!npc || !pane) return;
    const tasks = npcTasks(id);
    const accepted = tasks.filter(function (t) { return isAccepted(t); }).length;
    const inChat = !!chatOpen[id];
    let bodyHtml = '';

    if (inChat) {
      seedChat(npc);
      const chat = chats[id] || [];
      const dstate = dialogueState[id] || { options: [], ended: true };
      const typing = chat.some(function (m) { return m.typing; });
      const isLeaving = !!leaving[id];
      const pendingOptions = (!dstate.ended && !typing && !isLeaving)
        ? (dstate.options || []).map(function (opt, i) { return { opt: opt, i: i }; })
        : [];
      const pendingHtml = (!typing && !isLeaving && pendingOptions.length)
        ? '<div class="ata-dialogue chat-dialogue player-dialogue pending-options">' +
            '<div class="ata-dialogue-box">' +
              '<div class="ata-dialogue-head">' +
                '<span class="ata-dialogue-mark">你</span>' +
                '<span class="ata-dialogue-speaker">YOU</span>' +
                '<span class="ata-dialogue-tag">// 点击序号发送</span>' +
              '</div>' +
              '<div class="pd-options">' +
                pendingOptions.map(function (item, n) {
                  return '<button class="pd-option' + (DialogueGraph.isEnd(item.opt) ? ' exit' : '') + '" type="button" data-reply="' + item.i + '">' +
                    '<span class="pd-num">' + (n + 1) + '</span>' +
                    '<span class="pd-label">' + UI.esc(item.opt.text) + '</span>' +
                  '</button>';
                }).join('') +
              '</div>' +
            '</div>' +
          '</div>'
        : (isLeaving
          ? '<div class="chat-done">正在离开聊天…</div>'
          : (!typing
            ? (dstate.ended
              ? '<div class="chat-done">对话结束，可以离开聊天。</div>'
              : '<div class="chat-done">等待回应…</div>')
            : ''));

      bodyHtml =
        '<div class="comms-contact-body chat-mode">' +
          '<div class="comms-chat comms-chat-full">' +
            '<div class="chat-head">' +
              '<span>私聊 / ' + UI.esc(npc.name) + '</span>' +
              '<button class="comms-chat-leave" type="button" data-leave-chat>离开聊天</button>' +
            '</div>' +
            '<div class="chat-log" data-chat="' + id + '">' +
              chat.map(function (m) { return chatMessage(npc, m); }).join('') +
              pendingHtml +
            '</div>' +
          '</div>' +
        '</div>';
    } else {
      bodyHtml =
        '<div class="comms-contact-body">' +
          '<div class="comms-contact-tasks">' +
            '<div class="sec-head">固定任务 <em>' + accepted + ' / ' + tasks.length + '</em></div>' +
            (tasks.length
              ? tasks.map(function (t) {
                  return contactTaskCard(t, isAccepted(t), selectedTask[id] === t.id);
                }).join('')
              : '<div class="comms-empty">该联系人当前没有投放中的任务。</div>') +
          '</div>' +
          taskDetailHtml(id) +
        '</div>';
    }

    const entering = !!chatEntering[id];
    pane.innerHTML =
      '<div class="comms-contact' + (inChat ? ' chat-open' : '') + (entering ? ' chat-enter' : '') + '">' +
        '<div class="comms-profile">' +
          '<span class="comms-avatar" style="--cc:' + npc.color + '">' + UI.esc(npc.mark) + '</span>' +
          '<div class="comms-profile-main">' +
            '<b>' + UI.esc(npc.name) + '</b>' +
            '<em>' + UI.esc(npc.role) + ' · 在线</em>' +
          '</div>' +
          '<span class="comms-profile-tag">' +
            (inChat ? '私聊中' : '固定任务线 · ' + accepted + ' / ' + tasks.length + ' 已接取') +
          '</span>' +
          (inChat ? '' :
            '<button type="button" class="comms-enter-chat profile-chat-btn" data-enter-chat="' + id + '">进入聊天 →</button>') +
        '</div>' +
        bodyHtml +
      '</div>';
    if (entering) chatEntering[id] = false;

    bindAcceptButtons(pane);
    const enter = pane.querySelector('[data-enter-chat]');
    if (enter) enter.addEventListener('click', function () { openChat(id); });
    const leaveBtn = pane.querySelector('[data-leave-chat]');
    if (leaveBtn) leaveBtn.addEventListener('click', function () { leaveChat(id); });
    const taskCards = pane.querySelectorAll('[data-task-id]');
    for (let i = 0; i < taskCards.length; i++) {
      const card = taskCards[i];
      card.addEventListener('click', function () {
        selectedTask[id] = card.getAttribute('data-task-id');
        renderContact(id);
      });
      card.addEventListener('keydown', function (e) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          card.click();
        }
      });
    }
    const replyButtons = pane.querySelectorAll('[data-reply]');
    for (let i = 0; i < replyButtons.length; i++) {
      const b = replyButtons[i];
      b.addEventListener('click', function () {
        sendReply(id, parseInt(b.getAttribute('data-reply'), 10));
      });
    }
    if (inChat) scrollChat(id);
  }

  function scrollChat(id) {
    const pane = UI.$(paneName(id));
    if (!pane) return;
    const log = pane.querySelector('.chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  function sendReply(id, index) {
    const npc = NPCS[id];
    const dstate = dialogueState[id];
    if (!npc || !chatOpen[id] || !dstate || dstate.ended) return;
    if (!chats[id]) chats[id] = [];
    const list = chats[id];
    if (list.some(function (m) { return m.typing; })) return;
    const opt = (dstate.options || [])[index];
    if (!opt) return;

    list.push({ from: 'you', text: opt.text, fresh: true });
    dstate.options = [];

    function clearFresh() {
      for (let i = 0; i < list.length; i++) list[i].fresh = false;
    }
    function leaveSoon(delay) {
      const timer = setTimeout(function () {
        chatTimers = chatTimers.filter(function (t) { return t !== timer; });
        if (chatOpen[id]) leaveChat(id);
      }, delay || 1000);
      chatTimers.push(timer);
    }
    function finishAndLeave(lines) {
      dstate.ended = true;
      dstate.options = [];
      leaving[id] = true;
      if (lines && lines.length) {
        addNpcLines(npc, lines, function () {
          clearFresh();
          leaveSoon(1000);
        });
      } else {
        renderContact(id);
        clearFresh();
        leaveSoon(900);
      }
    }

    const reaction = DialogueGraph.randomReaction(opt);
    const reactionLines = reaction ? [reaction] : [];

    if (DialogueGraph.isEnd(opt)) {
      finishAndLeave(reactionLines);
      return;
    }

    const ch = graphFor(id);
    const target = DialogueGraph.isBack(opt)
      ? DialogueGraph.node(ch, dstate.nodeId)
      : DialogueGraph.nextNode(ch, opt);
    if (!target) {
      finishAndLeave(reactionLines);
      return;
    }

    dstate.nodeId = target.id;
    dstate.options = DialogueGraph.optionsOf(target);
    dstate.ended = !dstate.options.length;

    const lines = reactionLines.slice();
    if (!DialogueGraph.isBack(opt)) {
      const nextLine = DialogueGraph.randomLine(target);
      if (nextLine) lines.push(nextLine);
    }
    if (lines.length) addNpcLines(npc, lines);
    else renderContact(id);
    clearFresh();
  }

  function contactIdOf(name) {
    for (let i = 0; i < NPC_IDS.length; i++) {
      if (paneName(NPC_IDS[i]) === name) return NPC_IDS[i];
    }
    return '';
  }

  function showPage(name) {
    const targetId = contactIdOf(name);
    NPC_IDS.forEach(function (id) {
      if (id === targetId) return;
      if (!chatOpen[id] && !chatEntering[id] && !leaving[id]) return;
      resetChatFor(id);
      renderContact(id);
    });
    if (targetId) scrollChat(targetId);
  }

  function refresh() {
    ensureDay();
    const dailyPanel = UI.$('commsDailyPanel');
    if (dailyPanel) dailyPanel.classList.toggle('hidden', !DAILY_ENABLED);
    renderTaskPage();
    NPC_IDS.forEach(function (id) { renderContact(id); });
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
    const questEditor = UI.$('commsQuestEditor');
    if (questEditor) {
      questEditor.addEventListener('click', function () {
        window.open('quest_editor.html', '_blank', 'noopener');
      });
    }
    const dialogueEditor = UI.$('commsDialogueEditor');
    if (dialogueEditor) {
      dialogueEditor.addEventListener('click', function () {
        window.open('dialogue_editor.html', '_blank', 'noopener');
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
      const pane = document.querySelector(NPC_IDS.map(function (id) {
        return '#' + paneName(id) + '.on';
      }).join(', '));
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
