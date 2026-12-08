import { freshState, competitiveKey } from './state.js';
import { applyEvent } from './events.js';

export function replay(initialState, events) {
  let state = freshState(initialState);
  const trace = [];
  for (const raw of events) {
    const moved = applyEvent(state, raw);
    state = moved.state;
    trace.push({ event: moved.event, state });
  }
  return { state, trace };
}

// 从复赛点按原停表状态重演开剑和交锋。
export function replayFrom(resumeState, events) {
  return replay(resumeState, events);
}

// 比较竞技状态；威胁纪元因重新开剑而重置，不纳入一致性。
export function sameCompetitiveState(left, right) {
  return competitiveKey(left) === competitiveKey(right);
}

export function verifyReplay(startState, prefixEvents, continuationEvents) {
  const fromScratch = replay(startState, [...prefixEvents, ...continuationEvents]);
  const prefix = replay(startState, prefixEvents);
  const fromBreak = replay(prefix.state, continuationEvents);
  const consistent = sameCompetitiveState(fromScratch.state, fromBreak.state);
  return {
    consistent,
    fromScratch: fromScratch.state,
    fromBreak: fromBreak.state,
    reason: consistent ? '停表复赛从断点与从头重演一致' : '断点重演与从头重演的竞技状态不一致',
  };
}

// 完整旧录像照常：不允许断段隐藏事件，直接全量重放。
export function replayComplete(document) {
  if (!document || document.version !== 1 || !Array.isArray(document.events))
    throw new Error('完整录像版本或事件表无效');
  return replay(document.initial, document.events);
}
