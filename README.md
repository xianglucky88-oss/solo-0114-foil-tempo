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

断录复赛的证据枚举、终局冲突、馆员签开剑、封档补证与断点重演由独立模块承担，说明见 [`src/recovery/RECOVERY.md`](src/recovery/RECOVERY.md)：

```sh
npm run recovery -- all
```
