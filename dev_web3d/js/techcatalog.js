'use strict';

/* ============================================================
   科技效果目录
   - 编辑器用：效果键、单位、适用树、当前是否已在代码中实现
   - codeRefs 是给 AI / 程序定位实现位置的稳定锚点（文件 + 函数名）
   - 自定义效果键不在本目录中，编辑器会自动标记为“未实现”
   ============================================================ */

const TECH_EFFECT_CATALOG = [
  {
    key: 'dmg', label: '伤害', unit: 'pct', scope: 'weapon', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMods' },
      { file: 'js/game.js', fn: 'fire' }
    ],
    note: '按百分比增加武器单发/单层伤害。'
  },
  {
    key: 'rate', label: '射速', unit: 'pct', scope: 'weapon', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMods' },
      { file: 'js/game.js', fn: 'fire' }
    ],
    note: '降低射击间隔，最终射速受 clamp 限制。'
  },
  {
    key: 'reload', label: '换弹速度', unit: 'pct', scope: 'both', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMods' },
      { file: 'js/game.js', fn: 'startReload' },
      { file: 'js/store.js', fn: 'reloadMul' }
    ],
    note: '缩短换弹时间；武器科技与躯体科技都会汇入换弹倍率。'
  },
  {
    key: 'coneRange', label: '声域范围', unit: 'pct', scope: 'weapon', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMods' },
      { file: 'js/game.js', fn: 'fireCone' }
    ],
    note: '增加声学扇形冲击波距离。'
  },
  {
    key: 'bounce', label: '激光反射', unit: 'count', scope: 'weapon', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMods' },
      { file: 'js/game.js', fn: 'fireLaser' }
    ],
    note: '增加光学激光墙面反射次数。'
  },
  {
    key: 'zoneR', label: '燃烧区半径', unit: 'pct', scope: 'weapon', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMods' },
      { file: 'js/game.js', fn: 'spawnZone' }
    ],
    note: '增加热学燃烧区域半径。'
  },
  {
    key: 'pierce', label: '穿透目标', unit: 'count', scope: 'weapon', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMods' },
      { file: 'js/game.js', fn: 'hitBullet' }
    ],
    note: '力学子弹额外穿透目标数量。'
  },
  {
    key: 'chain', label: '电弧连锁', unit: 'count', scope: 'weapon', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMods' },
      { file: 'js/game.js', fn: 'voltaicChain' }
    ],
    note: '电学电弧额外连锁目标数量。'
  },
  {
    key: 'mag', label: '弹夹容量', unit: 'pct', scope: 'weapon', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'weaponMag' },
      { file: 'js/game.js', fn: 'finishReload' }
    ],
    note: '提高弹夹容量，初始弹夹与换弹后满夹都会使用新容量。'
  },

  {
    key: 'hp', label: '生命上限', unit: 'flat', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyEffect' },
      { file: 'js/store.js', fn: 'maxHp' }
    ],
    note: '增加玩家最大生命。'
  },
  {
    key: 'shield', label: '护盾上限', unit: 'flat', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyEffect' },
      { file: 'js/store.js', fn: 'maxShield' }
    ],
    note: '增加玩家最大护盾。'
  },
  {
    key: 'dr', label: '伤害抗性', unit: 'pct', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyDamageMul' },
      { file: 'js/game.js', fn: 'damagePlayer' }
    ],
    note: '按百分比减少玩家受到的伤害。'
  },
  {
    key: 'shieldRegen', label: '护盾恢复速度', unit: 'pct', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyShieldRegenMul' },
      { file: 'js/game.js', fn: 'update' }
    ],
    note: '提高脱战后护盾恢复速度。'
  },
  {
    key: 'shieldDelay', label: '护盾恢复延迟', unit: 'sec', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyShieldDelay' },
      { file: 'js/game.js', fn: 'damagePlayer' }
    ],
    note: '负数表示缩短破盾后的恢复等待时间。'
  },
  {
    key: 'recoil', label: '后坐力', unit: 'pct', scope: 'both', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyRecoilMul' },
      { file: 'js/game.js', fn: 'fire' }
    ],
    note: '降低玩家射击后坐力。'
  },
  {
    key: 'stamMax', label: '耐力上限', unit: 'flat', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyStamMax' },
      { file: 'js/game.js', fn: 'beginMission' }
    ],
    note: '增加玩家最大耐力。'
  },
  {
    key: 'stamRegen', label: '耐力恢复', unit: 'pct', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyStamRegenMul' },
      { file: 'js/game.js', fn: 'update' }
    ],
    note: '提高耐力自然恢复速度。'
  },
  {
    key: 'move', label: '移动速度', unit: 'pct', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyMoveMul' },
      { file: 'js/game.js', fn: 'update' }
    ],
    note: '提高玩家行走 / 奔跑速度。'
  },
  {
    key: 'invRow', label: '背包行数', unit: 'int', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyInvRows' },
      { file: 'js/store.js', fn: 'invRows' }
    ],
    note: '增加背包行数。'
  },
  {
    key: 'dismantle', label: '分解数据', unit: 'pct', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyDismantleMul' },
      { file: 'js/store.js', fn: 'stashDismantle' },
      { file: 'js/inventory.js', fn: 'complete' }
    ],
    note: '提高分解物品获得的数据。'
  },
  {
    key: 'gadgetCd', label: '道具冷却缩减', unit: 'pct', scope: 'body', implemented: true,
    codeRefs: [
      { file: 'js/mastery.js', fn: 'bodyGadgetCdMul' },
      { file: 'js/game.js', fn: 'useGadget' }
    ],
    note: '按百分比缩短战术道具冷却。'
  }
];

const TECH_EFFECT_BY_KEY = {};
TECH_EFFECT_CATALOG.forEach(function (e) { TECH_EFFECT_BY_KEY[e.key] = e; });

const TECH_EFFECT_UNITS = {
  pct: { name: '百分比', suffix: '%', scale: 100 },
  flat: { name: '固定值', suffix: '', scale: 1 },
  int: { name: '整数', suffix: '', scale: 1 },
  sec: { name: '秒', suffix: 's', scale: 1 },
  count: { name: '次数', suffix: '', scale: 1 }
};

function techEffectDef(key) {
  return TECH_EFFECT_BY_KEY[key] || null;
}
