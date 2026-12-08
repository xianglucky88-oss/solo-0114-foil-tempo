# 剑道时机产品规格

## 使用场景

花剑对抗训练者可通过页面完成专项操作。选择剑线和动作。动作结算后在剑道、记分板和回合记录查看结果。可导入示例，从 JSON 录像重放整局。

## 输入与输出

录像 JSON 包含 `version: 1`、`config: {seed, ticks, goal}` 和 `moves: [{kind, line}]`。动作键和目标线由 `src/match/actions.js` 与 `src/match/options.js` 定义。换端休息工单可放在 `config.breaks`，已作出的休息决定可记录在顶层 `breaks`，进行中的休息可记录为 `activeBreak`。

同一录像重放出相同位置、灯与终局结果。保存的 JSON 记录原始选择；重放换端录像后沿用休息决定并可继续比赛。

## 领域规则

保持进攻威胁、格挡、还击时窗与判灯链；对局分为交锋、停表、复位与完场。

| 实体 | 记录 |
|---|---|
| 选手 | `side` |
| 动作 | `action` |
| 剑线 | `line` |
| 触击 | `hit` |
| 判灯 | `light` |
| 剑权 | `priority` |
| 赛局 | `bout` |
| 录像 | `record` |

## 领域模块与接口

| 源码 | 入口 | 直接依赖 |
|---|---|---|
| `src/exchange/attack.js` | prepareAttacks | actions, tempo |
| `src/exchange/contact.js` | contact | target |
| `src/exchange/parry.js` | parry | actions |
| `src/exchange/priority.js` | priority | riposte |
| `src/exchange/riposte.js` | riposteWindows, hasRiposte | rules |
| `src/exchange/tempo.js` | timing | actions |
| `src/match/actions.js` | ACTIONS, action | 领域基础计算 |
| `src/match/energy.js` | afford, energyAfter | actions, rules |
| `src/match/initial.js` | initial | rules, options |
| `src/match/options.js` | options, intent | actions |
| `src/match/breaks.js` | normalizeBreakPlan, findBreakSchedule, breakStatus, beginBreak, resumeBreak, applyBreakDecision | rules |
| `src/match/round.js` | round | rules, options, energy, movement, target, attack, parry, contact, priority, riposte, officiate, score, breaks |
| `src/match/rules.js` | PISTE, CENTER, MAX_ENERGY, RIPOSTE_TICKS, LOCK_TICKS, SIDES, TOUCH | 领域基础计算 |
| `src/official/clock.js` | clock | 领域基础计算 |
| `src/official/lights.js` | lockLights | rules |
| `src/official/officiate.js` | officiate | lights |
| `src/official/score.js` | scoreAfter | clock |
| `src/piste/movement.js` | move | actions, rules |
| `src/piste/target.js` | targetAt, onTarget | 领域基础计算 |
| `src/training/advance.js` | advance | round, opponent |
| `src/training/opponent.js` | opponent | rng |
| `src/training/rng.js` | sample | 领域基础计算 |
| `src/training/transcript.js` | replay | initial, advance |

## 生产工作流

| 操作 | 成功结果 | 需防止的错误 | 检查标识 |
|---|---|---|---|
| 前进试探 | 对向移动后时钟进入下一拍 | 单方动作不应使对手跨过最小站距 | `approach` |
| 刺击距离 | 远距离刺击继续交锋 | 超距剑尖被登记为灯 | `distance` |
| 单灯取分 | 有效刺击给命中方一分 | 命中非有效面加分 | `single` |
| 同时无剑权 | 双方同拍双灯维持原分 | 按数组顺序给一方分 | `invalid` |
| 优先方取分 | 两灯仍由既有优先权判胜 | 把同时亮灯当双方加分 | `double` |
| 有效格挡 | 移除受挡触击并给还击机会 | 只挡显示灯却保留命中 | `parry` |
| 窗口内还击 | 紧随格挡的还击取得双灯剑权 | 过期或失配线路借用剑权 | `riposte` |
| 边线判罚 | 退越端线给对手一分 | 移动截断后丢失出界事实 | `boundary` |
| 体力不足动作 | 拒绝不可负担的动作，恢复动作按规则回补体力 | 扣到负体力或继续消耗位移 | `stamina` |
| 到时停局 | 到时锁定本场战果 | 终局之后仍接受录像动作 | `finish` |
| 录像重放 | 相同回合输入重放成相同分数 | 随机采样依赖宿主或当前选择 | `replay` |
| 换端休息排程 | 开局确认完整排程；当前停点只接受仍可收尾的选择；最后机会强制休息 | 允许无解工单开场，或跳过必停点后仍继续交锋 | `breaks` |
| 休息换端与录像沿用 | 休息中不推进；继续只换端一次并清状态；重放已作决定 | 比分体力被交换、旧还击权保留或换端方向仍按旧坐标裁决 | `breakReplay` |
| 停拍先结算 | 停点拍先按原方向裁决并计分/终局，再进入休息 | 先换端再裁决停点，或终局后仍安排休息 | `breakSettlement` |

工作流由 `npm run workflow -- <检查标识>` 执行。上述命令核对随仓样例的领域行为。完整测试套件暂缓。
