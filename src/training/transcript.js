import { initial } from '../match/initial.js';
import { advance } from './advance.js';
import { applyBreakDecision, beginBreak } from '../match/breaks.js';

export function replay(document) {
  if (document?.version !== 1 || !Array.isArray(document.moves) || document.moves.length > 180)
    throw new Error('录像版本或回合表无效');
  const breakEvents = Array.isArray(document.breaks) ? document.breaks : [];
  let previousBreakTick = 0;
  for (const event of breakEvents) {
    if (!event || !Number.isInteger(event.tick) || event.tick < 1 || event.tick > document.moves.length)
      throw new Error('休息决定的停点拍号无效');
    if (event.tick <= previousBreakTick) throw new Error('休息决定须按停点先后排列');
    previousBreakTick = event.tick;
  }

  let state = initial(document.config);
  const steps = [];
  const moves = [];
  let eventIndex = 0;

  const applyDueBreaks = () => {
    while (eventIndex < breakEvents.length && breakEvents[eventIndex].tick <= state.tick) {
      const event = breakEvents[eventIndex];
      eventIndex += 1;
      // 同拍已结束比赛时，原规则结算优先；提前终局后不再安排后续休息。
      if (state.phase !== 'finished') state = applyBreakDecision(state, event);
    }
  };

  for (const raw of document.moves) {
    state = advance(state, raw);
    moves.push(state.last.intents[0]);
    steps.push(state.last);
    applyDueBreaks();
  }

  const pendingBreak = document.activeBreak ?? document.pendingBreak ?? null;
  if (pendingBreak && state.phase !== 'finished') {
    state = beginBreak(state, pendingBreak);
  }

  return {
    state,
    steps,
    record: {
      version: 1,
      config: state.config,
      moves,
      breaks: state.breakDecisions.map(decision => ({ index: decision.index, tick: decision.tick })),
      activeBreak: state.activeBreak ? { index: state.activeBreak.index, tick: state.activeBreak.tick } : null,
    },
  };
}
