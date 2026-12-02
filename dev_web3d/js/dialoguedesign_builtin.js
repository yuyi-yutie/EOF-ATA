'use strict';

/* ============================================================
   EOFATA 内置对话设计稿（简化版）
   - 五位联系人 + ATA 大厅独立对话页
   - 一个节点 = 一轮对话
   - lines：NPC 台词变体，运行时随机一句
   - options：玩家选项
     · reactions：NPC 反应变体，运行时随机一条
     · next：'back' 返回当前选项 / 'end' 结束 / 其他节点 ID
   ============================================================ */

const DIALOGUE_DESIGN_BUILTIN = {
  schema: 'eofata3d.dialoguedesign',
  version: 2,
  revision: '20261203-dialog2',
  name: 'EOFATA 对话设计稿',
  runtime: { attachTo: 'comms+dialogue' },
  generatedFrom: 'dialoguedesign_builtin',
  characters: [
    {
      id: 'dicai',
      name: '地才',
      role: '芯片发明家',
      mark: '才',
      color: '#f0b04c',
      nodes: [
        {
          id: 'dicai_start',
          title: '地才 · 开场',
          x: 0,
          y: 20,
          lines: [
            '信号接通了。你来得正好，我手上的芯片刚烧过一次。',
            '又是你？先别碰桌上那枚芯片，它还在自检。'
          ],
          options: [
            {
              id: 'dicai_o1',
              text: '最近在忙什么？',
              reactions: [
                '在给一枚旧芯片重新烧录固件。它现在会自己重启，算是会思考了。',
                '在改一台会自己走路的发电机。现在它只会走路，不会发电。'
              ],
              next: 'back'
            },
            {
              id: 'dicai_o2',
              text: '有活给我吗？',
              reactions: [
                '左边任务栏。芯片、核心、校准，能接就接，别把针脚弄弯。',
                '有。先去废弃机械臂上拆一枚芯片回来，别把关节砸变形。'
              ],
              next: 'back'
            },
            {
              id: 'dicai_o3',
              text: '你的发明靠谱吗？',
              reactions: [
                '当然靠谱。上次失败是因为它自己不同意测试方案。',
                '靠谱。至少这次炸的时候，碎片没飞出屋子。'
              ],
              next: 'back'
            },
            {
              id: 'dicai_exit',
              text: '先走了。',
              reactions: [],
              next: 'end'
            }
          ]
        }
      ]
    },
    {
      id: 'lunzi',
      name: '轮子',
      role: '拾荒者',
      mark: '轮',
      color: '#6fd8ef',
      nodes: [
        {
          id: 'lunzi_start',
          title: '轮子 · 开场',
          x: 0,
          y: 20,
          lines: [
            '喂？联络台？这破频段终于有人接了。',
            '是我，轮子。今天没被清剿队追，算好消息。'
          ],
          options: [
            {
              id: 'lunzi_o1',
              text: '最近在哪发财？',
              reactions: [
                '发财谈不上，昨天捡到半箱子弹，今天就剩半盒了。',
                '西区旧商场。货不少，就是楼梯塌了一半。'
              ],
              next: 'back'
            },
            {
              id: 'lunzi_o2',
              text: '有活给我吗？',
              reactions: [
                '有。腿脚勤快的话，任务栏那几条都能接。',
                '任务栏。别嫌远，远的地方才没人跟你抢。'
              ],
              next: 'back'
            },
            {
              id: 'lunzi_o3',
              text: '清剿队最近很凶？',
              reactions: [
                '凶。看见黄色描边别犹豫，他们翻脸比翻箱还快。',
                '凶得很。听见整齐的脚步就先躲，别跟他们讲道理。'
              ],
              next: 'back'
            },
            {
              id: 'lunzi_exit',
              text: '先走了。',
              reactions: [],
              next: 'end'
            }
          ]
        }
      ]
    },
    {
      id: 'daoyou',
      name: '导游',
      role: '地图测绘员',
      mark: '导',
      color: '#5ad46a',
      nodes: [
        {
          id: 'daoyou_start',
          title: '导游 · 开场',
          x: 0,
          y: 20,
          lines: [
            '喂，能听到吗？我是导游，专带人走地图上没有的路。',
            '信号还行。你那边能看到旧信号塔吗？看到就说明没走错。'
          ],
          options: [
            {
              id: 'daoyou_o1',
              text: '这附近还有路吗？',
              reactions: [
                '有，只是地图上没画。断桥下面能绕，别踩积水。',
                '有。沿着旧铁轨走，第三根断杆右转，别进仓库。'
              ],
              next: 'back'
            },
            {
              id: 'daoyou_o2',
              text: '你为什么干这行？',
              reactions: [
                '以前跑运输，后来路都没了，我就改画路。',
                '总得有人记得路怎么走。不然大家都只能撞墙。'
              ],
              next: 'back'
            },
            {
              id: 'daoyou_o3',
              text: '有活给我吗？',
              reactions: [
                '任务栏。先去把边界走一遍，活着回来我再标下一段。',
                '任务栏。帮我核几个信标，别自己拆，坏了做记号就行。'
              ],
              next: 'back'
            },
            {
              id: 'daoyou_exit',
              text: '先走了。',
              reactions: [],
              next: 'end'
            }
          ]
        }
      ]
    },
    {
      id: 'laobing',
      name: '老兵',
      role: '退役教官',
      mark: '兵',
      color: '#e2604f',
      nodes: [
        {
          id: 'laobing_start',
          title: '老兵 · 开场',
          x: 0,
          y: 20,
          lines: [
            '联络台？我是老兵。枪还在，人也在，就是膝盖不太同意。',
            '来了。先把手上的枪放下，再谈别的。'
          ],
          options: [
            {
              id: 'laobing_o1',
              text: '你以前在哪支部队？',
              reactions: [
                '番号忘了，枪没忘。',
                '一支已经不在编制里的部队。名字不重要，活下来的人也不多。'
              ],
              next: 'back'
            },
            {
              id: 'laobing_o2',
              text: '我的枪最近不准。',
              reactions: [
                '先检查枪管和瞄具，再谈手抖。',
                '枪不准，先擦枪；人抖，就先练呼吸。'
              ],
              next: 'back'
            },
            {
              id: 'laobing_o3',
              text: '有活给我吗？',
              reactions: [
                '任务栏。枪和身体，至少练一样。',
                '有。拆枪、跑负重、打靶，挑一个。别偷懒。'
              ],
              next: 'back'
            },
            {
              id: 'laobing_exit',
              text: '先走了。',
              reactions: [],
              next: 'end'
            }
          ]
        }
      ]
    },
    {
      id: 'ata',
      name: 'ATA · 联络台',
      role: '主线联络员',
      mark: 'A',
      color: '#b491f0',
      nodes: [
        {
          id: 'ata_start',
          title: 'ATA · 联络台开场',
          x: 0,
          y: 20,
          lines: [
            '信道已建立。这里是 ATA，正在记录本次联络。',
            '你回来了。日志继续，从你离开的地方开始。'
          ],
          options: [
            {
              id: 'ata_o1',
              text: '你到底是谁？',
              reactions: [
                'ATA。记录、导航、回收，以及在你失联时替你保存最后一份日志。',
                '行动战术助理。名字是我自己起的，记录是别人逼我做的。'
              ],
              next: 'back'
            },
            {
              id: 'ata_o2',
              text: '主线该往哪走？',
              reactions: [
                '任务栏第一项。别跳步，设施不会因为你着急就开门。',
                '沿旧中继站往北。先接信号，再进设施，顺序不能反。'
              ],
              next: 'back'
            },
            {
              id: 'ata_o3',
              text: '为什么选中我？',
              reactions: [
                '因为你还能走到这里。这个理由暂时够用。',
                '因为你每次失联后都还会回来。记录需要这样的人。'
              ],
              next: 'back'
            },
            {
              id: 'ata_exit',
              text: '先结束联络。',
              reactions: [],
              next: 'end'
            }
          ]
        }
      ]
    },
    {
      id: 'ata_hall',
      name: 'ATA · 大厅',
      role: '大厅助理',
      mark: 'A',
      color: '#b491f0',
      nodes: [
        {
          id: 'ata_hall_start',
          title: 'ATA · 大厅开场',
          x: 0,
          y: 20,
          lines: [
            '欢迎回来，干员。大厅设备已上线，需要说明哪台装置？',
            '我在这里。需要我说明哪台装置？'
          ],
          options: [
            {
              id: 'ata_hall_o1',
              text: '这里是什么地方？',
              reactions: [
                '大厅。你脚下这块圆形屏幕就是我，四周的终端负责出击前的整备。',
                '这是行动大厅。军械库、打印机、仓库、制造台、联络台和传送台都在这。'
              ],
              next: 'back'
            },
            {
              id: 'ata_hall_o2',
              text: '我能做些什么？',
              reactions: [
                '走到装置前按 F，或者直接点提示条。配装、制造、接合约，最后从传送台出击。',
                '先配装，再制造补给，最后从传送台出击。别空手出门。'
              ],
              next: 'back'
            },
            {
              id: 'ata_hall_o3',
              text: '你是谁？',
              reactions: [
                'ATA，行动战术助理。名字是我自己起的——别笑。',
                'ATA。记录、导航、回收，顺便在你迷路时提醒你按 F。'
              ],
              next: 'back'
            },
            {
              id: 'ata_hall_exit',
              text: '先这样吧。',
              reactions: [],
              next: 'end'
            }
          ]
        }
      ]
    }
  ]
};
