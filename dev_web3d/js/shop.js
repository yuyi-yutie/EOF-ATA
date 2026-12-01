'use strict';

/* ============================================================
   躯体打印机 —— 躯体熟练度 + 躯体科技树
   - 跑动 / 制造 / 分解 / 使用道具 / 开枪 / 撤离都会累积躯体经验
   - 科技树节点提供生命、护盾、耐力、移动、搜刮等永久增益
   ============================================================ */

const Shop = (function () {
  const el = {};

  function init() {
    el.root = UI.$('paneShop');
    if (el.root) el.root.classList.add('printer-tech-pane');
  }

  function branchSummary() {
    const list = Progression.bodyOverview().branches;
    let html = '';
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const pct = b.total ? (b.active / b.total) * 100 : 0;
      html += '<div class="body-branch-chip" style="--bc:' + b.def.color + '">' +
        '<span class="bbc-name">' + b.def.name + '</span>' +
        '<span class="bbc-bar"><i style="width:' + pct.toFixed(0) + '%"></i></span>' +
        '<span class="bbc-count">' + b.active + '/' + b.total + '</span>' +
      '</div>';
    }
    return html;
  }

  function render() {
    if (!el.root) return;
    const info = Progression.bodyLevelInfo();
    const xpNow = info.maxed ? 'MAX' : (UI.fmt(info.into) + ' / ' + UI.fmt(info.need));
    el.root.innerHTML =
      '<div class="printer-wrap tech-view">' +
        '<div class="printer-strip">' +
          '<div class="ps-branches">' + branchSummary() + '</div>' +
          '<div class="ps-rules">' +
            '<span>躯体经验 <b>' + xpNow + '</b></span>' +
            '<span>总经验 <b>' + UI.fmt(info.xp) + '</b></span>' +
            '<span>跑动 <b>1 / m</b></span><span>射击 <b>0.6 / 发</b></span>' +
            '<span>制造 / 压弹 <b>20</b></span><span>分解 <b>15 / 件</b></span>' +
            '<span>道具 <b>20</b></span><span>撤离 <b>300</b></span>' +
          '</div>' +
          (Progression.usingDesign && Progression.usingDesign() ? '<span class="tech-design-live">设计稿已接入</span>' : '') +
          '<button type="button" class="tech-editor-link" id="printerTechEditor">科技树编辑器</button>' +
        '</div>' +
        '<div class="tree-host" data-tree-host></div>' +
      '</div>';
    const editorBtn = el.root.querySelector('#printerTechEditor');
    if (editorBtn) editorBtn.addEventListener('click', function () {
      window.open('techtree_editor.html', '_blank', 'noopener');
    });
    TechTree.body(el.root.querySelector('[data-tree-host]'));
  }

  function refresh() {
    if (!el.root) return;
    el.root.classList.remove('view-in');
    void el.root.offsetWidth;
    el.root.classList.add('view-in');
    render();
  }

  return { init: init, refresh: refresh };
})();
