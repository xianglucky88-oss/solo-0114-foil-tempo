// 按同版全部成立解释，区分必有、必无、未证线路及可能延迟。
import { PLATES, LIGHTS } from './model.js';

export function classify(explanations) {
  if (!Array.isArray(explanations) || explanations.length === 0) {
    return {
      lines: PLATES.map(() => LIGHTS.map(light => ({ light, status: 'unproven' }))),
      delays: PLATES.map(() => []),
      mustEdges: [], neverEdges: [], unprovenEdges: [],
      fourWays: false, crossTalk: true, explanationCount: 0,
    };
  }
  const presence = PLATES.map(() => LIGHTS.map(() => 0));
  const delayValues = PLATES.map(() => new Set());
  for (const explanation of explanations) {
    explanation.adjacency.forEach((row, plate) => {
      for (const light of row) presence[plate][light]++;
    });
    explanation.delays.forEach((d, plate) => delayValues[plate].add(d));
  }
  const total = explanations.length;
  const lines = presence.map(row => row.map((count, light) => ({
    light,
    status: count === 0 ? 'never' : count === total ? 'must' : 'unproven',
  })));
  const mustEdges = [];
  const neverEdges = [];
  const unprovenEdges = [];
  lines.forEach((row, plate) => row.forEach(({ light, status }) => {
    const edge = [plate, light];
    if (status === 'must') mustEdges.push(edge);
    else if (status === 'never') neverEdges.push(edge);
    else unprovenEdges.push(edge);
  }));
  const delays = delayValues.map(set => [...set].sort((a, b) => a - b));

  // 四路合规：每块触板恰有一条必有线指向对应灯，且不存在任何串灯（无未证线、无额外必有线）。
  const fourWays = PLATES.every((_, plate) => {
    const musts = lines[plate].filter(x => x.status === 'must');
    return musts.length === 1 && musts[0].light === plate &&
      lines[plate].every(x => x.status !== 'unproven');
  });
  const crossTalk = !fourWays;
  return {
    lines, delays, mustEdges, neverEdges, unprovenEdges,
    fourWays, crossTalk, explanationCount: total,
  };
}

// 某板可能驱动某灯（用于旧观察作废判定）。
export function plateMayDriveLight(classification, plate, light) {
  const status = classification.lines[plate]?.[light]?.status;
  return status === 'must' || status === 'unproven';
}
