import { RECOVERY_SIDES } from './state.js';

const ATTESTATION_KINDS = Object.freeze(['scored', 'unscored', 'stop', 'start']);

export function makeAttestation(raw = {}) {
  const item = {
    id: raw.id ?? null,
    kind: raw.kind,
    low: raw.low,
    high: raw.high,
    winner: raw.winner ?? null,
  };
  if (!ATTESTATION_KINDS.includes(item.kind)) throw new Error('签认类型不可识别');
  if (!Number.isInteger(item.low) || !Number.isInteger(item.high) || item.low < 0 || item.low > item.high)
    throw new Error('签认拍号范围无效');
  if (item.kind === 'scored' && !RECOVERY_SIDES.includes(item.winner))
    throw new Error('有分停表签认须指明取分方');
  if (item.kind !== 'scored' && item.winner !== null) throw new Error('仅得分签认可记录取分方');
  if (item.id !== null && !Number.isInteger(item.id)) throw new Error('签认标识无效');
  return item;
}

export function makeCheckpoint(raw = {}) {
  const point = { tick: raw.tick, score: [...raw.score] };
  if (!Number.isInteger(point.tick) || point.tick < 0) throw new Error('检查点拍号无效');
  if (point.score.length !== 2 || point.score.some(n => !Number.isInteger(n) || n < 0))
    throw new Error('检查点比分无效');
  return point;
}

export function makeResume(raw = {}) {
  const resume = {
    tick: raw.tick,
    score: [...raw.score],
    clockStopped: Boolean(raw.clockStopped),
    positions: [...raw.positions],
    energy: [...raw.energy],
    seed: raw.seed,
  };
  if (!Number.isInteger(resume.tick) || resume.tick < 0) throw new Error('复赛拍界无效');
  if (resume.score.length !== 2 || resume.score.some(n => !Number.isInteger(n) || n < 0))
    throw new Error('复赛比分无效');
  if (resume.positions.length !== 2 || resume.positions.some(n => typeof n !== 'number'))
    throw new Error('复赛站位无效');
  if (resume.energy.length !== 2 || resume.energy.some(n => !Number.isInteger(n) || n < 0))
    throw new Error('复赛余力无效');
  if (!Number.isInteger(resume.seed) || resume.seed < 0 || resume.seed > 0xffffffff)
    throw new Error('复赛种子无效');
  return resume;
}

export function validateBundle(raw = {}) {
  const bundle = {
    base: raw.base ? { ...raw.base } : {},
    lastCompleteTick: raw.lastCompleteTick ?? 0,
    upperTick: raw.upperTick,
    attestations: (raw.attestations ?? []).map(makeAttestation),
    checkpoints: (raw.checkpoints ?? []).map(makeCheckpoint),
    resume: raw.resume ? makeResume(raw.resume) : null,
  };
  if (!Number.isInteger(bundle.lastCompleteTick) || bundle.lastCompleteTick < 0)
    throw new Error('最后完整拍号无效');
  if (!Number.isInteger(bundle.upperTick) || bundle.upperTick < bundle.lastCompleteTick)
    throw new Error('搜索上界无效');
  if (bundle.base.tick !== undefined && bundle.base.tick !== bundle.lastCompleteTick)
    throw new Error('最后完整状态须位于最后完整拍界');
  if (bundle.resume && bundle.resume.tick !== bundle.upperTick)
    throw new Error('复赛确认须位于复赛拍界（搜索上界）');
  const ids = new Set();
  bundle.attestations.forEach((item, index) => {
    if (item.id === null) item.id = index;
    if (ids.has(item.id)) throw new Error('每项签认只对应一次，标识不得重复');
    ids.add(item.id);
    if (item.high > bundle.upperTick) throw new Error('签认范围越过证据上界');
  });
  const ticks = new Set();
  for (const point of bundle.checkpoints) {
    if (point.tick > bundle.upperTick) throw new Error('比分检查点越过证据上界');
    if (point.tick < bundle.lastCompleteTick) throw new Error('检查点不得落在最后完整拍之前');
    if (ticks.has(point.tick)) throw new Error('同一拍界不得重复设置检查点');
    ticks.add(point.tick);
  }
  return bundle;
}
