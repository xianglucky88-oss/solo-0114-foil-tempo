# 剑道时机

训练者与自动对手在剑道上轮流选意图，同时结算剑线、距离和优先权，再按有效、无效与边线裁决计分及重放。

项目在普通花剑之外增加“夺币关”：在两开剑位中点的半格网点设置双向门线与一次性金币，把每拍拆成若干时格，按确定性的双人走法比较选择路径；门线开放、门费钱包、最小间距、首次拾币和镜像对称均由同一领域入口结算。

## 启动

使用 Node.js 22 或更新版本及现代浏览器。项目使用原生 HTML、CSS 和 JavaScript ES Modules，构建与运行无第三方依赖。

```sh
npm run build
npm start
```

打开 `http://127.0.0.1:4191`。端口可用 `PORT` 环境变量指定。

## 操作

选择关卡与剑线，再选择动作。普通赛沿用原有花剑流程；夺币关可设置每拍时格数、各门开放时格、赛时拍数、双方初始钱包、拾币目标和开局优先权。动作结算后在剑道、记分板和回合记录查看时格路径、门线、金币、灯分与累计夺币。

可导入示例，从 JSON 录像重放整局；“夺币演示”载入一个弓步抵达中点金币的确定性录像。保存的 JSON 记录原始选择，并包含复现路径所需的夺币配置。

## 录像格式

普通赛与旧录像保持：

```json
{ "version": 1, "config": { "seed": 73, "ticks": 36, "goal": 5 }, "moves": [{ "kind": "advance", "line": "high" }] }
```

夺币录像使用 `version: 2`，在 `config.coin` 中保存关卡参数：

```json
{
  "version": 2,
  "config": {
    "seed": 7, "ticks": 12, "goal": 5,
    "coin": {
      "cells": 4,
      "priority": 0,
      "wallets": [2, 2],
      "target": 1,
      "gates": [{ "id": "mid", "at": 7, "openCells": [1, 2, 3, 4] }],
      "coins": [{ "id": "gold", "at": 7 }]
    }
  },
  "moves": [{ "kind": "lunge", "line": "high" }]
}
```

`openCells` 从每拍第 1 个时格开始编号。录像重放会重新枚举并选择相同的合法时格走法，因此时格经过、拾币、跨门扣费、花剑灯分和最终胜负均可复现。

## 验证

```sh
npm test
npm run workflow -- all
npm run workflow -- coin
npm run workflow -- coinMirror
```

`npm test` 等价于 `npm run workflow -- all`，运行随仓样例与新增夺币检查，核对普通花剑工作流、夺币拾取/门费/同拍新币限制、录像重放和镜像一致性。完整测试套件暂缓。
