'use strict';

/* ============================================================
   EOFATA 内置任务线设计稿
   - 运行时会读取本文件；任务编辑器在没有本地存档时也以它作为示例
   - hidden: true = 占位任务，只保留在编辑器里，不投放到游戏
   - objective：正式任务系统的检测目标
       type: none / kill / kills / loot / haul / data / spitter / extract / dismantle
       count: 目标数量
       enemy: 仅 kill 使用，any / spitter / gunner / undead
       mode: add（累计）/ best（单局最好成绩）
   ============================================================ */

const QUESTDESIGN_BUILTIN = {
  schema: 'eofata3d.questdesign',
  version: 2,
  revision: '20261203-quest4',
  name: 'EOFATA 任务线设计稿',
  runtime: { attachTo: 'comms' },
  generatedFrom: 'questdesign_builtin',
  generatedAt: '2026-12-03T00:00:00.000Z',
  questlines: [
    {
      id: 'dicai',
      name: '地才',
      color: '#f0b04c',
      description: '芯片发明家的固定任务线 · 占位任务，暂不投放',
      hidden: true,
      nodes: [
        {
          id: 'dicai_arm',
          title: '旧机械臂里的芯片',
          desc: '从废弃机械臂的关节控制器里拆一枚还能读写的芯片，别把针脚掰断。',
          reward: 420,
          parents: [],
          x: -320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.dicai.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：取回机械臂控制器里的芯片。'
        },
        {
          id: 'dicai_core',
          title: '核心芯片取样',
          desc: '带一枚完好的核心控制芯片回来，我要做稳定性测试。',
          reward: 320,
          parents: [],
          x: 0,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.dicai.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：取回核心控制芯片。'
        },
        {
          id: 'dicai_chip',
          title: '芯片校准',
          desc: '找三块同型号的校准芯片，烧坏的别拿来糊弄我。',
          reward: 260,
          parents: [],
          x: 320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.dicai.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：收集三块校准芯片。'
        }
      ]
    },
    {
      id: 'lunzi',
      name: '轮子',
      color: '#6fd8ef',
      description: '拾荒者的固定任务线 · 占位任务，暂不投放',
      hidden: true,
      nodes: [
        {
          id: 'lunzi_route',
          title: '踩一条新路线',
          desc: '替我在东区踩一条能绕开清剿队的小路，别走太宽的大街。',
          reward: 240,
          parents: [],
          x: -320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.lunzi.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：完成路线踩点。'
        },
        {
          id: 'lunzi_supply',
          title: '补给单',
          desc: '把一箱压缩饼干和两罐净水带到联络台，路上别自己先吃了。',
          reward: 180,
          parents: [],
          x: 0,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.lunzi.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：交付补给。'
        },
        {
          id: 'lunzi_probe',
          title: '失踪的探测器',
          desc: '我的探测器丢在旧地铁口了，帮我捡回来，上面的划痕好认。',
          reward: 360,
          parents: [],
          x: 320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.lunzi.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：找回探测器。'
        }
      ]
    },
    {
      id: 'daoyou',
      name: '导游',
      color: '#5ad46a',
      description: '地图测绘员的固定任务线 · 占位任务，暂不投放',
      hidden: true,
      nodes: [
        {
          id: 'daoyou_map_edge',
          title: '边界测绘',
          desc: '去西区断桥附近记录地形，把能走和不能走的边界标在地图上。',
          reward: 220,
          parents: [],
          x: -320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.daoyou.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：记录西区断桥附近的可通行边界。'
        },
        {
          id: 'daoyou_beacon',
          title: '信标复核',
          desc: '检查三座旧信标是否还亮着，坏掉的做记号，别自己拆。',
          reward: 260,
          parents: [],
          x: 0,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.daoyou.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：复核三座旧信标。'
        },
        {
          id: 'daoyou_shortcut',
          title: '撤离捷径',
          desc: '找一条从旧商场到撤离点的捷径，要求能背着货跑通。',
          reward: 340,
          parents: [],
          x: 320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.daoyou.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：找到并跑通一条撤离捷径。'
        }
      ]
    },
    {
      id: 'laobing',
      name: '老兵',
      color: '#e2604f',
      description: '退役教官的枪械与躯体训练任务线 · 占位任务，暂不投放',
      hidden: true,
      nodes: [
        {
          id: 'laobing_rifle',
          title: '枪械保养',
          desc: '把一支旧步枪拆到零件状态再装回去，少一个销钉都算不合格。',
          reward: 300,
          parents: [],
          x: -320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.laobing.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：完成步枪拆装与保养。'
        },
        {
          id: 'laobing_body',
          title: '躯体耐力测试',
          desc: '背着标准负重跑完训练路线，中途别把装备扔了。',
          reward: 360,
          parents: [],
          x: 0,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.laobing.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：完成负重耐力测试。'
        },
        {
          id: 'laobing_drill',
          title: '实弹校准',
          desc: '在靶场打出稳定弹着点，顺便记录这把枪的后坐力。',
          reward: 420,
          parents: [],
          x: 320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.laobing.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：完成实弹校准并记录后坐力。'
        }
      ]
    },
    {
      id: 'ata',
      name: 'ATA',
      color: '#b491f0',
      description: 'ATA 的主线任务线 · 当前只投放「初生」',
      hidden: false,
      nodes: [
        {
          id: 'ata_signal',
          title: '接入旧信号',
          desc: '在废弃中继站接入 ATA 的旧信道，确认还能收到来自设施深处的广播。',
          reward: 500,
          parents: [],
          x: -320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.ata.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：接入旧信道并确认广播。'
        },
        {
          id: 'ata_core',
          title: '取回设施数据',
          desc: '进入旧设施取回一块数据核心，不要接入未知终端。',
          reward: 650,
          parents: [],
          x: 0,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.ata.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：取回设施数据核心。'
        },
        {
          id: 'ata_truth',
          title: '继续深入',
          desc: '沿着 ATA 标记的路线深入封锁区，确认信号源是否仍然存在。',
          reward: 800,
          parents: [],
          x: 320,
          y: 20,
          hidden: true,
          objective: { type: 'none', count: 0, enemy: 'any', mode: 'add' },
          aiPrompt: '在 js/comms.js 的 NPCS.ata.tasks 中接入这条任务；作为独立起始任务，三条任务互不前置，奖励通过现有任务领取逻辑发放。 任务目标：深入封锁区确认信号源。'
        },
        {
          id: 'quest_mx6w5t52_1kio',
          title: '初生',
          desc: '在任意地图中击杀3个敌对单位。',
          reward: 100,
          parents: [],
          x: 20,
          y: 320,
          hidden: false,
          objective: { type: 'kill', count: 3, enemy: 'any', mode: 'add' },
          aiPrompt: ''
        }
      ]
    }
  ],
  contracts: {
    /* 每日委托已启用：每天从候选池中确定性抽取 3 条。 */
    enabled: true,
    daily: [
      {
        id: 'kills',
        title: '清剿协议',
        desc: '单局击杀 8 个敌人。',
        reward: 180,
        single: true,
        objective: { type: 'kills', count: 8, enemy: 'any', mode: 'best' }
      },
      {
        id: 'loot',
        title: '回收清单',
        desc: '单局拾取 5 件物资。',
        reward: 160,
        single: true,
        objective: { type: 'loot', count: 5, enemy: 'any', mode: 'best' }
      },
      {
        id: 'haul',
        title: '满载而归',
        desc: '单次撤离带出价值 500 NB 的物资。',
        reward: 220,
        single: true,
        objective: { type: 'haul', count: 500, enemy: 'any', mode: 'best' }
      },
      {
        id: 'data',
        title: '数据采掘',
        desc: '累计分解 800 NB 的物资。',
        reward: 200,
        single: false,
        objective: { type: 'dismantle', count: 800, enemy: 'any', mode: 'add' }
      },
      {
        id: 'spitter',
        title: '抑制喷吐体',
        desc: '累计击杀 5 只喷吐僵尸。',
        reward: 240,
        single: false,
        objective: { type: 'spitter', count: 5, enemy: 'spitter', mode: 'add' }
      },
      {
        id: 'extract',
        title: '活着回来',
        desc: '成功撤离 1 次。',
        reward: 200,
        single: false,
        objective: { type: 'extract', count: 1, enemy: 'any', mode: 'add' }
      }
    ]
  }
};
