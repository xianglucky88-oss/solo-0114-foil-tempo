import { sample } from '../training/rng.js';
import { HAND_SIZE } from './rules.js';

// 为一次局间生成双方候选卡。候选由开赛种子确定性派生，
// 取盐与实际交锋拍区间错开，不干扰对手按拍重演的随机序列。
export function dealHands(workOrder, seed, deal) {
  if (!Number.isInteger(deal) || deal < 0) throw new Error('局间序号无效');
  return [0, 1].map(side => {
    const pool = workOrder.cards.filter(card => card.side === side);
    if (pool.length === 0) throw new Error('工单缺少候选卡');
    const ranked = pool
      .map((card, index) => ({ card, n: sample(seed, 1000 + deal * 53 + side * 17 + index * 7) }))
      .sort((a, b) => (a.n === b.n ? a.card.id - b.card.id : a.n - b.n));
    return ranked.slice(0, Math.min(HAND_SIZE, ranked.length)).map(entry => entry.card);
  });
}

// 自动陪练确认：从候选中选效力分最高者，同分取最小编号。
export function autoPick(hand) {
  if (!Array.isArray(hand) || hand.length === 0) throw new Error('候选卡为空');
  return hand.reduce((best, card) =>
    card.power > best.power || (card.power === best.power && card.id < best.id) ? card : best).id;
}
