# 剑道时机产品规格

## 使用场景

花剑对抗训练者可通过页面完成专项操作。选择剑线和动作。动作结算后在剑道、记分板和回合记录查看结果。可导入示例，从 JSON 录像重放整局。

夺币关是在普通花剑之上的可选关卡：教练在两开剑位之间的半格网点放置双向门线和一次性金币，并配置每拍时格数、各门开放时格、初始钱包、拾币目标与开局优先权。每拍把原招行程拆成半格时格，枚举双方合法走法后按移动完成比例和交替优先权确定性选路；真实终点仍进入花剑判灯、底线与复位，灯分单独记录，夺币胜负按累计拾币数结算。

## 输入与输出

普通录像 JSON 包含 `version: 1`、`config: {seed, ticks, goal}` 和 `moves: [{kind, line}]`。动作键和目标线由 `src/match/actions.js` 与 `src/match/options.js` 定义。

夺币录像使用 `version: 2`，在 `config.coin` 中保存 `cells`、`priority`、`wallets`、`target`、`gates[{at, openCells}]`、`coins[{at}]`；开放时格按每拍第 1 至 N 格编号。无 `config.coin` 的旧录像和普通赛保持原行为。

同一录像重放出相同位置、时格经过、门费/拾币事件、灯与终局结果。保存的 JSON 记录原始选择和夺币配置。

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
| 门线 | `coin.config.gates[].at` / `openCells` |
| 金币 | `coin.coins[].takenBy` |
| 钱包 | `coin.wallets` |
| 时格路径 | `last.coin.trace` |
| 累计拾币 | `coin.collected` |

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
| `src/match/initial.js` | initial | rules, options, coin |
| `src/match/options.js` | options, intent | actions |
| `src/match/round.js` | round | rules, options, energy, movement, coin, target, attack, parry, contact, priority, riposte, officiate, score |
| `src/match/rules.js` | PISTE, CENTER, MAX_ENERGY, RIPOSTE_TICKS, LOCK_TICKS, SIDES, TOUCH | 领域基础计算 |
| `src/match/coin.js` | normalizeCoinConfig, createCoinRuntime, resolveCoinBeat, settleCoinBeat, coinFinish, mirrorCoinState | actions, rules |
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
| 中点拾币 | 弓步在第 4 时格实际抵达金币并归首次抵达者 | 等待、停表重摆或重复抵达重复拾币 | `coin` |
| 门线放行 | 开放时格跨门扣开拍已有币，当拍新币不可立即支付 | 到线收费、闭时格放行、同拍双门放行或扣成负数 | `coin` |
| 双人走法选优 | 先最大化较低完成比例，再最大化比例和，优先权按拍交替 | 按数组顺序选路或忽略最小间距/镜像约束 | `coin` |
| 夺币录像与镜像 | 重放复现路径、拾币、灯分和胜负；镜像配置得到镜像轨迹 | 终局改用花费抵消拾币或旧录像被新规则改写 | `coinMirror` |

工作流由 `npm run workflow -- <检查标识>` 执行；`npm run workflow -- all` 运行全部随仓检查，包括 `coin` 与 `coinMirror`。上述命令核对随仓样例的领域行为。完整测试套件暂缓。
