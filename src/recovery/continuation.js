import { cloneState } from './state.js';
import { applyEvent } from './events.js';
import { analyze } from './analyze.js';

// 从复赛点按确认站位与余力开赛；旧威胁及还击权在开剑时失效。
export function openSession(verdict) {
  if (verdict?.kind !== 'resumable') throw new Error('只有 resumable 裁决可开赛');
  const state = cloneState(verdict.boundary);
  state.positions = [...verdict.resume.positions];
  state.energy = [...verdict.resume.energy];
  state.seed = verdict.resume.seed;
  state.threats = [null, null];
  state.riposteUntil = [null, null];
  return {
    evidence: verdict.bundle,
    state,
    startSigned: false,
    events: [],
    closed: false,
    reason: state.clockStopped ? '复赛点处于停表：须由馆员签开剑，签前拒招' : '可提交正式交锋',
  };
}

export function signStart(session) {
  if (session.closed) throw new Error('续录已封档');
  if (!session.state.clockStopped) {
    // 重复开剑不耗拍，也不改变状态。
    return { state: cloneState(session.state), advanced: false, event: null };
  }
  const moved = applyEvent(session.state, { kind: 'start' });
  session.state = moved.state;
  session.events.push(moved.event);
  session.startSigned = true;
  session.reason = '馆员已签开剑';
  return { state: cloneState(session.state), advanced: false, event: moved.event };
}

// 只处理显式提交的事件；不生成陪练动作，不自动推进。
export function submit(session, rawEvent) {
  if (session.closed) throw new Error('续录已封档');
  if (session.state.phase === 'finished') throw new Error('终局后不得交锋或停表');
  if (session.state.clockStopped)
    throw new Error('签前拒招：复赛点停表须先由馆员签开剑，不生成陪练动作、不推进');
  const moved = applyEvent(session.state, rawEvent);
  session.state = moved.state;
  session.events.push(moved.event);
  session.reason = moved.state.phase === 'finished' ? '已首次终局，后续事件一律拒绝' : '已记录一次显式事件';
  return { state: cloneState(session.state), advanced: moved.event.kind === 'exchange', event: moved.event };
}

export function snapshot(session) {
  return { state: cloneState(session.state), events: session.events.map(event => ({ ...event })),
    startSigned: session.startSigned, closed: session.closed, reason: session.reason };
}

// 补证否定原续场后，旧续录可查但不可续打或并入新结果。
export function sealSession(session, reason = '补证否定原续场：旧续录仅可查询') {
  session.closed = true;
  session.reason = reason;
  return snapshot(session);
}

export function archiveSession(session) {
  const sealed = sealSession(session, '旧续录封档：可查依据，不可续打或并入新结果');
  return {
    evidence: session.evidence ?? null,
    sealed,
    inspect() { return JSON.parse(JSON.stringify(this.sealed)); },
  };
}

// 续录重开：可查断档依据，并基于新证据重新裁决；旧档案保持只读。
export function reconsider(archive, newBundle) {
  const old = archive.inspect();
  const verdict = analyze(newBundle);
  return { oldRecord: old, verdict, resumable: verdict.kind === 'resumable' };
}
