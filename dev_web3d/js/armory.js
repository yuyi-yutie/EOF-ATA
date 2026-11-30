'use strict';

/* ============================================================
   军械库 —— 五类武器熟练度 + 科技树
   - 默认总览：五类武器熟练度
   - 子标签：声 / 光 / 热 / 力 / 电，各自一棵科技树
   - 装备 / 芯片 / 道具功能已迁移到机库与仓库
   ============================================================ */

const Armory = (function () {
  const el = {};
  let view = 'overview';
  let lastClass = '';

  function init() {
    el.root = UI.$('paneArmory');
    if (el.root) el.root.classList.add('armory-tech-pane');
  }

  function setView(v) {
    view = v || 'overview';
    lastClass = view === 'overview' ? '' : view;
    refresh();
    if (typeof Lobby !== 'undefined' && Lobby.refreshDeviceSubtabs) Lobby.refreshDeviceSubtabs();
  }

  function masteryCard(item) {
    const info = item.info;
    const pct = info.maxed ? 100 : info.pct * 100;
    let guns = '';
    for (let i = 0; i < item.weapons.length; i++) {
      const w = item.weapons[i];
      guns += '<span class="mc-gun"><i style="background:' + w.color + '"></i>' + w.name +
        '<em>' + (Progression.techUnlocked('wroot:' + WEAPONS.indexOf(w)) ? '已解锁' : '未解锁') + '</em></span>';
    }
    return '<button type="button" class="mastery-card" data-armory-class="' + item.id + '" style="--mc:' + item.def.color + '">' +
      '<span class="mc-top">' +
        '<span class="mc-id">' + item.def.name + '<em>WEAPON CLASS</em></span>' +
        '<span class="mc-mult">经验 ×' + item.def.xpMul.toFixed(2) + '</span>' +
      '</span>' +
      '<span class="mc-level"><b>' + info.level + '</b><em>/' + info.maxLevel + '</em><span>LV</span></span>' +
      '<span class="mc-meter"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
      '<span class="mc-meta"><span>本局 +' + Math.floor(item.runXp) + ' / ' + item.cap + '</span><span>科技 ' +
        countClassTech(item.id) + '/' + countClassTotal(item.id) + '</span></span>' +
      '<span class="mc-guns">' + guns + '</span>' +
      '<span class="mc-go">进入科技树 <b>→</b></span>' +
    '</button>';
  }

  function countClassTech(classId) {
    let n = 0;
    const list = Progression.allWeaponNodes(classId);
    for (let i = 0; i < list.length; i++) {
      if (!list[i].initial && Progression.techUnlocked(list[i].id)) n++;
    }
    return n;
  }

  function countClassTotal(classId) {
    let n = 0;
    const list = Progression.allWeaponNodes(classId);
    for (let i = 0; i < list.length; i++) if (!list[i].initial) n++;
    return n;
  }

  function renderOverview() {
    const list = Progression.overviewWeapons();
    let cards = '';
    for (let i = 0; i < list.length; i++) cards += masteryCard(list[i]);
    el.root.innerHTML =
      '<div class="armory-overview tech-view">' +
        '<div class="overview-head">' +
          '<div>' +
            '<div class="tech-kicker">// MASTERY OVERVIEW</div>' +
            '<div class="tech-title">武器熟练度<span>五系独立成长</span></div>' +
          '</div>' +
          '<div class="overview-meta">' +
            '<span>数据 <b>' + UI.fmt(Store.bank()) + '</b> NB</span>' +
            '<span>训练场不计熟练度</span>' +
            (Progression.usingDesign && Progression.usingDesign() ? '<span class="tech-design-live">设计稿已接入</span>' : '') +
            '<button type="button" class="tech-editor-link" id="armoryTechEditor">科技树编辑器</button>' +
          '</div>' +
        '</div>' +
        '<div class="armory-overview-body">' +
          '<div class="mastery-grid">' + cards + '</div>' +
          '<aside class="tech-rules">' +
            '<div class="sec-head">熟练度规则</div>' +
            '<div class="rule-list">' +
              '<div><b>伤害经验</b>武器造成 1 点有效伤害，按该类经验乘算比累积</div>' +
              '<div><b>单局上限</b>每类熟练度单局最多 +' + Progression.WEAPON_RUN_CAP + ' 经验</div>' +
              '<div><b>互通</b>同系武器共用熟练度，例如轨道步枪与重机枪都计入力学</div>' +
              '<div><b>科技</b>每把武器有 4 个阶段节点，分别在 Lv.3 / 6 / 9 / 12 解锁</div>' +
            '</div>' +
            '<div class="tech-rules-note">选择任意武器系别进入对应科技树；节点激活后永久生效。</div>' +
          '</aside>' +
        '</div>' +
      '</div>';
    const cardsEl = el.root.querySelectorAll('[data-armory-class]');
    for (let i = 0; i < cardsEl.length; i++) {
      cardsEl[i].addEventListener('click', function () {
        setView(cardsEl[i].getAttribute('data-armory-class'));
      });
    }
    const editorBtn = el.root.querySelector('#armoryTechEditor');
    if (editorBtn) editorBtn.addEventListener('click', function () {
      window.open('techtree_editor.html', '_blank', 'noopener');
    });
  }

  function renderTree(classId) {
    const tree = Progression.treeForClass(classId);
    if (!tree) { renderOverview(); return; }
    el.root.innerHTML = '<div class="tree-host" data-tree-host></div>';
    TechTree.weapon(el.root.querySelector('[data-tree-host]'), classId);
  }

  function refresh() {
    if (!el.root) return;
    el.root.classList.remove('view-in');
    void el.root.offsetWidth;
    el.root.classList.add('view-in');
    if (view === 'overview') renderOverview();
    else renderTree(view);
  }

  return {
    init: init,
    refresh: refresh,
    setView: setView,
    view: function () { return view; },
    lastClass: function () { return lastClass; }
  };
})();
