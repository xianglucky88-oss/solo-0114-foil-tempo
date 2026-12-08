# src/course — 主动交锋课规则层

本目录是题面「主动交锋课」的可选外层，**不修改 `src/match`、`src/official`、
`src/training` 的原赛制语义**。课程未启用时，页面与 `npm run workflow` 完全照旧；
`version: 1` 录像仍由 `src/training/transcript.js` 重演。

## 规则到实现的对应

| 题面规则 | 实现 |
|---|---|
| 在允许交锋距离 D 与连续观望拍数 K 中选门槛，校对+留验合限 | `calibrate.js`（网格选型 `selectThreshold`，留验一次性 `validateThreshold`，`decideCourseThreshold` 总决策）；CLI `tools/course-calibrate.js` |
| 观望分别计两人 | `watch.js` 的 `watchBeat(watch[2], ...)`，每方独立计数 |
| 拍末超距中断 | `observe.js` 取引擎 `last.distance`（拍末间距）；`watch.js` 中 `distance > D` 清两人（严格大于，d==D 属界内） |
| 距离内有真实触及机会的合法攻击也中断，被挡/对手退避落空也算 | `observe.js#hasRealTouchOpportunity`：格挡成立即机会；`d<=reach`；或回退对手退步增量后 `d-retreat<=reach` |
| 空挥不算主动 | 攻击但无机会 → `whiff` 分类，不中断，按观望拍累计 |
| 停表间隙不算主动 | 录像按拍结算，间隙无拍；任何停表后计数清零 |
| 拒招不推进观望 | `retreat` 分类为 `refusal`，计数保持不变（`watch.js`） |
| 灯和底线裁决优先 | `course-round.js` 先跑权威 `round()`；`last.halt` 为真时只清计数，不作消极裁决 |
| 任何停表清双方本轮观望 | 官方停表与课程消极停表都把 `watch=[0,0]` |
| 消极初犯警告；单方再犯送一分；双方同拍再犯不送分 | `passivity.js#resolveSanctions`（含混合同拍的保守处理：不构成单方再犯，不送分） |
| 终局仍按正式比分和时限 | 先由 `scoreAfter` 判到时/目标；终局拍不追加处罚；处罚得分后再按 goal/时钟判终局 |
| 教练可限制招式和剑线，但须留整备 | `config.js#normalizeRestrictions` 强制保留 `recover`；UI 与 `admissibleIntents` 执行 |
| 陪练只从可受理动作先定本拍；最多两次有效交锋最坏失分最少；灯/底线/处罚都计；遇停表即止 | `sparring.js#partnerChoose`：确定性两层 minimax，叶子值为学员侧得分增量 |
| 第二拍按首拍公开结果改招；不读未公开输入；并列重演一致 | 树中第二拍在 `s1` 公开状态上 `chooseReply`；全部并列按 `compareIntent` 固定总序，无 RNG |
| 课目录像按当局规则重演裁决、比分和陪练招式；旧录像照旧 | `course-transcript.js#replayCourse`（version:2，记录双方意图）；v1 仍走原 `replay` |
| 试判只用公开经过，不回写录像 | `detect.js` 只读重放；CLI 只写决策/报告，不碰录像文件 |

## 自检

```sh
npm test                 # test/course.test.js，23 项
npm run course:synthetic # 生成合成语料并跑完整选型+留验（planted D=3.0/K=3 应被恢复）
npm run course:audit     # 审计 course-data/{public,sealed} 真实材料槽
```

合成语料是流水线自检数据（脚本编排 + 作者标签 + 引擎真实结算），
**不是**题面所指的公开录像/封存留验；真实材料就位后按 `course-data/README.md` 放入。
