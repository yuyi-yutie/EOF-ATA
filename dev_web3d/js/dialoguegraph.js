'use strict';

/* ============================================================
   对话图运行时（简化版）
   - 一个节点 = 一轮对话
   - 台词变体 / 反应变体都从数组里随机取一条
   - 选项 next：'back' 返回当前选项 / 'end' 结束 / 节点 ID
   ============================================================ */

const DialogueGraph = (function () {
  const KEY = 'eofata3d.dialoguedesign.v1';
  const REVISION = '20261203-dialog2';

  let design = null;

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function validDesign(data) {
    if (!data || !Array.isArray(data.characters) || !data.characters.length) return false;
    for (let i = 0; i < data.characters.length; i++) {
      const ch = data.characters[i];
      if (!ch || !ch.id || !Array.isArray(ch.nodes)) return false;
    }
    return true;
  }

  function load() {
    if (design) return design;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (saved && saved.revision === REVISION && validDesign(saved)) design = saved;
    else design = clone(DIALOGUE_DESIGN_BUILTIN);
    return design;
  }

  function reload() {
    design = null;
    return load();
  }

  function character(id) {
    const data = load();
    for (let i = 0; i < data.characters.length; i++) {
      if (data.characters[i].id === id) return data.characters[i];
    }
    return null;
  }

  function characterIds() {
    return load().characters.map(function (ch) { return ch.id; });
  }

  function startNode(ch) {
    return ch && ch.nodes && ch.nodes.length ? ch.nodes[0] : null;
  }

  function node(ch, id) {
    if (!ch || !id) return null;
    for (let i = 0; i < ch.nodes.length; i++) {
      if (ch.nodes[i].id === id) return ch.nodes[i];
    }
    return null;
  }

  function random(list) {
    if (!list || !list.length) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  function randomLine(nodeData) {
    return random(nodeData && nodeData.lines);
  }

  function optionsOf(nodeData) {
    return (nodeData && Array.isArray(nodeData.options)) ? nodeData.options : [];
  }

  function randomReaction(option) {
    return random(option && option.reactions);
  }

  function isEnd(option) {
    return !!option && option.next === 'end';
  }

  function isBack(option) {
    return !!option && (!option.next || option.next === 'back');
  }

  function nextNode(ch, option) {
    if (!option || !option.next || option.next === 'back' || option.next === 'end') return null;
    return node(ch, option.next);
  }

  return {
    KEY: KEY,
    REVISION: REVISION,
    load: load,
    reload: reload,
    character: character,
    characterIds: characterIds,
    startNode: startNode,
    node: node,
    random: random,
    randomLine: randomLine,
    optionsOf: optionsOf,
    randomReaction: randomReaction,
    isEnd: isEnd,
    isBack: isBack,
    nextNode: nextNode
  };
})();
