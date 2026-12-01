'use strict';

/* ============================================================
   内置当前科技树（由 r2d_techtree/techdesign-20261201-1052.json 生成）
   - 所有数据 / 元素消耗为 0
   - 新躯体树效果已绑定；先锋盾默认可用，外骨骼需科技解锁
   - 轨道步枪 / 压制重机枪 1 个芯片槽，电弧枪 2 个
   ============================================================ */

const BUILTIN_TECH_DESIGN = {
  "schema": "eofata3d.techdesign",
  "version": 1,
  "revision": "20261201-1052",
  "name": "EOFATA 科技树设计稿",
  "runtime": {
    "unimplemented": "hide"
  },
  "generatedFrom": "techdesign-20261201-1052.json",
  "generatedAt": "2026-12-01T03:27:33.229Z",
  "trees": [
    {
      "id": "acoustic",
      "name": "声学",
      "kind": "weapon",
      "color": "#ffb648",
      "masteryId": "acoustic",
      "xpMul": 1.15,
      "maxLevel": 20,
      "description": "声学武器科技树",
      "nodes": [
        {
          "id": "wclass:acoustic",
          "kind": "origin",
          "name": "声学系",
          "kicker": "CLASS ORIGIN",
          "desc": "五类武器科技分支原点",
          "parents": [],
          "x": 0,
          "y": 20,
          "initial": true,
          "color": "#ffb648",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "wroot:0",
          "kind": "weapon",
          "name": "共振霰弹",
          "kicker": "WEAPON BRANCH",
          "desc": "已激活 · 可在制造台制造",
          "parents": [
            "wclass:acoustic"
          ],
          "x": 0,
          "y": 154,
          "initial": true,
          "color": "#ffb648",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 0,
          "branchId": "",
          "chipSlots": 3
        },
        {
          "id": "w0s1",
          "kind": "tech",
          "name": "校准 · 弹道校准",
          "kicker": "STAGE I",
          "desc": "伤害 +6%",
          "parents": [
            "wroot:0"
          ],
          "x": -42,
          "y": 286,
          "initial": false,
          "color": "#ffb648",
          "reqLevel": 3,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 0,
          "branchId": "",
          "classId": "acoustic"
        },
        {
          "id": "w0s2",
          "kind": "tech",
          "name": "循环 · 循环加速",
          "kicker": "STAGE II",
          "desc": "射速 +8%",
          "parents": [
            "w0s1"
          ],
          "x": 42,
          "y": 408,
          "initial": false,
          "color": "#ffb648",
          "reqLevel": 6,
          "stage": 2,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "rate",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 0,
          "branchId": "",
          "classId": "acoustic"
        },
        {
          "id": "w0s3",
          "kind": "tech",
          "name": "供弹 · 供弹优化",
          "kicker": "STAGE III",
          "desc": "换弹时间 -10%",
          "parents": [
            "w0s2"
          ],
          "x": -42,
          "y": 530,
          "initial": false,
          "color": "#ffb648",
          "reqLevel": 9,
          "stage": 3,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "reload",
              "value": 0.1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 0,
          "branchId": "",
          "classId": "acoustic"
        },
        {
          "id": "w0s4",
          "kind": "tech",
          "name": "专精 · 体系专精",
          "kicker": "STAGE IV",
          "desc": "声域范围 +12%",
          "parents": [
            "w0s3"
          ],
          "x": 42,
          "y": 652,
          "initial": false,
          "color": "#ffb648",
          "reqLevel": 12,
          "stage": 4,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "coneRange",
              "value": 0.12,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 0,
          "branchId": "",
          "classId": "acoustic"
        }
      ],
      "todoCount": 0
    },
    {
      "id": "optical",
      "name": "光学",
      "kind": "weapon",
      "color": "#9fe6ff",
      "masteryId": "optical",
      "xpMul": 1,
      "maxLevel": 20,
      "description": "光学武器科技树",
      "nodes": [
        {
          "id": "wclass:optical",
          "kind": "origin",
          "name": "光学系",
          "kicker": "CLASS ORIGIN",
          "desc": "五类武器科技分支原点",
          "parents": [],
          "x": 0,
          "y": 20,
          "initial": true,
          "color": "#9fe6ff",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "wroot:1",
          "kind": "weapon",
          "name": "棱镜激光",
          "kicker": "WEAPON BRANCH",
          "desc": "已激活 · 可在制造台制造",
          "parents": [
            "wclass:optical"
          ],
          "x": 0,
          "y": 154,
          "initial": true,
          "color": "#9fe6ff",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 1,
          "branchId": "",
          "chipSlots": 3
        },
        {
          "id": "w1s1",
          "kind": "tech",
          "name": "校准 · 弹道校准",
          "kicker": "STAGE I",
          "desc": "伤害 +6%",
          "parents": [
            "wroot:1"
          ],
          "x": -42,
          "y": 286,
          "initial": false,
          "color": "#9fe6ff",
          "reqLevel": 3,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 1,
          "branchId": "",
          "classId": "optical"
        },
        {
          "id": "w1s2",
          "kind": "tech",
          "name": "循环 · 循环加速",
          "kicker": "STAGE II",
          "desc": "射速 +8%",
          "parents": [
            "w1s1"
          ],
          "x": 42,
          "y": 408,
          "initial": false,
          "color": "#9fe6ff",
          "reqLevel": 6,
          "stage": 2,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "rate",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 1,
          "branchId": "",
          "classId": "optical"
        },
        {
          "id": "w1s3",
          "kind": "tech",
          "name": "供弹 · 供弹优化",
          "kicker": "STAGE III",
          "desc": "换弹时间 -10%",
          "parents": [
            "w1s2"
          ],
          "x": -42,
          "y": 530,
          "initial": false,
          "color": "#9fe6ff",
          "reqLevel": 9,
          "stage": 3,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "reload",
              "value": 0.1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 1,
          "branchId": "",
          "classId": "optical"
        },
        {
          "id": "w1s4",
          "kind": "tech",
          "name": "专精 · 体系专精",
          "kicker": "STAGE IV",
          "desc": "激光反射次数 +1",
          "parents": [
            "w1s3"
          ],
          "x": 42,
          "y": 652,
          "initial": false,
          "color": "#9fe6ff",
          "reqLevel": 12,
          "stage": 4,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "bounce",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 1,
          "branchId": "",
          "classId": "optical"
        }
      ],
      "todoCount": 0
    },
    {
      "id": "thermal",
      "name": "热学",
      "kind": "weapon",
      "color": "#ff7043",
      "masteryId": "thermal",
      "xpMul": 1.05,
      "maxLevel": 20,
      "description": "热学武器科技树",
      "nodes": [
        {
          "id": "wclass:thermal",
          "kind": "origin",
          "name": "热学系",
          "kicker": "CLASS ORIGIN",
          "desc": "五类武器科技分支原点",
          "parents": [],
          "x": 0,
          "y": 20,
          "initial": true,
          "color": "#ff7043",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "wroot:2",
          "kind": "weapon",
          "name": "辐射投射器",
          "kicker": "WEAPON BRANCH",
          "desc": "已激活 · 可在制造台制造",
          "parents": [
            "wclass:thermal"
          ],
          "x": 0,
          "y": 154,
          "initial": true,
          "color": "#ff7043",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 2,
          "branchId": "",
          "chipSlots": 3
        },
        {
          "id": "w2s1",
          "kind": "tech",
          "name": "校准 · 弹道校准",
          "kicker": "STAGE I",
          "desc": "伤害 +6%",
          "parents": [
            "wroot:2"
          ],
          "x": -42,
          "y": 286,
          "initial": false,
          "color": "#ff7043",
          "reqLevel": 3,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 2,
          "branchId": "",
          "classId": "thermal"
        },
        {
          "id": "w2s2",
          "kind": "tech",
          "name": "循环 · 循环加速",
          "kicker": "STAGE II",
          "desc": "射速 +8%",
          "parents": [
            "w2s1"
          ],
          "x": 42,
          "y": 408,
          "initial": false,
          "color": "#ff7043",
          "reqLevel": 6,
          "stage": 2,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "rate",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 2,
          "branchId": "",
          "classId": "thermal"
        },
        {
          "id": "w2s3",
          "kind": "tech",
          "name": "供弹 · 供弹优化",
          "kicker": "STAGE III",
          "desc": "换弹时间 -10%",
          "parents": [
            "w2s2"
          ],
          "x": -42,
          "y": 530,
          "initial": false,
          "color": "#ff7043",
          "reqLevel": 9,
          "stage": 3,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "reload",
              "value": 0.1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 2,
          "branchId": "",
          "classId": "thermal"
        },
        {
          "id": "w2s4",
          "kind": "tech",
          "name": "专精 · 体系专精",
          "kicker": "STAGE IV",
          "desc": "燃烧区域半径 +15%",
          "parents": [
            "w2s3"
          ],
          "x": 42,
          "y": 652,
          "initial": false,
          "color": "#ff7043",
          "reqLevel": 12,
          "stage": 4,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "zoneR",
              "value": 0.15,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 2,
          "branchId": "",
          "classId": "thermal"
        }
      ],
      "todoCount": 0
    },
    {
      "id": "kinetic",
      "name": "力学",
      "kind": "weapon",
      "color": "#e8e8e8",
      "masteryId": "kinetic",
      "xpMul": 0.95,
      "maxLevel": 20,
      "description": "力学武器科技树",
      "nodes": [
        {
          "id": "wclass:kinetic",
          "kind": "origin",
          "name": "力学系",
          "kicker": "CLASS ORIGIN",
          "desc": "五类武器科技分支原点",
          "parents": [],
          "x": 0,
          "y": 20,
          "initial": true,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "wroot:3",
          "kind": "weapon",
          "name": "轨道步枪",
          "kicker": "WEAPON BRANCH",
          "desc": "已激活 · 可在制造台制造",
          "parents": [
            "wclass:kinetic"
          ],
          "x": -140,
          "y": 160,
          "initial": true,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "改为初始只有一个插槽",
          "aiHint": "",
          "weaponId": 3,
          "branchId": "",
          "chipSlots": 1
        },
        {
          "id": "wroot:5",
          "kind": "weapon",
          "name": "压制重机枪",
          "kicker": "WEAPON BRANCH",
          "desc": "已激活 · 可在制造台制造",
          "parents": [
            "wclass:kinetic"
          ],
          "x": 460,
          "y": 140,
          "initial": true,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "改为初始只有1个插槽",
          "aiHint": "",
          "weaponId": 5,
          "branchId": "",
          "chipSlots": 1
        },
        {
          "id": "kinetic_nmx400wdr",
          "kind": "tech",
          "name": "校准 · 枪管校准",
          "kicker": "STAGE ?",
          "desc": "修正轨道加速器的出膛偏差，提高单发伤害。",
          "parents": [
            "wroot:3"
          ],
          "x": -140,
          "y": 320,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.05,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx401g23",
          "kind": "tech",
          "name": "循环 · 快速复进",
          "kicker": "STAGE I",
          "desc": "缩短轨道复位时间，提高射击速度。",
          "parents": [
            "kinetic_nmx400wdr"
          ],
          "x": -140,
          "y": 480,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "rate",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx401tmn",
          "kind": "tech",
          "name": "供弹 · 备弹扩容",
          "kicker": "STAGE I",
          "desc": "增加可携带的备用弹夹数量。",
          "parents": [
            "kinetic_nmx401g23"
          ],
          "x": -140,
          "y": 640,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "spare",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "是武器子弹后面的那个数字，默认为2，增加到3",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx403xkw",
          "kind": "tech",
          "name": "稳定 · 枪口制退",
          "kicker": "STAGE ?",
          "desc": "抑制连射时的枪口上跳。",
          "parents": [
            "wroot:3"
          ],
          "x": -460,
          "y": 320,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "recoil",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx404bir",
          "kind": "tech",
          "name": "维护 · 快速换弹",
          "kicker": "STAGE I",
          "desc": "优化弹夹卡榫，缩短换弹时间。",
          "parents": [
            "kinetic_nmx403xkw"
          ],
          "x": -460,
          "y": 480,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "reload",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx4067nr",
          "kind": "tech",
          "name": "弹药 · 高密度弹芯",
          "kicker": "STAGE II",
          "desc": "使用高密度合金弹芯，提高伤害。",
          "parents": [
            "kinetic_nmx401tmn"
          ],
          "x": -140,
          "y": 800,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx406r86",
          "kind": "tech",
          "name": "穿透 · 复合弹头",
          "kicker": "STAGE III",
          "desc": "复合弹头可额外穿透一个目标。",
          "parents": [
            "kinetic_nmx4067nr"
          ],
          "x": -140,
          "y": 1120,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "pierce",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx4072p4",
          "kind": "tech",
          "name": "穿透 · 二级穿透",
          "kicker": "STAGE IV",
          "desc": "进一步优化弹头结构，再穿透一个目标。",
          "parents": [
            "kinetic_nmx406r86"
          ],
          "x": -140,
          "y": 1340,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "pierce",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx407u76",
          "kind": "tech",
          "name": "弹匣 · 扩容弹匣",
          "kicker": "STAGE III",
          "desc": "增加弹夹容量。",
          "parents": [
            "kinetic_nmx4067nr"
          ],
          "x": -460,
          "y": 1120,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "mag",
              "value": 0.1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx408v0u",
          "kind": "tech",
          "name": "循环 · 过载复进",
          "kicker": "STAGE II",
          "desc": "提高轨道过载频率，提升射速。",
          "parents": [
            "kinetic_nmx401tmn"
          ],
          "x": -460,
          "y": 800,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "rate",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40955e",
          "kind": "tech",
          "name": "瞄准 · 稳定枪身",
          "kicker": "STAGE II",
          "desc": "降低连续射击的后坐力。",
          "parents": [
            "kinetic_nmx401tmn"
          ],
          "x": 180,
          "y": 800,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "recoil",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx409udr",
          "kind": "tech",
          "name": "弹药 · 穿甲涂层",
          "kicker": "STAGE III",
          "desc": "弹芯表面涂层提高对装甲目标的伤害。",
          "parents": [
            "kinetic_nmx40955e"
          ],
          "x": 180,
          "y": 1120,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40ak85",
          "kind": "tech",
          "name": "专精 · 轨道专精",
          "kicker": "STAGE ?",
          "desc": "轨道步枪专属调校，同时提高伤害与穿透。",
          "parents": [
            "kinetic_nmx409udr"
          ],
          "x": 180,
          "y": 1340,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.08,
              "custom": false
            },
            {
              "key": "pierce",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40ef0m",
          "kind": "tech",
          "name": "供弹 · 弹链扩容",
          "kicker": "STAGE I",
          "desc": "加长弹链，提高弹夹容量。",
          "parents": [
            "wroot:5"
          ],
          "x": 780,
          "y": 320,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "mag",
              "value": 0.1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40etw2",
          "kind": "tech",
          "name": "稳定 · 重型枪架",
          "kicker": "STAGE ?",
          "desc": "重型枪架显著降低后坐力。",
          "parents": [
            "wroot:5"
          ],
          "x": 460,
          "y": 320,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "recoil",
              "value": 0.1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40g92l",
          "kind": "tech",
          "name": "循环 · 高速供弹",
          "kicker": "STAGE I",
          "desc": "提高供弹机转速，提升射速。",
          "parents": [
            "kinetic_nmx40etw2"
          ],
          "x": 460,
          "y": 480,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "rate",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40i1t9",
          "kind": "tech",
          "name": "维护 · 快换枪管",
          "kicker": "STAGE ?",
          "desc": "缩短枪管更换与换弹时间。",
          "parents": [
            "kinetic_nmx40g92l"
          ],
          "x": 460,
          "y": 800,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "reload",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40ic4g",
          "kind": "tech",
          "name": "弹药 · 重型弹头",
          "kicker": "STAGE ?",
          "desc": "重型弹头提高单发伤害。",
          "parents": [
            "kinetic_nmx40i1t9"
          ],
          "x": 460,
          "y": 960,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40iyfg",
          "kind": "tech",
          "name": "供弹 · 双弹链",
          "kicker": "STAGE III",
          "desc": "增加可携带的备用弹夹数量。",
          "parents": [
            "kinetic_nmx40ic4g"
          ],
          "x": 460,
          "y": 1120,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "spare",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40j82a",
          "kind": "tech",
          "name": "穿透 · 压制穿透",
          "kicker": "STAGE ?",
          "desc": "压制弹可额外穿透一个目标。",
          "parents": [
            "kinetic_nmx40ic4g"
          ],
          "x": 760,
          "y": 1120,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "pierce",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "kinetic_nmx40jhbb",
          "kind": "tech",
          "name": "专精 · 压制专精",
          "kicker": "STAGE ?",
          "desc": "重机枪专属调校，同时提高伤害与射速。",
          "parents": [
            "kinetic_nmx40iyfg"
          ],
          "x": 460,
          "y": 1340,
          "initial": false,
          "color": "#e8e8e8",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.08,
              "custom": false
            },
            {
              "key": "rate",
              "value": 0.05,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        }
      ],
      "todoCount": 0
    },
    {
      "id": "voltaic",
      "name": "电学",
      "kind": "weapon",
      "color": "#b28cff",
      "masteryId": "voltaic",
      "xpMul": 1.1,
      "maxLevel": 20,
      "description": "电学武器科技树",
      "nodes": [
        {
          "id": "wclass:voltaic",
          "kind": "origin",
          "name": "电学系",
          "kicker": "CLASS ORIGIN",
          "desc": "五类武器科技分支原点",
          "parents": [],
          "x": 0,
          "y": 20,
          "initial": true,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "wroot:4",
          "kind": "weapon",
          "name": "电弧枪",
          "kicker": "WEAPON BRANCH",
          "desc": "已激活 · 可在制造台制造\n改为初始只有两个插槽",
          "parents": [
            "wclass:voltaic"
          ],
          "x": 0,
          "y": 154,
          "initial": true,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": 4,
          "branchId": "",
          "chipSlots": 2
        },
        {
          "id": "voltaic_nmx40lt2e",
          "kind": "tech",
          "name": "导线 · 超导线圈",
          "kicker": "STAGE I",
          "desc": "降低电弧传输损耗，提高伤害。",
          "parents": [
            "wroot:4"
          ],
          "x": 0,
          "y": 340,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.05,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40m18v",
          "kind": "tech",
          "name": "循环 · 快速充能",
          "kicker": "STAGE I",
          "desc": "缩短电容充能间隔，提高射速。",
          "parents": [
            "wroot:4"
          ],
          "x": -240,
          "y": 340,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "rate",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40mdgv",
          "kind": "tech",
          "name": "并联 · 双路电容",
          "kicker": "STAGE I",
          "desc": "双路放电可多连锁一个目标。",
          "parents": [
            "voltaic_nmx40lt2e",
            "voltaic_nmx40m18v"
          ],
          "x": 0,
          "y": 560,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "chain",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40mtrm",
          "kind": "tech",
          "name": "传导 · 电弧聚焦",
          "kicker": "STAGE II",
          "desc": "聚焦电弧能量，提高伤害。",
          "parents": [
            "voltaic_nmx40mdgv"
          ],
          "x": 0,
          "y": 720,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40nr77",
          "kind": "tech",
          "name": "稳定 · 绝缘握把",
          "kicker": "STAGE II",
          "desc": "绝缘握把降低放电后坐力。",
          "parents": [
            "wroot:4"
          ],
          "x": -240,
          "y": 720,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "recoil",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40o8y5",
          "kind": "tech",
          "name": "供弹 · 电容扩容",
          "kicker": "STAGE II",
          "desc": "增加电容储量，提高弹夹容量。",
          "parents": [
            "wroot:4"
          ],
          "x": 240,
          "y": 720,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "mag",
              "value": 0.1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40p184",
          "kind": "tech",
          "name": "连锁 · 跃迁电弧",
          "kicker": "STAGE II",
          "desc": "电弧可额外连锁一个目标。",
          "parents": [
            "voltaic_nmx40mtrm",
            "voltaic_nmx40nr77"
          ],
          "x": 0,
          "y": 900,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "chain",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40pej0",
          "kind": "tech",
          "name": "传导 · 高压击穿",
          "kicker": "STAGE III",
          "desc": "提高放电电压，增加伤害。",
          "parents": [
            "voltaic_nmx40p184"
          ],
          "x": 0,
          "y": 1080,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40pxwd",
          "kind": "tech",
          "name": "维护 · 快速放电",
          "kicker": "STAGE III",
          "desc": "优化电容泄放流程，缩短换弹时间。",
          "parents": [
            "voltaic_nmx40p184"
          ],
          "x": -240,
          "y": 1080,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "reload",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40q775",
          "kind": "tech",
          "name": "循环 · 脉冲充能",
          "kicker": "STAGE III",
          "desc": "脉冲式充能提高射速。",
          "parents": [
            "voltaic_nmx40o8y5",
            "voltaic_nmx40p184"
          ],
          "x": 240,
          "y": 1080,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "rate",
              "value": 0.06,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40qgce",
          "kind": "tech",
          "name": "连锁 · 链式反应",
          "kicker": "STAGE III",
          "desc": "再增加一个电弧连锁目标。",
          "parents": [
            "voltaic_nmx40pej0"
          ],
          "x": 0,
          "y": 1260,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "chain",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "voltaic_nmx40qq68",
          "kind": "tech",
          "name": "专精 · 电弧专精",
          "kicker": "STAGE IV",
          "desc": "电弧枪专属调校，同时提高伤害与连锁。",
          "parents": [
            "voltaic_nmx40qgce"
          ],
          "x": 0,
          "y": 1440,
          "initial": false,
          "color": "#b28cff",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dmg",
              "value": 0.08,
              "custom": false
            },
            {
              "key": "chain",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        }
      ],
      "todoCount": 0
    },
    {
      "id": "body",
      "name": "躯体",
      "kind": "body",
      "color": "#f0b04c",
      "masteryId": "body",
      "xpMul": 1,
      "maxLevel": 30,
      "description": "躯体打印机科技树",
      "nodes": [
        {
          "id": "body:root",
          "kind": "origin",
          "name": "躯体",
          "kicker": "BODY ORIGIN",
          "desc": "生体打印协议原点",
          "parents": [],
          "x": 0,
          "y": 20,
          "initial": true,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 0,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [],
          "implOverride": "",
          "implNote": "",
          "aiHint": "",
          "weaponId": null,
          "branchId": ""
        },
        {
          "id": "body_nmx439jt1",
          "kind": "tech",
          "name": "先锋盾",
          "kicker": "STAGE I",
          "desc": "先锋盾默认可用；该节点开启后续强化，插槽初始为 0。",
          "parents": [
            "body:root"
          ],
          "x": 480,
          "y": 220,
          "initial": true,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "vanguardUnlock",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43a52b",
          "kind": "tech",
          "name": "血量上限+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx439jt1"
          ],
          "x": -240,
          "y": 380,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "hp",
              "value": 15,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43ahm8",
          "kind": "tech",
          "name": "耐力+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx439jt1"
          ],
          "x": 0,
          "y": 380,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "stamMax",
              "value": 10,
              "custom": false
            },
            {
              "key": "stamRegen",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "耐力指的是耐力上限和耐力恢复速度",
          "aiHint": ""
        },
        {
          "id": "body_nmx43b9ee",
          "kind": "tech",
          "name": "移动速度+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx439jt1"
          ],
          "x": 240,
          "y": 380,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "move",
              "value": 0.02,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43bhlc",
          "kind": "tech",
          "name": "先锋盾上限+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx439jt1"
          ],
          "x": 480,
          "y": 380,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "shield",
              "value": 20,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43c0g8",
          "kind": "tech",
          "name": "血量恢复速度+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43a52b"
          ],
          "x": -240,
          "y": 540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "healSpeed",
              "value": 0.2,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43c595",
          "kind": "tech",
          "name": "血量恢复消耗-",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43a52b"
          ],
          "x": -480,
          "y": 540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "healCost",
              "value": 0.15,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43cm60",
          "kind": "tech",
          "name": "背包容量+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43ahm8"
          ],
          "x": 0,
          "y": 540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "invRow",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43cuk8",
          "kind": "tech",
          "name": "搜刮速度+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43ahm8"
          ],
          "x": 240,
          "y": 540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "lootSpeed",
              "value": 0.2,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43d4wp",
          "kind": "tech",
          "name": "先锋盾恢复速度+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43bhlc"
          ],
          "x": 480,
          "y": 540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "shieldRegen",
              "value": 0.2,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43da7j",
          "kind": "tech",
          "name": "先锋盾免伤+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43bhlc"
          ],
          "x": 720,
          "y": 540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "shieldDr",
              "value": 0.04,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43dpnn",
          "kind": "tech",
          "name": "道具冷却",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43c0g8"
          ],
          "x": -240,
          "y": 700,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "gadgetCd",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43e0nh",
          "kind": "tech",
          "name": "背包容量+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43cm60"
          ],
          "x": 0,
          "y": 700,
          "initial": true,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "invRow",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43ei8i",
          "kind": "tech",
          "name": "分解速度+",
          "kicker": "STAGE I",
          "desc": "",
          "parents": [
            "body_nmx43cuk8"
          ],
          "x": 240,
          "y": 700,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "dismantleSpeed",
              "value": 0.2,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43fufd",
          "kind": "tech",
          "name": "血量恢复速度+",
          "kicker": "STAGE II",
          "desc": "",
          "parents": [
            "body_nmx43dpnn"
          ],
          "x": -240,
          "y": 860,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "healSpeed",
              "value": 0.2,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43gh5i",
          "kind": "tech",
          "name": "耐力+",
          "kicker": "STAGE II",
          "desc": "",
          "parents": [
            "body_nmx43e0nh"
          ],
          "x": 0,
          "y": 860,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "stamMax",
              "value": 10,
              "custom": false
            },
            {
              "key": "stamRegen",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43gqcn",
          "kind": "tech",
          "name": "道具冷却",
          "kicker": "STAGE II",
          "desc": "",
          "parents": [
            "body:root"
          ],
          "x": -480,
          "y": 860,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "gadgetCd",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43h5m1",
          "kind": "tech",
          "name": "先锋盾恢复速度+",
          "kicker": "STAGE II",
          "desc": "",
          "parents": [
            "body_nmx43d4wp",
            "body_nmx43da7j"
          ],
          "x": 480,
          "y": 860,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "shieldRegen",
              "value": 0.2,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43hl4n",
          "kind": "tech",
          "name": "先锋盾插槽+1",
          "kicker": "STAGE II",
          "desc": "",
          "parents": [
            "body:root"
          ],
          "x": 720,
          "y": 860,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "shieldSlot",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43i82q",
          "kind": "tech",
          "name": "换弹速度+",
          "kicker": "STAGE II",
          "desc": "",
          "parents": [
            "body_nmx43gh5i"
          ],
          "x": 0,
          "y": 1020,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "reload",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43ifon",
          "kind": "tech",
          "name": "移动速度+",
          "kicker": "STAGE II",
          "desc": "",
          "parents": [
            "body_nmx43fufd",
            "body_nmx43gqcn"
          ],
          "x": -240,
          "y": 1020,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "move",
              "value": 0.03,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43jyww",
          "kind": "tech",
          "name": "外骨骼",
          "kicker": "STAGE III",
          "desc": "解锁外骨骼，初始插槽为1",
          "parents": [
            "body_nmx43ifon",
            "body_nmx43kqjr"
          ],
          "x": 480,
          "y": 1220,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "exoUnlock",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43kqjr",
          "kind": "tech",
          "name": "背包容量+",
          "kicker": "STAGE II",
          "desc": "",
          "parents": [
            "body_nmx43h5m1"
          ],
          "x": 480,
          "y": 1020,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "invRow",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43lglj",
          "kind": "tech",
          "name": "血量上限+",
          "kicker": "STAGE III",
          "desc": "",
          "parents": [
            "body:root"
          ],
          "x": -480,
          "y": 1220,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "hp",
              "value": 15,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43ltzb",
          "kind": "tech",
          "name": "移动速度+",
          "kicker": "STAGE III",
          "desc": "",
          "parents": [
            "body:root"
          ],
          "x": -240,
          "y": 1220,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "move",
              "value": 0.02,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43mb39",
          "kind": "tech",
          "name": "背包容量+",
          "kicker": "STAGE III",
          "desc": "",
          "parents": [
            "body:root"
          ],
          "x": 0,
          "y": 1220,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "invRow",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43mwy2",
          "kind": "tech",
          "name": "外骨骼免伤+",
          "kicker": "STAGE III",
          "desc": "",
          "parents": [
            "body_nmx43jyww"
          ],
          "x": 240,
          "y": 1380,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "exoDr",
              "value": 0.04,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43n2x7",
          "kind": "tech",
          "name": "外骨骼上限+",
          "kicker": "STAGE III",
          "desc": "",
          "parents": [
            "body_nmx43jyww"
          ],
          "x": 480,
          "y": 1380,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "exoMax",
              "value": 30,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43ne9i",
          "kind": "tech",
          "name": "外骨骼插槽+1",
          "kicker": "STAGE IV",
          "desc": "",
          "parents": [
            "body_nmx43mwy2"
          ],
          "x": 240,
          "y": 1540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "exoSlot",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43nsx4",
          "kind": "tech",
          "name": "搜刮速度+",
          "kicker": "STAGE IV",
          "desc": "",
          "parents": [
            "body_nmx43mb39"
          ],
          "x": 0,
          "y": 1540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "lootSpeed",
              "value": 0.2,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43o2zx",
          "kind": "tech",
          "name": "耐力+",
          "kicker": "STAGE III",
          "desc": "",
          "parents": [
            "body_nmx43lglj"
          ],
          "x": -480,
          "y": 1380,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "stamMax",
              "value": 10,
              "custom": false
            },
            {
              "key": "stamRegen",
              "value": 0.08,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43o82z",
          "kind": "tech",
          "name": "背包容量+",
          "kicker": "STAGE III",
          "desc": "",
          "parents": [
            "body_nmx43ltzb"
          ],
          "x": -240,
          "y": 1380,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "invRow",
              "value": 1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        },
        {
          "id": "body_nmx43of63",
          "kind": "tech",
          "name": "道具冷却-",
          "kicker": "STAGE IV",
          "desc": "",
          "parents": [
            "body_nmx43o2zx",
            "body_nmx43o82z"
          ],
          "x": -240,
          "y": 1540,
          "initial": false,
          "color": "#f0b04c",
          "reqLevel": 0,
          "stage": 1,
          "maxStage": 4,
          "cost": {
            "data": 0,
            "elements": {}
          },
          "effects": [
            {
              "key": "gadgetCd",
              "value": 0.1,
              "custom": false
            }
          ],
          "implOverride": "",
          "implNote": "",
          "aiHint": ""
        }
      ],
      "todoCount": 33
    }
  ]
};
