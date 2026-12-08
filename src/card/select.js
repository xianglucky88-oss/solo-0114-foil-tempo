// 从仍在有效期的卡中选出可并存且总效力分最高的一组。
// 冲突只在两侧选手之间构成二分图；最大权独立集 = 总权 - 最小点覆盖 = 总权 - 最小割。
// 总分相同时，把两组建号各自升序排列，从最小编号起逐项比较，保留第一个有区别的编号较小的一组。

function buildGraph(cards, adjacency, forced) {
  const left = cards.filter(card => card.side === 0).map(card => card.id);
  const right = cards.filter(card => card.side === 1).map(card => card.id);
  const ids = new Set(cards.map(card => card.id));
  const byId = new Map(cards.map(card => [card.id, card]));
  const forcedSet = new Set(forced);
  // forced 中的卡必须入选；与其冲突的邻居必须排除，forced 之间也不得冲突。
  const excluded = new Set();
  for (const id of forcedSet) {
    if (!ids.has(id)) return null;
    for (const neighbor of adjacency.get(id) ?? []) {
      if (forcedSet.has(neighbor)) return null;
      if (ids.has(neighbor)) excluded.add(neighbor);
    }
  }
  const activeLeft = left.filter(id => !forcedSet.has(id) && !excluded.has(id));
  const activeRight = right.filter(id => !forcedSet.has(id) && !excluded.has(id));
  return { byId, forcedSet, activeLeft, activeRight };
}

// Edmonds–Karp 求 s-t 最小割，返回从源点沿残余容量可达的节点集合。
function minCutReachable(nodes, source, sink, edges) {
  const capacity = new Map(nodes.map(id => [id, new Map()]));
  for (const [from, to, cap] of edges) {
    capacity.get(from).set(to, cap);
    capacity.get(to).set(from, (capacity.get(to).get(from) ?? 0));
  }
  const maxFlow = () => {
    for (;;) {
      const parent = new Map([[source, null]]);
      const queue = [source];
      while (queue.length && !parent.has(sink)) {
        const from = queue.shift();
        for (const [to, cap] of capacity.get(from)) {
          if (!parent.has(to) && cap > 0) {
            parent.set(to, from);
            queue.push(to);
          }
        }
      }
      if (!parent.has(sink)) break;
      let pushed = Infinity;
      for (let node = sink; node !== source; node = parent.get(node)) {
        const from = parent.get(node);
        pushed = Math.min(pushed, capacity.get(from).get(node));
      }
      for (let node = sink; node !== source; node = parent.get(node)) {
        const from = parent.get(node);
        capacity.get(from).set(node, capacity.get(from).get(node) - pushed);
        capacity.get(node).set(from, (capacity.get(node).get(from) ?? 0) + pushed);
      }
    }
  };
  maxFlow();
  const reachable = new Set([source]);
  const queue = [source];
  while (queue.length) {
    const from = queue.shift();
    for (const [to, cap] of capacity.get(from)) {
      if (!reachable.has(to) && cap > 0) {
        reachable.add(to);
        queue.push(to);
      }
    }
  }
  return { reachable };
}

// 在给定 forced 约束下求最大权独立集（编号数组，升序）及其总效力分；无解返回 null。
function solveWith(cards, adjacency, forced = []) {
  const graph = buildGraph(cards, adjacency, forced);
  if (!graph) return null;
  const { byId, forcedSet, activeLeft, activeRight } = graph;
  const source = Symbol('source');
  const sink = Symbol('sink');
  const nodes = [source, sink, ...activeLeft, ...activeRight];
  const edges = [];
  for (const id of activeLeft) {
    edges.push([source, id, byId.get(id).power]);
  }
  for (const id of activeRight) {
    edges.push([id, sink, byId.get(id).power]);
  }
  for (const leftId of activeLeft) {
    for (const rightId of adjacency.get(leftId) ?? []) {
      if (activeRight.includes(rightId)) edges.push([leftId, rightId, Infinity]);
    }
  }
  const { reachable } = minCutReachable(nodes, source, sink, edges);
  // 最小点覆盖：左侧不可达 + 右侧可达；独立集取其补。
  const chosenActive = [
    ...activeLeft.filter(id => reachable.has(id)),
    ...activeRight.filter(id => !reachable.has(id)),
  ];
  const chosen = [...forcedSet, ...chosenActive].sort((a, b) => a - b);
  const weight = chosen.reduce((sum, id) => sum + byId.get(id).power, 0);
  return { chosen, weight };
}

export function bestSet(cards, conflictPairs) {
  if (!Array.isArray(cards)) throw new Error('候选集无效');
  if (cards.length === 0) return [];
  const adjacency = new Map(cards.map(card => [card.id, []]));
  const ids = new Set(cards.map(card => card.id));
  for (const [a, b] of conflictPairs ?? []) {
    if (ids.has(a) && ids.has(b)) {
      adjacency.get(a).push(b);
      adjacency.get(b).push(a);
    }
  }
  const optimum = solveWith(cards, adjacency);
  if (!optimum) throw new Error('无可行并存组合');
  // 字典序决胜：按编号从小到大，能纳入最优解就保留，得到同权下字典序最小的一组。
  const forced = [];
  for (const card of [...cards].sort((a, b) => a.id - b.id)) {
    const trial = solveWith(cards, adjacency, [...forced, card.id]);
    if (trial && trial.weight === optimum.weight) forced.push(card.id);
  }
  return forced.sort((a, b) => a - b);
}
