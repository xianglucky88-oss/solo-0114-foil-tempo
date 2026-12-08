import { DISTANCE_GRID, BEATS_GRID, DEFAULT_LIMITS, normalizeCourseConfig } from './config.js';
import { detectTrajectory } from './detect.js';

// 校对/留验指标。标签格式：
//   正录像 label = { kind:'positive', side: 0|1, tick: 允许拍号 }
//   负录像 label = { kind:'negative' }（全段不该停表）
// 每条语料项 = { id, doc, label }。

export function evaluateCandidate(corpus, cfg) {
  const rows = corpus.map(item => {
    const detection = detectTrajectory(item.doc, cfg);
    const firstStop = detection.stops[0] ?? null;
    return { id: item.id, label: item.label, stops: detection.stops, firstStop, detection };
  });

  const metrics = {
    recordings: rows.length,
    positive: rows.filter(r => r.label.kind === 'positive').length,
    negative: rows.filter(r => r.label.kind === 'negative').length,
    falseStopEvents: 0,   // 负录像上的全部误停事件
    falseStopRecordings: 0,
    missedLabels: 0,      // 正录像完全没有停表
    sideErrors: 0,        // 有停表但第一次停表责任方不含标注选手
    timingErrors: [],     // 每个复现正标签的 signed delta = 预测拍 - 允许拍
    early: 0,
    late: 0,
    maxTimingErrorTicks: 0,
    matched: 0,
    rows: rows.map(r => ({
      id: r.id,
      label: r.label,
      firstStop: r.firstStop,
      stops: r.stops,
    })),
  };

  for (const row of rows) {
    if (row.label.kind === 'negative') {
      metrics.falseStopEvents += row.stops.length;
      if (row.stops.length) metrics.falseStopRecordings += 1;
      continue;
    }
    const expected = row.label;
    const first = row.firstStop;
    if (!first) {
      metrics.missedLabels += 1;
      continue;
    }
    const delta = first.tick - expected.tick;
    metrics.timingErrors.push({ id: row.id, delta, predictedTick: first.tick, allowedTick: expected.tick });
    if (delta < 0) metrics.early += 1;
    if (delta > 0) metrics.late += 1;
    metrics.maxTimingErrorTicks = Math.max(metrics.maxTimingErrorTicks, Math.abs(delta));
    if (!first.sides.includes(expected.side)) metrics.sideErrors += 1;
    else metrics.matched += 1;
  }
  return metrics;
}

export function passesLimits(metrics, limits = DEFAULT_LIMITS) {
  return {
    ok: metrics.falseStopEvents <= limits.maxFalseStopEvents &&
      metrics.missedLabels <= limits.maxMissedLabels &&
      metrics.maxTimingErrorTicks <= limits.maxTimingErrorTicks &&
      metrics.sideErrors <= limits.maxSideErrors,
    checks: {
      falseStopEvents: { value: metrics.falseStopEvents, limit: limits.maxFalseStopEvents },
      missedLabels: { value: metrics.missedLabels, limit: limits.maxMissedLabels },
      maxTimingErrorTicks: { value: metrics.maxTimingErrorTicks, limit: limits.maxTimingErrorTicks },
      sideErrors: { value: metrics.sideErrors, limit: limits.maxSideErrors },
    },
  };
}

function candidateKey(cfg) {
  return `D${cfg.distance}/K${cfg.beats}`;
}

// 仅用校对集（公开经过+公开标注）选门槛。留验集不得进入本函数。
// 排序：先满足合限，再按 (错误总数, 最大早晚偏差, 距离升序, 拍数升序) 确定性决胜，
// 并列候选全部保留在 feasible 表中供教练复核。
export function selectThreshold(publicCorpus, options = {}) {
  const distances = options.distances ?? DISTANCE_GRID;
  const beatsGrid = options.beats ?? BEATS_GRID;
  const limits = { ...DEFAULT_LIMITS, ...(options.limits ?? {}) };
  const table = [];
  const feasible = [];

  for (const distance of distances) {
    for (const beats of beatsGrid) {
      const cfg = normalizeCourseConfig({ distance, beats });
      const metrics = evaluateCandidate(publicCorpus, cfg);
      const gate = passesLimits(metrics, limits);
      const errors = metrics.falseStopEvents + metrics.missedLabels + metrics.sideErrors;
      const entry = {
        candidate: { distance, beats },
        key: candidateKey(cfg),
        feasible: gate.ok,
        gate: gate.checks,
        errors,
        maxTimingErrorTicks: metrics.maxTimingErrorTicks,
        publicMetrics: summarize(metrics),
      };
      table.push(entry);
      if (gate.ok) feasible.push(entry);
    }
  }

  feasible.sort((a, b) =>
    a.errors - b.errors ||
    a.maxTimingErrorTicks - b.maxTimingErrorTicks ||
    a.candidate.distance - b.candidate.distance ||
    a.candidate.beats - b.candidate.beats);

  return {
    status: feasible.length ? 'candidate-found' : 'no-public-candidate',
    limits,
    chosen: feasible[0] ? { ...feasible[0].candidate, key: feasible[0].key } : null,
    feasible,
    table,
  };
}

// 留验：对已选定的单一门槛只评估一次，不回选、不调参。
export function validateThreshold(sealedCorpus, chosen, limits = {}) {
  const effectiveLimits = { ...DEFAULT_LIMITS, ...limits };
  const cfg = normalizeCourseConfig(chosen);
  const metrics = evaluateCandidate(sealedCorpus, cfg);
  const gate = passesLimits(metrics, effectiveLimits);
  return {
    candidate: { distance: chosen.distance, beats: chosen.beats },
    status: gate.ok ? 'holdout-passed' : 'holdout-failed',
    limits: effectiveLimits,
    gate,
    metrics: summarize(metrics),
    timing: metrics.timingErrors,
    rows: metrics.rows,
  };
}

export function summarize(metrics) {
  return {
    recordings: metrics.recordings,
    positive: metrics.positive,
    negative: metrics.negative,
    falseStopEvents: metrics.falseStopEvents,
    falseStopRecordings: metrics.falseStopRecordings,
    missedLabels: metrics.missedLabels,
    sideErrors: metrics.sideErrors,
    matched: metrics.matched,
    early: metrics.early,
    late: metrics.late,
    maxTimingErrorTicks: metrics.maxTimingErrorTicks,
  };
}

// 端到端决策：校对选型 → 留验一次性复核。
// 任一环节材料不足或未过限，status 即非 adopted，调用方应沿用原赛制。
export function decideCourseThreshold(publicCorpus, sealedCorpus, options = {}) {
  if (!Array.isArray(publicCorpus) || publicCorpus.length === 0) {
    return { status: 'insufficient-public-materials', reason: '缺少公开标注录像' };
  }
  if (!Array.isArray(sealedCorpus) || sealedCorpus.length === 0) {
    return { status: 'insufficient-sealed-materials', reason: '缺少封存留验录像' };
  }
  const selection = selectThreshold(publicCorpus, options);
  if (selection.status !== 'candidate-found') {
    return { status: 'no-public-candidate', selection };
  }
  const validation = validateThreshold(sealedCorpus, selection.chosen, options.limits);
  return {
    status: validation.status === 'holdout-passed' ? 'adopted' : 'holdout-failed',
    selection,
    validation,
  };
}
