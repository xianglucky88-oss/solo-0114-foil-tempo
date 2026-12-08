// 观望计数核心：分别计两人，严格落实题面中断规则。
//
// 每拍返回新的计数与事件；是否达到 K 由 fired 给出，但“停表清计数”由调用方
// （live 的 courseRound 或离线 detectTrajectory）在确认停表后执行，
// 以保证离线试判与 live 裁决共用同一条步进逻辑。

export function freshWatch() {
  return [0, 0];
}

export function watchBeat(watch, obs, cfg) {
  const w = [watch[0], watch[1]];
  const events = [];

  // 灯与底线裁决优先：任何官方停表（单灯/双灯/无效面/出底线）都清双方本轮观望。
  if (obs.officialHalt) {
    if (w[0] !== 0 || w[1] !== 0) {
      events.push({ type: 'stop-clear', reason: 'official', officialReason: obs.officialReason });
    }
    w[0] = 0;
    w[1] = 0;
    return { watch: w, fired: [], events };
  }

  // 拍末超距：交锋距离超过本课允许距离 D，观望序列中断（间距为双方共享，清两人）。
  if (obs.distance > cfg.distance) {
    events.push({ type: 'distance-break', distance: obs.distance, limit: cfg.distance });
    w[0] = 0;
    w[1] = 0;
    return { watch: w, fired: [], events };
  }

  // 距离内：逐人分类。
  for (const side of [0, 1]) {
    const c = obs.sides[side];
    if (c.category === 'active') {
      // 真实触及机会的合法攻击（含被挡、对手退避落空）→ 中断该方观望。
      if (w[side] !== 0) events.push({ type: 'active-interrupt', side, kind: c.kind });
      w[side] = 0;
    } else if (c.category === 'refusal') {
      // 拒招不推进观望：计数保持不变，也不中断既有连续段。
      events.push({ type: 'refusal-hold', side, kind: c.kind });
    } else {
      // watch 或 whiff：空挥不算主动，按一个观望拍累计。
      w[side] += 1;
      events.push({ type: c.category === 'whiff' ? 'whiff-watch' : 'watch', side, kind: c.kind, count: w[side] });
    }
  }

  const fired = [0, 1].filter(side => w[side] >= cfg.beats);
  if (fired.length) events.push({ type: 'passivity-threshold', sides: [...fired], beats: cfg.beats });
  return { watch: w, fired, events };
}
