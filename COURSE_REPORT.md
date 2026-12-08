# 主动交锋课：门槛选型结论与交付说明

## 一、结论（按题面兜底条款执行）

**本次交付不启用任何课程门槛，线上与录像继续沿用原赛制。**

原因是题面所依赖的三类材料在本环境中**均不存在**，无法做出有依据的门槛选择：

1. 公开录像及其标注（第一次该因消极停表的选手 `side` 与允许拍号 `tick`、全段不该停表的负录像）——工作区与全盘均未找到任何录像数据包或标签文件；
2. 封存的一组留验录像及其标签——不存在 `sealed` 材料；
3. 「误停、漏停、早晚偏差各自合限」的**数值限**——题面未给数字，环境中也没有 limits 规格文件。

我对 `/workspace`、`/data`、`/tmp`、`/home`、`/root`、`/mnt`、`/opt` 及根文件系统做了
文件名与内容检索（`*record*`、`*video*`、`*seal*`、`*holdout*`、`"moves"`、
`消极/停表/留验/观望/passiv` 等），唯一命中是本次会话记录本身；
`/workspace` 内只有剑道模拟器源码与既有样例（`src/demo/scenarios.js` 的 6 拍演示录像），
不含任何带消极标注的公开/封存语料。材料审计结果已写入 `course-decision.json`：

```json
{ "status": "insufficient-materials",
  "packs": { "public": { "ready": false, "reason": "缺少 labels.json" },
             "sealed": { "ready": false, "reason": "缺少 labels.json" } } }
```

因此：

- **没有编造 D/K 数字冒充电教练校对结果**；`course-data/public`、`course-data/sealed`
  保留为空材料槽并附 schema 说明；
- 原赛制代码路径**语义零改动**：`npm run workflow -- all` 11 项全部通过，
  `version:1` 旧录像仍由原 `src/training/transcript.js` 原样重演（含随机陪练种子行为）；
- 但题面要求的**课程规则体系、校准/留验流水线、确定性 minimax 陪练、课目录像重演**
  已全部建成、测试通过并接入页面，材料一就位即可一条命令产出正式决策（见第七节）。

> 附：为验证工具链本身正确，我用本仓权威引擎生成了一套**明确标注为合成自检**的
> 语料（`course-data/synthetic/`，14 条人工编排脚本＋作者标签），流水线在其上
> 恢复了预埋门槛 D=3.0/K=3，校对与留验三项误差全 0。这只证明「机器和规则正确」，
> **不构成对真实课程门槛的选型**（详见第六节）。

## 二、已交付的课程规则层（opt-in，默认关闭）

新增 `src/course/`（原 `src/match`、`src/official`、`src/training` 未改语义）：

| 文件 | 职责 |
|---|---|
| `config.js` | 候选网格 `D∈{2.2…4.0}`、`K∈{2..6}`；合限默认门限；教练限制规范化（**强制保留 `recover` 整备**）；可受理意图枚举；并列固定总序 |
| `observe.js` | 逐拍公开经过观察；真实触及机会几何判定（格挡/可及/对手退避回退） |
| `watch.js` | 两人独立观望计数与全部中断/累计/保持规则 |
| `passivity.js` | 消极处罚状态机：初犯警告、单方再犯送一分、双方同拍再犯不送分、混合同拍保守处理 |
| `course-round.js` | 单拍：先过权威引擎（灯/底线/剑权/比分/时限），再叠加观望与消极裁决；停表复位、清计数 |
| `detect.js` | 离线试判：只用录像公开双意图重放，与 live 共用观察/计数逻辑；收集全部停表事件，**不回写录像** |
| `calibrate.js` | 网格评估、误停/漏停/早晚偏差/侧错指标、合限门限、校对选型与留验一次性复核、总决策状态机 |
| `sparring.js` | 陪练两拍 minimax：可受理动作、最坏失分（含灯/底线/处罚）、遇停表截断、第二拍按公开结果改招、确定性并列决胜 |
| `course-transcript.js` | `version:2` 课目录像会话与重演；仅学员移动表时用同一确定性策略重算陪练；v1 拒绝接管并指引原 replay |
| `index.js` / `README.md` | 出口与条款对照文档 |

工具与数据：

- `tools/course-calibrate.js`：`audit` / `run` 子命令，产出 `course-decision.json`；
- `tools/course-make-synthetic.js`：合成自检语料生成＋作者标签自检；
- `tools/course-data.js`：语料装载与材料审计（只读）；
- `test/course.test.js`：**23 项 node:test 全部通过**，逐条锁定题面语义；
- `web/index.html`、`web/app.js`：页面新增「主动交锋课」面板（模式开关、D/K 选择、
  招式/剑线限制、课程 HUD），默认不勾选时页面行为与原先完全一致；
  导入 v2 课目录像走课程重演，导入 v1 旧录像走原赛制；下载按模式生成 v1/v2 录像。
- `package.json` 新增脚本：`npm test`、`course:audit`、`course:calibrate`、`course:synthetic`。

## 三、题面规则的实现口径（关键歧义已显式落锤）

1. **观望分别计两人**：`watch=[w0,w1]`，每拍对每方独立分类累计；间距类中断是共享事件。
2. **拍末超距中断**：用引擎结算后的拍末间距 `last.distance`（含双方本拍位移与最小站距钳制）；
   `distance > D` 时清**两人**计数。边界取严格大于：`d == D` 仍属界内（测试锁定）。
3. **距离内真实触及机会的合法攻击也中断**，三种情形统一判为 `active` 并清零该方计数：
   - 攻击在 `attack.reach` 内（引擎 `contact` 同尺度）；
   - 已被同线格挡——格挡成立本身要求 `d ≤ reach+0.4` 且节奏达标，机会真实；
   - 仅因对手本拍 `retreat`（间距被拉大 1 尺）落空：回退该退步增量后 `d-1 ≤ reach` 即认机会。
   典型脚本 P4 验证：第三拍 s1 刺击因 s0 退步落空仍判 `active` 中断 s1，而 s0 的退步
   判为「拒招」保持计数，s0 恰在第 4 拍停表——若错误地把退避落空当空挥或把拒招计拍，
   标签拍号会提前到第 3 拍（测试与合成语料均锁定此差异）。
4. **空挥不算主动**：攻击但无任何真实机会（如 d=3 时 `counter` reach 2.1 且对手未退）
   分类 `whiff`，不中断，按一个观望拍累计（P3 第 4 拍正是空挥累计后达 K）。
5. **停表间隙不算主动**：录像按拍结算，间隙不产生拍；任何停表后计数清零，自然排除间隙。
6. **拒招不推进观望**：本拍选择 `retreat` 且未触发超距分支时分类 `refusal`，计数不变
   （既不 +1 也不重置）。若退步导致拍末 `d>D`，超距中断优先（题面顺序与测试一致）。
7. **灯和底线裁决优先**：`courseRound` 先跑原 `round()`；凡 `last.halt`（单灯有效、
   双灯剑权、双灯无优先、无效面、出底线）本拍只清观望，绝不叠加消极停表/处罚；
   测试用「预置 watch=[2,2] 且 K=3 仍被亮灯/底线抢先」锁定。
8. **任何停表清双方本轮观望**：官方停表与课程消极停表都把 `watch` 置 `[0,0]`。
9. **处罚**：初犯（单方或双方）只警告；`fired` 恰为单个已警告方 → 对手 `score+1`
   （「送一分」）；双方同拍且均已警告 → 不送分；一方初犯一方再犯的混合同拍，
   题面未明示，按「不构成单方再犯」处理：初犯补警告、再犯本拍不送分，并在履历中记
   `mixed-joint-no-point`。处罚得分同样经 `goal` 与时钟判终局（测试验证 4:4→处罚后 5:4 终局）；
   若本拍已是到时拍（引擎 `phase='finished'`），终局优先，不追加处罚。
10. **教练限制**：可限制 `kinds` 与 `lines`；规范化时强制把 `recover` 加回允许集，
    UI 中整备勾选框恒选且禁用；可受理集合还按当前体力剔除不可负担动作（与引擎
    `energyAfter` 的「体力不足」一致）。未传 restrictions 时为 `null`，一切照旧。
11. **陪练选招**：见第五节。
12. **录像重演**：v2 记录每拍 `{student, partner}` 双意图，`replayCourse` 经
    `courseRound` 重演裁决/比分/陪练招式；只存学员移动的课目录像用同一确定性策略
    重算陪练。v1 文档传给课程重演会明确报错，旧链路 `replay(showBout)` 行为不变。

## 四、校准与留验方法（材料就位后可直接执行）

**指标**（每条正标签取探测器全段**第一次**停表事件与标注 `{side,tick}` 比对）：

- `falseStopEvents`：负录像（全段不该停）上出现的全部消极停表事件数（误停）；
- `missedLabels`：正录像第一次停表完全未复现的条数（漏停）；
- `maxTimingErrorTicks`：复现正例的 `预测拍 − 允许拍` 绝对值上限，并记录 early/late 有符号偏差；
- `sideErrors`：拍号命中但责任选手不含标注 `side` 的条数。

**选型**：在 D×K 网格上对公开校对集逐一评估，用 `limits.json` 的四个上限做合限门；
合限候选按 `(错误总数, 最大早晚偏差, D 升序, K 升序)` 确定性排序取第一，全部合限候选
保留在决策 JSON 的 `feasibleCandidates` 中供教练复核。**留验集不进入选型**：
选定后只跑一次 `validateThreshold`；过限 → `status:"adopted"`，否则 `holdout-failed`
（或公开集无候选 → `no-public-candidate`；语料缺失 → `insufficient-*`）。
非 `adopted` 时课程不启用，沿用原赛制。

**材料 schema 与命令**见 `course-data/README.md`：把公开包放 `course-data/public/`、
封存包放 `course-data/sealed/`（各含 `labels.json` 与 `recordings/<id>.json`），
可选 `limits.json` 写死合限数值与网格，然后：

```sh
npm run course:audit       # 先审计材料是否齐全
npm run course:calibrate   # 选型 + 留验，写 course-decision.json
```

试判代码只读录像；CLI 只写决策文件，不回写任何录像。

## 五、陪练 minimax 策略（题面第二、三段要求）

`src/course/sparring.js` 的 `partnerChoose(state, cfg)`：

- **本拍先定**：陪练（side 1）从 `admissibleIntents(state,1,null)`（动作合法、剑线合法、
  体力可负担）中枚举 m0；学员应对集合为其在教练限制下的全部可受理动作
  （受限集含 `recover`；未限制即全部 8 动作×2 线）。
- **两拍 horizon**：对每个 `(m0, r0)` 经同一个 `courseRound` 结算首拍；若首拍出现任何
  停表（灯/底线/消极）或终局，按「遇停表即止」只计首拍失分；否则在首拍**公开结果状态**
  `s1` 上用 `chooseReply` 为第二拍选最优 m1（可按公开结果改招，不读任何隐藏输入），
  再枚举学员第二拍全部合法应对 r1 结算。
- **最坏失分**：叶子值为学员侧（side 0）累计得分增量 `score[0]`，引擎命中灯、底线送分、
  课程消极处罚送分都已包含在权威 `score` 中；树中每个分支都走真实 `courseRound`，
  因此警告/再犯/同拍不送分/终局也计入。
- **决胜与重演一致**：所有并列按 `compareIntent`（ACTIONS 固定次序 → high 先于 low）
  取第一，**全程无 RNG、无时间/宿主依赖**；同一状态重复调用结果相同（测试锁定），
  同一录像重演得到相同陪练序列（7 拍会话与 4 个 40 拍随机脚本压力局均验证
  「live 会话 vs v2 重演」的比分、理由序列、陪练招式三者 deepEqual）。
- 性能：Node 22 下单次决策约 75–135 ms（最坏树约 6.5 万次轻量结算），页面逐拍可接受。

页面集成后，课程模式下每次点动作按钮即由该策略为陪练定本拍；HUD 实时显示双方观望计数、
警告状态与处罚流水。

## 六、合成自检结果（流水线验证，非真实选型）

`npm run course:synthetic` 会重新生成语料并运行完整流程。当前结果：

- 14 条脚本化场景（公开 8：5 正 3 负；封存 6：3 正 3 负）的**作者标签**与 planted
  门槛 `D=3.0,K=3` 下探测器的第一次停表全部一致（生成器内置自检，不一致即退出失败）；
  覆盖：单方/双方停表、空挥累计、退避落空中断、拒招保持、被挡攻击中断、拍末超距清、
  连续格挡链、多次超距、亮灯优先终止。
- 45 个网格候选在公开集上评估：`(D=3.0/3.2/3.4/3.6, K=3)` 四个候选四项门限全 0 通过
  （脚本间距只落在离散值，故相邻 D 等价）；确定性排序取 **D=3.0, K=3**（即预埋值）。
- 封存集一次性复核（不参与选型）：误停 0、漏停 0、侧错 0、早晚偏差 max=0
  （三个正例 delta 全为 0：tick 5/3/3），决策 `adopted`，写入
  `course-data/synthetic/decision.json`。

这套数字证明选型器、指标、门限、留验隔离与重演链路正确；**真实课程的 D/K 必须由真实
公开/封存材料跑出，不能引用这里的 3.0/3 作为教练课门槛**——在真实材料缺失时，
正式决策文件 `course-decision.json` 的状态是 `insufficient-materials`。

## 七、验证记录

| 检查 | 命令 | 结果 |
|---|---|---|
| 课程规则单测 | `npm test` | 23/23 通过 |
| 原领域工作流 | `npm run workflow -- all` | 11/11 通过（输出与改动前一致） |
| 构建/语法 | `npm run build` | 全部 src/web/tools 通过 `node --check`，dist 生成 |
| 合成端到端 | `npm run course:synthetic` | 14 场景自检 OK；公开选型 D3/K3；留验全 0；decision=adopted（仅自检语料） |
| 真实材料审计 | `npm run course:audit` / `course:calibrate` | `insufficient-materials`，已写 `course-decision.json` |
| 压力/一致性 | 4 个 40 拍确定性脚本局（含仅 recover 限制、D=2.2/K=5、D=3.4/K=2 等） | 无异常；live 与 v2 重演的比分/理由/陪练招式完全一致；处罚状态机履历正确 |
| 服务冒烟 | `PORT=4199 npm start` 后 curl | `/`、`/web/app.js`、`/src/course/*.js` 均 200，MIME 正确 |
| 页面装配冒烟 | `/tmp` DOM 桩加载 `web/app.js`，模拟勾选课程→点 3 次刺击→切回原赛制 | 模块图全部解析；开课提示/HUD/记录表 3 行/原赛制点击均正常 |

页面接线时还修复了 starter `web/app.js` 的两处会导致浏览器整页模块加载失败的相对路径问题：
顶部一个**未使用**的 `import { drawTable } from '../common/table.js'` 实际解析到不存在的
`/common/table.js`（静态 ESM 导入即使未使用也会拉取，404 会使整个 `app.js` 不执行），
已移除（记录表本就由 `web/view/record.js` 自行导入该助手）；重写时一度误写的
`../common/import.js`、`../common/download.js` 已改回 `./common/...`。

## 八、交付文件清单（新增/修改）

新增：

- `src/course/`：`config.js observe.js watch.js passivity.js course-round.js detect.js
  calibrate.js sparring.js course-transcript.js index.js README.md`
- `test/course.test.js`
- `tools/course-calibrate.js`、`tools/course-make-synthetic.js`、`tools/course-data.js`
- `course-data/README.md`、`course-data/public/PLACEHOLDER.md`、
  `course-data/sealed/PLACEHOLDER.md`
- `course-data/synthetic/`（生成的合成语料、`limits.json`、`decision.json`）
- `course-decision.json`（**正式审计决策：材料不足，沿用原赛制**）
- `COURSE_REPORT.md`（本报告）

修改（均为增量，不改变原语义）：

- `package.json`：新增 `test` 与 `course:*` 脚本；
- `web/index.html`：新增课程面板与标题；
- `web/app.js`：双模式接线，默认原赛制路径不变。

## 九、给教练的下一步

1. 把题面所述公开录像按 `course-data/README.md` 的 v2 schema（或我可据真实录像格式
   再写适配器）放入 `course-data/public/`，标注第一次停表选手与允许拍号、负录像标 negative；
2. 把封存组放入 `course-data/sealed/`，并给出四项合限数值（或确认采用 `limits.json`
   默认严格门限：零误停/零漏停/零偏差/零侧错）；
3. 运行 `npm run course:calibrate`：若输出 `adopted`，把 `course-decision.json` 中的
   D/K 填入页面课程面板即可开课（页面已支持门槛选择、招式/剑线限制与 minimax 陪练）；
   若输出 `holdout-failed` 或 `no-public-candidate`，按题面继续沿用原赛制并据
   网格表分析材料/规则口径。
