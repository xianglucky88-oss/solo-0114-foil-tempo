import { ACTIONS } from '../match/actions.js';
import { prepareAttacks } from '../exchange/attack.js';

// 课程对一拍经过的结构化观察。所有判定只读取公开经过（双方意图、引擎结算），
// 不读取任何未公开输入，也不修改录像文档。
//
// 动作分类（对应题面观望规则）：
//  - active   : 距离内有真实触及机会的合法攻击（被挡、或仅因对手退避落空也算）→ 中断该方观望
//  - whiff    : 攻击但没有真实触及机会（空挥）→ 不算主动，不中断，按观望拍累计
//  - refusal  : 拒招（本拍主动退步拒接）→ 不推进观望计数，也不中断
//  - watch    : 其余非攻击动作（进步试探、整备、格挡等）→ 推进观望计数
export function classifySide(prevState, side, intents, last) {
  const intent = intents[side];
  const opponentIntent = intents[1 - side];
  const attacks = prepareAttacks(prevState, intents);
  const attack = attacks[side] ?? null;
  const blocked = Boolean(last.blocked?.[side]);
  const distance = last.distance;

  if (attack) {
    if (hasRealTouchOpportunity(attack, blocked, distance, opponentIntent)) {
      return { category: 'active', kind: intent.kind, line: intent.line, attack, blocked, distance };
    }
    return { category: 'whiff', kind: intent.kind, line: intent.line, attack, blocked, distance };
  }

  if (intent.kind === 'retreat') {
    return { category: 'refusal', kind: intent.kind, line: intent.line, distance };
  }
  return { category: 'watch', kind: intent.kind, line: intent.line, distance };
}

// 真实触及机会的几何判定，与引擎 contact/parry 的 reach 尺度一致：
//  1) 已被格挡：格挡成立本身要求 distance <= reach+0.4 且节奏达标，机会真实；
//  2) 拍末间距在攻击 reach 内：剑尖可及；
//  3) 否则若差距仅来自对手本拍退步（retreat 的 move=-1，间距被拉大 1 尺），
//     回退该退步增量后仍在 reach 内，即“仅因对手退避落空”。
export function hasRealTouchOpportunity(attack, blocked, distance, opponentIntent) {
  if (blocked) return true;
  if (distance <= attack.reach) return true;
  const opponentMove = ACTIONS[opponentIntent.kind]?.move ?? 0;
  if (opponentMove < 0) {
    const retreatWidening = -opponentMove;
    if (distance - retreatWidening <= attack.reach) return true;
  }
  return false;
}

export function observeBeat(prevState, intents, last) {
  const officialHalt = Boolean(last.halt);
  return {
    tick: last.tick,
    distance: last.distance,
    officialHalt,
    officialReason: last.reason ?? null,
    sides: [0, 1].map(side => classifySide(prevState, side, intents, last)),
  };
}
