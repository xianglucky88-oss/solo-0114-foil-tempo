// 认证判灯器录像：复现待判与裁决。
// 未结算拍用开剑版接线；已结算拍按当时签发与结算证据重演；后来换线签发只给新比赛使用。
import { initial } from '../match/initial.js';
import { certifiedBeat, resolveFrozen } from './bout.js';

// 开剑版签发结论随录像冻结，后续换线不影响本录像。
export function createCertifiedBout(config, certification, stateOverride = {}) {
  if (!certification?.certified) throw new Error('判灯器未签发，拒绝开剑');
  return {
    version: 2,
    openingCertification: certification,
    state: { ...initial(config), ...stateOverride },
    moves: [],
    journal: [], // { tick, status: 'settled'|'pending', certificationId, delayOptions }
  };
}

// 录入一拍（双方意图）。冻结后拒收新招。
export function playBeat(bout, leftIntent, rightIntent) {
  const next = certifiedBeat(bout.state, [leftIntent, rightIntent], bout.openingCertification);
  bout.moves.push({ left: leftIntent, right: rightIntent });
  if (next.phase === 'frozen') {
    bout.state = next;
    bout.journal.push({
      tick: next.frozen.tick,
      status: 'pending',
      certificationId: bout.openingCertification.id ?? null,
    });
    return bout;
  }
  bout.state = next;
  bout.journal.push({
    tick: next.last.tick,
    status: 'settled',
    certificationId: next.last.settledWith.certificationId,
    delayOptions: next.last.settledWith.delayOptions,
  });
  return bout;
}

// 待判拍补证解冻：原拍只结算一次。
export function settlePending(bout, reissued) {
  if (bout.state.phase !== 'frozen') throw new Error('当前无待判拍');
  const next = resolveFrozen(bout.state, null, reissued);
  if (next.phase === 'frozen') return bout; // 冲突或失去资格时仍待判
  const entry = bout.journal.find(j => j.status === 'pending');
  entry.status = 'settled';
  entry.certificationId = reissued.id ?? null;
  entry.delayOptions = next.last.settledWith.delayOptions;
  bout.state = next;
  return bout;
}

// 重开放证录像：用随录像冻结的开剑版接线复现全部拍，待判停在冻结态。
export function replayCertified(document) {
  if (document?.version !== 2 || !Array.isArray(document.moves)) throw new Error('认证录像版本或回合表无效');
  const bout = createCertifiedBout(document.config, document.openingCertification, document.initialState ?? {});
  const steps = [];
  for (const move of document.moves) {
    if (bout.state.phase === 'frozen') throw new Error('待判拍未结算，录像停在冻结态');
    playBeat(bout, move.left, move.right);
    steps.push(bout.state.phase === 'frozen' ? bout.state.frozen : bout.state.last);
    if (bout.state.phase === 'frozen') break;
  }
  return { state: bout.state, steps, journal: bout.journal };
}
