# 剑道时机产品规格

## 使用场景

花剑对抗训练者可通过页面完成专项操作。选择剑线和动作。动作结算后在剑道、记分板和回合记录查看结果。可导入示例，从 JSON 录像重放整局。

## 输入与输出

录像 JSON 包含 `version: 1`、`config: {seed, ticks, goal}` 和 `moves: [{kind, line}]`。动作键和目标线由 `src/match/actions.js` 与 `src/match/options.js` 定义。

同一录像重放出相同位置、灯与终局结果。保存的 JSON 记录原始选择。

## 领域规则

保持进攻威胁、格挡、还击时窗与判灯链；对局分为交锋、停表、复位与完场。

判灯器换线后须在开剑前重新核验，核验与换线不计比赛：

- 四块触板对应双方有效/无效面与四灯；触板可断路或接多灯。
- 同版试验共用固定延迟，延迟取非负百分之一拍整数刻度（0..100）。
- 记录可同触/错时，仅登记各灯在闭时段内是否亮过，窗末计入；未观测处未知，同灯可多次脉冲。
- 解释 = 接线（板→灯边集）+ 每板固定延迟；按同版全部记录求全部成立解释，区分必有/必无/未证线路与可能延迟。
- 四路合规且无串灯、有成立解释，并通过逐板单触、全灯全可能时段的独立验收才签发；未签发拒绝开剑，延迟可有多解。
- 证据更正仅当旧记录触发过可能改动该灯的触板时才作废该次观察，未作废观察保留；同版补证须重新核验，冲突或失去资格时仍待判。
- 实战触击经对应触板和签发线路点灯，灯归触击原拍，迟到不计后拍；各解释按首灯后原锁灯窗判定，界面区分必入与可能入窗。
- 计分结论（含无人得分）与是否停表在所有解释下一致才结算；任一分歧即冻结拍前状态、保留原招并拒收新招，补证通过后原拍只结算一次。
- 未结算用开剑版接线，已结算按当时签发与结算证据重演；后来换线签发只给新比赛，普通训练录像照常读取。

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
| `src/match/round.js` | round | rules, options, energy, movement, target, attack, parry, contact, priority, riposte, officiate, score |
| `src/match/rules.js` | PISTE, CENTER, MAX_ENERGY, RIPOSTE_TICKS, LOCK_TICKS, SIDES, TOUCH | 领域基础计算 |
| `src/official/clock.js` | clock | 领域基础计算 |
| `src/certify/model.js` | PLATES, LIGHTS, contactPlate, beatsToTicks | 领域基础计算 |
| `src/certify/trial.js` | normalizeTrial, explainsRecord, singlePressOf | model |
| `src/certify/solver.js` | solveExplanations | trial, model |
| `src/certify/classify.js` | classify, plateMayDriveLight | model |
| `src/certify/acceptance.js` | independentAcceptance | trial, model |
| `src/certify/certify.js` | certify, correctEvidence | trial, solver, classify, acceptance |
| `src/certify/adjudicate.js` | lightWindowReport, lockedContactsUnder | model, rules |
| `src/certify/bout.js` | certifiedBeat, resolveFrozen | match/exchange/official + certify |
| `src/certify/replay.js` | createCertifiedBout, playBeat, settlePending, replayCertified | bout, initial |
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
| 合规签发 | 四路合规无串灯且独立验收通过才签发 | 断路/串灯/缺窗仍放行 | `certClean` |
| 断路拒签 | 无覆盖触板判四路不合规 | 把未触发板当必无或放行 | `certOpen` |
| 串灯拒签 | 一板多灯判不合规 | 串灯线被当作合法四路 | `certCrossTalk` |
| 延迟多解 | 区间证据保留全部成立延迟 | 多解被压成单一延迟 | `certAmbiguousDelay` |
| 独立验收 | 全灯全时段逐板单触齐全 | 缺窗证据仍签发 | `certIncompleteAcceptance` |
| 未观测未知 | 未观测窗口不产生约束 | 未知被当作亮或不亮 | `certUnobserved` |
| 证据更正 | 仅作废可能改动的该次观察并重核 | 越界作废其它独立记录 | `certCorrect` |
| 补证重签 | 全时段补证通过后可重签 | 冲突补证直接改判 | `certReissue` |
| 未签发拒开 | 无签发结论拒绝开剑 | 未核验即可实战 | `boutRejectUncertified` |
| 签发结算 | 触击经签发线路点灯计分 | 绕过触板直接登记灯 | `boutCertifiedScore` |
| 多解一致 | 多解释计分停表一致即结算 | 解释数>1就冻结 | `boutAmbiguousConsistent` |
| 分歧冻结 | 计分或停表分歧冻结并拒收新招 | 分歧时仍接受后续招 | `boutFreezeOnDisagree` |
| 补证解冻 | 待判补证通过后原拍结算一次 | 同一拍被重复结算 | `boutResolveFrozen` |
| 灯归原拍 | 迟到灯不计后拍并标注入窗 | 迟到灯补入后续拍 | `boutLightOwnership` |
| 待判录像 | 冻结录像重放复现同一待判态 | 重放跳过冻结直接结算 | `boutReplayPending` |
| 已结算重演 | 按当时补证签发重演且结论一致 | 后来换线改变历史裁决 | `boutReplayWithReissued` |

工作流由 `npm run workflow -- <检查标识>` 执行。上述命令核对随仓样例的领域行为。完整测试套件暂缓。
