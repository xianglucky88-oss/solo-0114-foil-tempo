# 断录复赛模块

本模块在不改变原有交锋训练器的前提下，实现“最后完整状态 + 断段裁判签认 + 比分检查点 + 复赛确认”的证据裁决。

## 入口

```sh
npm run recovery -- all
```

也可运行单个检查，例如 `npm run recovery -- stopped_resume`。

## 数据结构

| 结构 | 文件 | 含义 |
|---|---|---|
| `freshState` | `src/recovery/state.js` | 最后完整状态或复赛点：拍号、比分、停表、站位、余力、威胁、还击窗、阶段、纪元 |
| `makeAttestation` | `src/recovery/evidence.js` | 裁判签认：`scored`、`unscored`、`stop`、`start`，只要求拍号范围 |
| `makeCheckpoint` | `src/recovery/evidence.js` | 拍界比分检查点 |
| `makeResume` | `src/recovery/evidence.js` | 复赛确认的拍界、比分、停表、站位、余力、原种子 |
| `analyze` | `src/recovery/analyze.js` | 证据裁决，输出 `resumable`、`needs_resume`、`terminal`、`conflict`、`contradiction`、`truncated` |
| `openSession` / `submit` / `signStart` | `src/recovery/continuation.js` | 复赛会话；不生成陪练动作、不自动推进 |
| `replay` / `verifyReplay` / `replayComplete` | `src/recovery/replay.js` | 从断点、从头重演，以及完整旧录像全量重放 |

## 规则到实现

| 规则 | 实现 |
|---|---|
| 正式交锋才耗拍，开剑/停表不耗拍 | `applyExchange` 增加 `tick`；`applyStop`、`applyStart` 不改 `tick` |
| 两次开剑之间必须有停表 | 跑表中开剑、重复停表均抛错；求解器只枚举合法交替 |
| 每项签认只对应一次，每拍至多一次裁决 | DFS 的 `used` 与 `adjudicated` 集合；检查 `one_attestation_one_event` |
| 签认可只知拍号范围，覆盖拍或拍后间隔 | 交换按落点拍号匹配，停表/开剑按当前拍界匹配 |
| 未标完整的拍或拍后间隔可有隐藏合法事件 | 仅当 `state.tick > lastCompleteTick` 才生成隐藏事件；检查 `complete_zone` |
| 首次终局按原制胜分和时限核对，其后无比赛事件 | `finishAfter`；终局分支封盘，事件机拒绝终局后事件 |
| 同拍同比分终局合并交终局 | `terminalKey` 去重；检查 `same_terminal_collapses` |
| 终局与继续并存、续场状态分歧时禁续场 | `analyze` 的 `conflict` 分支；检查 `terminal_continue_conflict`、`boundary_divergence` |
| 全无解报告见证矛盾 | 空世界集合输出 `contradiction`；检查 `no_solution`、`checkpoint_contradiction` |
| 所有可行经过的拍界比分与停表一致才可复赛 | `boundaryKey` 去重后要求只剩一个边界 |
| 复赛点停表须馆员签开剑；签前拒招 | `openSession`、`signStart`、`submit`；检查 `stopped_resume` |
| 重复开剑不耗拍 | `signStart` 在跑表时返回 `advanced:false` |
| 旧威胁及还击权失效，沿原种子和实际拍号行事 | 开剑清空 `threats`、`riposteUntil`；种子不一致判冲突 |
| 续录重开可查断档依据；补证否定后旧续录只可查 | `archiveSession`、`reconsider`；检查 `sealed_archive` |
| 停表复赛从断点与从头重演一致 | `verifyReplay` 比较竞技状态；检查 `replay_consistency` |
| 完整旧录像照常 | `replayComplete` 不允许隐藏事件，直接全量重放 |

## 求解器边界

`solve` 使用 DFS + 状态记忆化枚举可行经过。停表/开剑次数由签认数量加一次隐藏交替限定，防止同拍界无限交替；超过世界数或节点数时返回 `truncated`，不会把截断结果误判为可复赛。

## 工作流检查

`npm run recovery -- all` 覆盖以下场景：

- `resumable`：证据唯一且复赛确认一致，可沿原拍号继续。
- `stopped_resume`：停表复赛点签前拒招；馆员签开剑与重复开剑均不耗拍。
- `terminal`：达到制胜分即首次终局，不能开赛。
- `terminal_continue_conflict`：终局与继续并存，禁续场。
- `no_solution` / `checkpoint_contradiction`：见证矛盾时报告全无解。
- `complete_zone`：最后完整拍之前不得插入隐藏事件。
- `one_attestation_one_event`：每项签认只落实一次，每拍至多一次裁决。
- `same_terminal_collapses`：同拍同比分的终局合并。
- `boundary_divergence`：复赛拍界比分或停表分歧时禁续场。
- `sealed_archive`：补证否定后旧续录只读，不可续打或并入新结果。
- `replay_consistency`：断点重演与从头重演的竞技状态一致，完整录像照常全量重放。
