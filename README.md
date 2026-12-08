# 剑道时机

训练者与自动对手在剑道上轮流选意图，同时结算剑线、距离和优先权，再按有效、无效与边线裁决计分及重放。

## 启动

使用 Node.js 22 或更新版本及现代浏览器。项目使用原生 HTML、CSS 和 JavaScript ES Modules，构建与运行无第三方依赖。

```sh
npm run build
npm start
```

打开 `http://127.0.0.1:4191`。端口可用 `PORT` 环境变量指定。

## 操作

选择剑线和动作。动作结算后在剑道、记分板和回合记录查看结果。可导入示例，从 JSON 录像重放整局。

录像 JSON 包含 `version: 1`、`config: {seed, ticks, goal}` 和 `moves: [{kind, line}]`。动作键和目标线由 `src/match/actions.js` 与 `src/match/options.js` 定义。

同一录像重放出相同位置、灯与终局结果。保存的 JSON 记录原始选择。

## 换端休息工单

`config.breaks` 可给出几次换端休息的现场停点约束：

```json
{
  "rests": [
    { "allowedTicks": [6, 8] },
    { "allowedRange": { "min": 18, "max": 20 } }
  ],
  "segment": { "min": 4, "max": 12 },
  "maxEndDifference": 8
}
```

- `rests` 按休息次序排列；每项的 `allowedTicks` 是该次休息允许的拍号，也可用 `{min, max}` 表示连续拍号范围。
- `segment` 约束首段、休息间各段和末段的连续交锋拍数。
- `maxEndDifference` 限制打满全场时，每名选手在两个物理端的交锋拍数差；缺省表示不限制。
- 开场会先用 `src/match/breaks.js` 的排程器确认存在完整方案；无解时 `initial` 直接报错。
- 比赛到允许停点并完成该拍裁决后，可选择“在当前停点休息并换端”。只有仍能排完剩余休息的停点可确认；若跳过当前拍会导致无解，下一次交锋会被生产入口拒绝，必须先休息。
- 休息中提交招式不推进比赛；点击继续时双方只换端一次，比分和体力仍按选手保存，旧进攻威胁与未用还击权清除，并从换端后的新端开剑位恢复。
- 录像可额外保存 `breaks: [{index, tick}]` 与可选 `activeBreak: {index, tick}`；重放会沿用已作出的休息决定并恢复到可继续状态。

换端领域检查可单独运行：

```sh
npm run workflow -- breaks
npm run workflow -- breakReplay
npm run workflow -- breakSettlement
```

## 验证

```sh
npm run workflow -- all
```

该命令以随仓样例核对当前领域工作流，包括原有交锋工作流和换端休息排程、录像沿用、停拍先裁决等检查。完整测试套件暂缓。
