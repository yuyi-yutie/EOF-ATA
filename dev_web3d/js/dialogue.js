'use strict';

/* ============================================================
   ATA 对话系统
   - 固定提示：按 id 播放一条 ATA 文本（大厅欢迎语 / 装置说明）
   - 玩家对话：玩家与 ATA 一来一回，最后给玩家一组选项
     · PC：点击选项最左侧的编号发送
     · 移动端：点按整行选项发送
   - 气泡屏幕坐标由 game.js 每帧提供：
       ATA 气泡锚在大厅中央 ATA 泛光字上方
       玩家气泡锚在玩家头顶
   ============================================================ */

const Dialogue = (function () {
  const LINES = {
    welcome: {
      tag: '// 大厅',
      text: '欢迎回来，干员。六台装置已上线——靠近时我会说明用途，按 F 打开终端。',
      hold: 6.4,
      delay: 0.85
    },
    armory: {
      tag: '// 军械库',
      text: '军械库已连接。武器、芯片与战术道具都在这里管理，出击前记得把两个配装槽填满。'
    },
    printer: {
      tag: '// 躯体打印机',
      text: '躯体打印机已连接。这里可以查看战术道具，并用数据强化生命、护盾、背包与装填。'
    },
    storage: {
      tag: '// 仓库',
      text: '仓库已解锁。带回来的物资、武器与芯片都存放在这里；空间不够时，可以分解成数据与元素。'
    },
    fabricator: {
      tag: '// 制造台',
      text: '制造台已就绪。消耗数据与对应元素即可制造武器和芯片；注意，成品不会附带元素。'
    },
    comms: {
      tag: '// 联络台',
      text: '联络台收到新的信号。这里接取合约、查阅行动档案，完成目标可以换取额外数据。'
    },
    teleporter: {
      tag: '// 传送台',
      text: '传送台已校准。确认角色、武器和战局地图后，从这里进入战局。'
    }
  };

  /* 玩家主动对话内容由 DialogueGraph 读取 ATA 的对话图 */

  const LEAVE_TIME = 0.28;
  const DEFAULT_HOLD = 8.2;

  const el = {
    root: null, tag: null, text: null,
    playerRoot: null, playerTag: null, playerText: null, playerOptions: null
  };
  let state = null;          // 当前显示的气泡
  let talk = null;           // 玩家主动对话：{ queue, ending }
  let pulseT = 0;
  const size = {
    ata: { w: 0, h: 0 },
    player: { w: 0, h: 0 },
    at: -1
  };

  function init() {
    if (el.root) return;
    el.root = UI.$('ataDialogue');
    el.tag = UI.$('ataDialogueTag');
    el.text = UI.$('ataDialogueText');
    el.playerRoot = UI.$('playerDialogue');
    el.playerTag = UI.$('playerDialogueTag');
    el.playerText = UI.$('playerDialogueText');
    el.playerOptions = UI.$('playerDialogueOptions');
    if (el.playerOptions) el.playerOptions.addEventListener('click', onOptionsClick);
    window.addEventListener('click', onPageClick);
    window.addEventListener('keydown', onTalkKey);
    window.addEventListener('resize', measure);
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function isTouch() {
    if (typeof TOUCH_MODE !== 'undefined') return !!TOUCH_MODE;
    return !!window.__touchMode;
  }

  function measure() {
    if (!el.root) return;
    size.ata.w = el.root.offsetWidth;
    size.ata.h = el.root.offsetHeight;
    if (el.playerRoot) {
      size.player.w = el.playerRoot.offsetWidth;
      size.player.h = el.playerRoot.offsetHeight;
    }
    size.at = performance.now();
  }

  function line(id) { return LINES[id] || null; }

  function hidePlayerBubble() {
    if (el.playerRoot) el.playerRoot.classList.remove('show', 'has-options');
  }

  function clearOptions() {
    if (el.playerOptions) {
      el.playerOptions.innerHTML = '';
      el.playerOptions.classList.add('hidden');
    }
  }

  /* ---------- 固定提示 ---------- */
  function say(id, opt) {
    if (!el.root) init();
    const data = line(id);
    if (!el.root || !data) return false;
    if (talk) return false;             // 主动对话期间不插播装置提示
    opt = opt || {};
    const delay = opt.delay !== undefined ? Math.max(0, opt.delay) : (data.delay || 0);
    const hold = opt.hold !== undefined ? Math.max(0.4, opt.hold) : (data.hold || DEFAULT_HOLD);

    state = {
      mode: 'tip',
      speaker: 'ata',
      id: id,
      device: !!opt.device,
      phase: delay > 0 ? 'delay' : 'show',
      t: 0,
      delay: delay,
      hold: hold,
      options: null
    };
    pulseT = 0;

    el.tag.textContent = data.tag;
    el.text.textContent = data.text;
    el.root.classList.remove('has-options');
    hidePlayerBubble();
    clearOptions();
    measure();
    el.root.classList.toggle('show', state.phase === 'show');
    return true;
  }

  /* ---------- 玩家主动对话 ---------- */
  function queueNode(node, includeLine, delay) {
    if (!talk || !node) return;
    talk.nodeId = node.id;
    const opts = DialogueGraph.optionsOf(node);
    const line = includeLine ? DialogueGraph.randomLine(node) : '';
    talk.queue = [];
    if (line) {
      talk.queue.push({ speaker: 'ata', text: line, delay: delay || 0.12, hold: 1.9 });
    }
    if (opts.length) {
      talk.queue.push({ speaker: 'player', options: true, options: opts, delay: 0.16 });
      talk.ending = false;
    } else {
      talk.ending = true;
    }
    startNextTalk();
  }

  function startTalk() {
    if (!el.root) init();
    if (!el.root || talk) return false;
    if (typeof DialogueGraph === 'undefined') return false;
    const ch = DialogueGraph.character('ata_hall');
    const node = ch ? DialogueGraph.startNode(ch) : null;
    if (!node) return false;
    hideAll();
    talk = { graph: ch, nodeId: node.id, queue: [], ending: false };
    queueNode(node, true, 0.12);
    return true;
  }

  function closeTalk() {
    talk = null;
    hideAll();
  }

  function showBeat(beat) {
    if (!el.root || !beat) return;
    const speaker = beat.speaker === 'player' ? 'player' : 'ata';
    const root = speaker === 'player' ? el.playerRoot : el.root;
    const other = speaker === 'player' ? el.root : el.playerRoot;
    if (!root) return;
    if (other) {
      other.classList.remove('show');
      other.classList.remove('has-options');
    }

    const options = beat.options || null;
    if (speaker === 'player') {
      el.playerTag.textContent = options
        ? (isTouch() ? '// 点按选项发送' : '// 点击选项发送')
        : '// 你';
      el.playerText.textContent = beat.text || '';
      renderOptions(options);
      el.playerOptions.classList.toggle('hidden', !options);
    } else {
      el.tag.textContent = beat.tag || '// ATA';
      el.text.textContent = beat.text || '';
      clearOptions();
    }
    root.classList.toggle('has-options', !!options);

    const delay = Math.max(0, beat.delay || 0);
    const hold = options ? 0 : Math.max(0.3, beat.hold || 2.2);
    state = {
      mode: 'talk',
      speaker: speaker,
      phase: delay > 0 ? 'delay' : 'show',
      t: 0,
      delay: delay,
      hold: hold,
      options: options
    };
    pulseT = 0;
    measure();
    root.classList.toggle('show', state.phase === 'show');
  }

  function renderOptions(options) {
    if (!el.playerOptions) return;
    el.playerOptions.innerHTML = '';
    if (!options) return;
    for (let i = 0; i < options.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pd-option';
      btn.setAttribute('data-opt', String(i));

      const num = document.createElement('span');
      num.className = 'pd-num';
      num.textContent = String(i + 1);

      const label = document.createElement('span');
      label.className = 'pd-label';
      label.textContent = options[i].text || options[i].label || '';

      btn.appendChild(num);
      btn.appendChild(label);
      el.playerOptions.appendChild(btn);
    }
  }

  function onOptionsClick(e) {
    const btn = e.target.closest ? e.target.closest('.pd-option') : null;
    if (!btn) return;
    const index = parseInt(btn.getAttribute('data-opt'), 10);
    if (!(index >= 0)) return;
    /* 点击整行（数字或文字）都发送；PC / 触屏行为一致 */
    e.preventDefault();
    e.stopPropagation();
    choose(index);
  }

  /* 点击气泡或画面空白处：立即跳过当前气泡的剩余停留时间 */
  function advance() {
    if (!talk || !state) return false;
    if (state.options) return false;
    const root = state.speaker === 'player' ? el.playerRoot : el.root;
    if (state.phase === 'delay') {
      state.phase = 'show';
      state.t = 0;
      pulseT = 0;
      measure();
      if (root) root.classList.add('show');
      return true;
    }
    if (state.phase === 'show') {
      state.phase = 'leave';
      state.t = 0;
      if (root) root.classList.remove('show');
      return true;
    }
    return false;
  }

  function onPageClick(e) {
    if (!talk) return;
    const t = e.target;
    if (t && t.closest &&
        (t.closest('.pd-option') || t.closest('button') || t.closest('a') ||
         t.closest('input') || t.closest('.screen'))) {
      return;
    }
    advance();
  }

  /* PC 数字键：1–4 直接选择对应选项 */
  function onTalkKey(e) {
    if (!talk || !state || !state.options) return;
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
    if (!m) return;
    const index = parseInt(m[1], 10) - 1;
    if (index < 0 || index >= state.options.length) return;
    e.preventDefault();
    choose(index);
  }

  function choose(index) {
    if (!talk || !state || !state.options) return;
    const opt = state.options[index];
    if (!opt) return;

    talk.queue = [];
    talk.ending = false;
    const reaction = DialogueGraph.randomReaction(opt);
    const reactionBeat = reaction
      ? [{ speaker: 'ata', text: reaction, delay: 0.16, hold: 1.9 }]
      : [];

    if (DialogueGraph.isEnd(opt)) {
      talk.ending = true;
      talk.queue = reactionBeat;
      showBeat({ speaker: 'player', text: opt.text || '退出对话', hold: 0.9 });
      return;
    }

    const target = DialogueGraph.isBack(opt)
      ? DialogueGraph.node(talk.graph, talk.nodeId)
      : DialogueGraph.nextNode(talk.graph, opt);
    if (!target) {
      talk.ending = true;
      talk.queue = reactionBeat;
      showBeat({ speaker: 'player', text: opt.text, hold: 0.9 });
      return;
    }

    talk.nodeId = target.id;
    const opts = DialogueGraph.optionsOf(target);
    const nextLine = DialogueGraph.isBack(opt) ? '' : DialogueGraph.randomLine(target);
    talk.queue = reactionBeat.slice();
    if (nextLine) talk.queue.push({ speaker: 'ata', text: nextLine, delay: 0.16, hold: 1.9 });
    if (opts.length) {
      talk.queue.push({ speaker: 'player', options: true, options: opts, delay: 0.16 });
    } else {
      talk.ending = true;
    }
    showBeat({ speaker: 'player', text: opt.text, hold: 0.9 });
  }

  function startNextTalk() {
    if (!talk) return;
    if (!talk.queue.length) {
      talk = null;
      hideAll();
      return;
    }
    showBeat(talk.queue.shift());
  }

  function update(dt) {
    if (!state) return;
    state.t += dt;
    const root = state.speaker === 'player' ? el.playerRoot : el.root;

    if (state.phase === 'delay') {
      if (state.t >= state.delay) {
        state.phase = 'show';
        state.t = 0;
        pulseT = 0;
        measure();
        if (root) root.classList.add('show');
      }
    } else if (state.phase === 'show') {
      if (state.speaker === 'ata') pulseT += dt;
      if (state.options) return;        // 选项气泡停留，等待玩家选择
      if (state.t >= state.hold) {
        state.phase = 'leave';
        state.t = 0;
        if (root) root.classList.remove('show');
      }
    } else if (state.phase === 'leave') {
      if (state.t >= LEAVE_TIME) {
        state = null;
        pulseT = 0;
        if (talk) {
          if (talk.queue.length) startNextTalk();
          else if (talk.ending) talk = null;
        }
      }
    }
  }

  function hideAll() {
    state = null;
    pulseT = 0;
    if (el.root) el.root.classList.remove('show', 'has-options');
    hidePlayerBubble();
    clearOptions();
  }

  /* 立即收起全部对话（镜头推进装置终端、离开大厅等） */
  function hide() {
    talk = null;
    hideAll();
  }

  /* 只收起装置提示，不打断欢迎语 */
  function hideDevice() {
    if (!state || state.mode !== 'tip' || !state.device) return;
    state = null;
    pulseT = 0;
    if (el.root) el.root.classList.remove('show');
  }

  function placeBubble(root, key, sx, sy) {
    if (!root) return;
    if (performance.now() - size.at > 800) measure();
    const w = size[key].w || root.offsetWidth;
    const h = size[key].h || root.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const narrow = vw <= 720;
    const side = narrow ? 12 : 20;
    const topMin = narrow ? 66 : Math.max(74, vh * 0.09);
    const bottomMax = vh - (narrow ? 112 : 96);
    const gap = 16;

    let left = clamp(sx, side + w * 0.5, vw - side - w * 0.5);
    let bottom = sy - gap;
    let top = bottom - h;
    if (top < topMin) {
      top = topMin;
      bottom = top + h;
    }
    if (bottom > bottomMax) {
      bottom = bottomMax;
      top = bottom - h;
    }
    if (top < topMin) top = topMin;

    root.style.left = Math.round(left) + 'px';
    root.style.top = Math.round(bottom) + 'px';
    /* 气泡被边缘推开时，尾巴继续指向说话者 */
    const tail = clamp(sx - (left - w * 0.5), 18, w - 18);
    root.style.setProperty('--tail', tail.toFixed(1) + 'px');
  }

  /* ATA 气泡：坐标由 game.js 根据 ATA 泛光字投影 */
  function place(sx, sy) {
    if (!isVisible()) return;
    placeBubble(el.root, 'ata', sx, sy);
  }

  /* 玩家气泡：坐标由 game.js 根据玩家头顶投影 */
  function placePlayer(sx, sy) {
    if (!isPlayerVisible()) return;
    placeBubble(el.playerRoot, 'player', sx, sy);
  }

  /* 说话期间的呼吸值（0..1），用于 ATA 字泛光脉冲 */
  function pulse() {
    if (!state || state.phase !== 'show' || state.speaker !== 'ata') return 0;
    return 0.55 + 0.45 * Math.sin(pulseT * 3.4);
  }

  function isVisible() {
    return !!state && state.speaker === 'ata' &&
      (state.phase === 'show' || state.phase === 'leave');
  }

  function isPlayerVisible() {
    return !!state && state.speaker === 'player' &&
      (state.phase === 'show' || state.phase === 'leave');
  }

  return {
    init: init,
    say: say,
    hide: hide,
    hideDevice: hideDevice,
    startTalk: startTalk,
    closeTalk: closeTalk,
    isTalking: function () { return !!talk; },
    advance: advance,
    update: update,
    place: place,
    placePlayer: placePlayer,
    pulse: pulse,
    isVisible: isVisible,
    isPlayerVisible: isPlayerVisible,
    get currentId() { return state && state.mode === 'tip' ? state.id : ''; },
    get currentIsDevice() { return !!(state && state.mode === 'tip' && state.device); },
    has: function (id) { return !!line(id); }
  };
})();
