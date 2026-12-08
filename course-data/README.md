# 主动交锋课材料目录

本目录存放教练课的**真实**校对材料与封存留验材料。当前仓库交付时这里没有任何
题面所述的公开标注录像或封存组（已全盘审计，见 `../COURSE_REPORT.md`），
因此默认决策为「材料不足，沿用原赛制」。

## 目录约定

```
course-data/
  public/                 # 公开校对集（可用于选门槛，允许反复试判）
    labels.json
    recordings/<id>.json
  sealed/                 # 封存留验集（选型代码不得读取其标签；只在最终一次性复核时打开）
    labels.json
    recordings/<id>.json
  limits.json             # （可选）误停/漏停/早晚偏差合限与候选网格
  synthetic/              # 仓库自带的合成自检语料（流水线验证用，不是真实材料）
```

## labels.json

```json
{
  "items": [
    { "id": "pub-001", "label": { "kind": "positive", "side": 0, "tick": 5 } },
    { "id": "pub-002", "label": { "kind": "negative" } }
  ]
}
```

- positive：标出**第一次**该因消极停表的选手 `side`（0=学员位/左，1=陪练位/右）
  与**允许拍号** `tick`。
- negative：全段不该停表的录像。

## recordings/\<id\>.json

课程录像（version 2），每拍给出双方公开意图：

```json
{
  "version": 2,
  "config": { "seed": 73, "ticks": 36, "goal": 5 },
  "beats": [
    { "intents": [{ "kind": "advance", "line": "high" }, { "kind": "recover", "line": "high" }] }
  ]
}
```

`kind` 取自 `src/match/actions.js`：advance / retreat / thrust / lunge / counter /
parry / riposte / recover；`line` 为 high / low。

## 合限文件 limits.json（可选）

```json
{
  "maxFalseStopEvents": 0,
  "maxMissedLabels": 0,
  "maxTimingErrorTicks": 0,
  "maxSideErrors": 0,
  "grid": { "distances": [2.6, 3.0, 3.4], "beats": [3, 4] }
}
```

## 运行

```sh
npm run course:audit        # 审计真实材料槽
npm run course:calibrate    # 对 course-data/public 与 course-data/sealed 选型+留验
npm run course:synthetic    # 生成合成自检语料并跑完整选型/留验（验证工具链）
```

试判全程只读录像，不回写任何录像文件。
