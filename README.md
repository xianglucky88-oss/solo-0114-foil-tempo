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

## 验证

```sh
npm run workflow -- all
```

该命令以随仓样例核对当前领域工作流。完整测试套件暂缓。

## 主动交锋课（可选课程层）

`src/course/` 在不改动原赛制的前提下实现消极停表门槛（允许交锋距离 D × 连续观望拍数 K）、
两人独立观望计数、初犯警告/单方再犯送分/双方同拍再犯不送分、教练招式与剑线限制（强制留
整备）、确定性两拍 minimax 陪练，以及 `version:2` 课目录像重演；旧 `version:1` 录像照旧。

```sh
npm test                 # 课程规则与重演一致性测试（23 项）
npm run course:audit     # 审计 course-data/{public,sealed} 真实材料槽
npm run course:calibrate # 公开校对选型 + 封存留验一次性复核，写 course-decision.json
npm run course:synthetic # 合成自检语料端到端验证（非真实选型）
```

题面所述公开标注录像与封存留验组在本交付环境中未提供，故正式决策为
`insufficient-materials`：**课程门槛不启用，沿用原赛制**；材料 schema、指标口径、
选型/留验规则与完整结论见 `COURSE_REPORT.md` 与 `course-data/README.md`。
页面勾选「启用课程门槛」即可在材料/门槛确定后进入课程模式（默认关闭，原页面行为不变）。
