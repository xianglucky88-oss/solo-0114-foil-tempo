import { freshState, stateKey, competitiveKey } from './state.js';
import { applyEvent } from './events.js';

const MAX_WORLDS = 2000;
const MAX_NODES = 50000;

function eventForAttestation(att) {
  if (att.kind === 'scored') return { kind: 'exchange', winner: att.winner, costs: [0, 0] };
  if (att.kind === 'unscored') return { kind: 'exchange', winner: null, costs: [0, 0] };
  return { kind: att.kind };
}

function coversUnused(attestations, used, boundary, kinds) {
  // 只有范围覆盖当前边界的同类签认，才会屏蔽同边界的隐藏事件；
  // 留给未来边界的签认不得阻断当前合法的停表/开剑。
  return attestations.some(att => !used.has(att.id) && kinds.includes(att.kind)
    && att.low <= boundary && boundary <= att.high);
}

export function solve(bundle, options = {}) {
  const maxWorlds = options.maxWorlds ?? MAX_WORLDS;
  const maxNodes = options.maxNodes ?? MAX_NODES;
  const base = freshState({ tick: bundle.lastCompleteTick, ...bundle.base });
  const worlds = { terminal: [], continuation: [] };
  const seen = new Set();
  let nodes = 0;
  let truncated = false;

  const checkpointAt = tick => bundle.checkpoints.find(point => point.tick === tick) ?? null;
  const scoreMatches = (state, point) => point && state.score[0] === point.score[0] && state.score[1] === point.score[1];

  const basePoint = checkpointAt(base.tick);
  if (basePoint && !scoreMatches(base, basePoint))
    return { worlds, truncated: false, contradiction: '最后完整状态与比分检查点矛盾' };

  function remember(world) {
    const key = competitiveKey(world.endState);
    const bucket = world.endState.phase === 'finished' ? worlds.terminal : worlds.continuation;
    if (bucket.some(item => competitiveKey(item.endState) === key)) return true;
    if (bucket.length >= maxWorlds) { truncated = true; return false; }
    bucket.push(world);
    return true;
  }

  const maxHaltEpochs = bundle.attestations.filter(att => att.kind === 'stop').length
    + bundle.attestations.filter(att => att.kind === 'scored').length
    + 1;
  const maxStartEpochs = bundle.attestations.filter(att => att.kind === 'start').length + 1;

  function visit(state, used, adjudicated, history) {
    if (truncated) return;
    if ((state.haltEpoch ?? 0) > maxHaltEpochs || (state.threatEpoch ?? 0) > maxStartEpochs) return;
    if (++nodes > maxNodes) { truncated = true; return; }
    const key = stateKey(state, used, adjudicated);
    if (seen.has(key)) return;
    seen.add(key);

    const point = checkpointAt(state.tick);
    if (point && !scoreMatches(state, point)) return;

    const expired = bundle.attestations.some(att => {
      if (used.has(att.id)) return false;
      const boundary = att.kind === 'stop' || att.kind === 'start' ? state.tick : state.tick + 1;
      return att.high < boundary;
    });
    if (expired) return;

    if (state.tick === bundle.upperTick) {
      if (used.size === bundle.attestations.length)
        remember({ events: history, endState: state });
      return;
    }
    if (state.phase === 'finished') {
      // 首次终局即封盘；上界之后不可能再出现比赛事件。
      if (used.size === bundle.attestations.length)
        remember({ events: history, endState: state });
      return;
    }

    const nextTick = state.tick + 1;
    const candidates = [];

    // 签认事件：每项签认最多用一次，且必须落在其拍号或拍后间隔范围内。
    for (const att of bundle.attestations) {
      if (used.has(att.id)) continue;
      if (att.kind === 'stop' || att.kind === 'start') {
        if (att.low <= state.tick && state.tick <= att.high)
          candidates.push({ att, event: eventForAttestation(att), boundary: state.tick });
      } else if (!adjudicated.has(nextTick) && att.low <= nextTick && nextTick <= att.high
        && !state.clockStopped) {
        candidates.push({ att, event: eventForAttestation(att), boundary: nextTick });
      }
    }
    // 未标完整的拍或拍后间隔，才允许未录入的合法事件。
    const incomplete = state.tick > bundle.lastCompleteTick;
    if (incomplete && state.clockStopped
      && !coversUnused(bundle.attestations, used, state.tick, ['start'])) {
      candidates.push({ event: { kind: 'start' }, boundary: state.tick });
    }
    if (incomplete && !state.clockStopped
      && !coversUnused(bundle.attestations, used, state.tick, ['stop'])) {
      candidates.push({ event: { kind: 'stop' }, boundary: state.tick });
    }
    if (nextTick > bundle.lastCompleteTick && !state.clockStopped && !adjudicated.has(nextTick)
      && !coversUnused(bundle.attestations, used, nextTick, ['scored', 'unscored'])) {
      candidates.push({ event: { kind: 'exchange', winner: null, costs: [0, 0] }, boundary: nextTick });
      candidates.push({ event: { kind: 'exchange', winner: 0, costs: [0, 0] }, boundary: nextTick });
      candidates.push({ event: { kind: 'exchange', winner: 1, costs: [0, 0] }, boundary: nextTick });
    }

    for (const candidate of candidates) {
      let moved;
      try {
        moved = applyEvent(state, candidate.event);
      } catch {
        continue; // 非法顺序（如跑表中开剑）直接舍弃
      }
      const nextUsed = new Set(used);
      const nextAdjudicated = new Set(adjudicated);
      if (candidate.att) nextUsed.add(candidate.att.id);
      if (moved.event.kind === 'exchange') {
        if (nextAdjudicated.has(nextTick)) continue; // 每拍至多一次裁决
        nextAdjudicated.add(nextTick);
      }
      visit(moved.state, nextUsed, nextAdjudicated, [...history, moved.event]);
      if (truncated) return;
    }
  }

  visit(base, new Set(), new Set(), []);
  return { worlds, truncated, contradiction: null };
}
