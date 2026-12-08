// 在同版试验记录上求全部成立解释：接线（板→灯边集）+ 每板一个固定延迟。
// 时间均为百分之一拍整数刻度；闭时段窗末计入。
import { PLATES, LIGHTS, DMAX_TICKS } from './model.js';
import { explainsRecord } from './trial.js';

const FULL_DOMAIN = Object.freeze(Array.from({ length: DMAX_TICKS + 1 }, (_, d) => d));
const MAX_SOLUTIONS = 5000;

function delayRange(low, high) {
  const lo = Math.max(0, low);
  const hi = Math.min(DMAX_TICKS, high);
  const out = [];
  for (let d = lo; d <= hi; d++) out.push(d);
  return out;
}

// 由记录为每个 (板,灯) 边判定候选性，并预计算假窗禁用延迟与真窗约束。
// 假窗：若某板在某记录触发且存在 d 使 d 落入 [from-at, to-at]，该边仍可能但 d 被禁。
// 真窗：至少要有一块在该记录触发且相邻的板能在某延迟点亮该灯，否则边集不可行。
function buildEdgeCandidates(records) {
  const possible = PLATES.map(() => LIGHTS.map(() => false));
  const forbidden = PLATES.map(() => LIGHTS.map(() => new Set()));
  const trueConstraints = [];

  records.forEach((record, ri) => {
    for (const w of record.windows) {
      if (w.lit === null) continue;
      const contributors = [];
      for (const press of record.presses) {
        const allow = delayRange(w.from - press.at, w.to - press.at);
        if (allow.length === 0) continue;
        possible[press.plate][w.light] = true;
        if (w.lit) contributors.push({ plate: press.plate, allow });
        else for (const d of allow) forbidden[press.plate][w.light].add(d);
      }
      if (w.lit) trueConstraints.push({ ri, light: w.light, contributors });
    }
  });
  return { possible, forbidden, trueConstraints };
}

function enumerateAdjacencies(possible) {
  const rowOptions = possible.map(row => {
    const candidateLights = LIGHTS.map((_, light) => light).filter(light => row[light]);
    const subsets = [];
    for (let mask = 1; mask < 1 << candidateLights.length; mask++) {
      subsets.push(candidateLights.filter((_, i) => mask & (1 << i)));
    }
    return subsets;
  });
  const out = [];
  const recurse = (row, adjacency, covered) => {
    if (row === PLATES.length) {
      if (LIGHTS.every((_, light) => covered.has(light))) out.push(adjacency.map(x => [...x]));
      return;
    }
    for (const subset of rowOptions[row]) {
      recurse(row + 1, [...adjacency, subset], new Set([...covered, ...subset]));
    }
  };
  recurse(0, [], new Set());
  return out;
}

function constraintsFor(adjacency, forbidden, trueConstraints) {
  const plateForbidden = PLATES.map(() => new Set());
  const lit = [];
  adjacency.forEach((row, plate) => row.forEach(light => {
    for (const d of forbidden[plate][light]) plateForbidden[plate].add(d);
  }));
  for (const c of trueConstraints) {
    const candidates = c.contributors
      .filter(x => adjacency[x.plate].includes(c.light))
      .map(x => ({ plate: x.plate, allow: x.allow }));
    if (candidates.length === 0) return null;
    lit.push(candidates);
  }
  return { plateForbidden, lit };
}

function seedDomains(plateForbidden) {
  return plateForbidden.map(bad => FULL_DOMAIN.filter(d => !bad.has(d)));
}

// 假窗做一元剪枝；真窗在仅剩一块板可满足时收敛其延迟域。
function propagate(domains, lit) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const candidates of lit) {
      const viable = [];
      for (const cand of candidates) {
        const hit = domains[cand.plate].filter(d => cand.allow.includes(d));
        if (hit.length) viable.push({ plate: cand.plate, hit });
      }
      if (viable.length === 0) return null;
      if (viable.length === 1) {
        const { plate, hit } = viable[0];
        const unique = [...new Set(hit)].sort((a, b) => a - b);
        if (unique.length !== domains[plate].length) {
          domains[plate] = unique;
          changed = true;
        }
      }
    }
  }
  return domains;
}

function solveDelays(records, adjacency, forbidden, trueConstraints, cap) {
  const built = constraintsFor(adjacency, forbidden, trueConstraints);
  if (!built) return { solutions: [], capped: false };
  const start = seedDomains(built.plateForbidden);
  if (start.some(d => d.length === 0)) return { solutions: [], capped: false };
  const propagated = propagate(start, built.lit);
  if (!propagated) return { solutions: [], capped: false };

  const solutions = [];
  const seen = new Set();
  let capped = false;
  const visit = domains => {
    if (capped) return;
    const unassigned = domains
      .map((row, plate) => ({ plate, size: row.length }))
      .filter(x => x.size > 1)
      .sort((a, b) => a.size - b.size);
    if (unassigned.length === 0) {
      const delays = domains.map(row => row[0]);
      const explanation = { adjacency, delays };
      if (records.every(r => explainsRecord(explanation, r))) {
        const key = delays.join(',');
        if (!seen.has(key)) {
          seen.add(key);
          solutions.push(explanation);
          if (solutions.length >= cap) capped = true;
        }
      }
      return;
    }
    const plate = unassigned[0].plate;
    for (const d of domains[plate]) {
      if (capped) return;
      const next = domains.map((row, i) => (i === plate ? [d] : row));
      const reduced = propagate(next, built.lit);
      if (reduced) visit(reduced);
    }
  };
  visit(propagated);
  return { solutions, capped };
}

export function solveExplanations(records) {
  const { possible, forbidden, trueConstraints } = buildEdgeCandidates(records);
  // 某块板在任何记录里都不可能点亮任何灯 -> 断路，无解。
  if (possible.some(row => row.every(flag => !flag))) {
    return { explanations: [], capped: false };
  }
  const adjacencies = enumerateAdjacencies(possible);
  const solutions = [];
  const seen = new Set();
  let capped = false;
  for (const adjacency of adjacencies) {
    if (solutions.length >= MAX_SOLUTIONS) { capped = true; break; }
    const { solutions: found, capped: delayCapped } =
      solveDelays(records, adjacency, forbidden, trueConstraints, MAX_SOLUTIONS - solutions.length);
    capped = capped || delayCapped;
    for (const explanation of found) {
      const key = explanationKey(explanation);
      if (!seen.has(key)) {
        seen.add(key);
        solutions.push(explanation);
      }
    }
  }
  return { explanations: solutions, capped };
}

function explanationKey(explanation) {
  const edges = explanation.adjacency
    .map((row, plate) => row.map(light => `${plate}->${light}`).join('|'))
    .join(';');
  return `${edges}#${explanation.delays.join(',')}`;
}
