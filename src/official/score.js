import { clock } from './clock.js';
export function scoreAfter(config, oldScore, tick, verdict) {
  const score = [...oldScore];
  if (verdict.winner !== null) score[verdict.winner]++;
  const finished = score.some(n => n >= config.goal) || clock(config, tick) === 0;
  const victor = finished && score[0] !== score[1] ? Number(score[1] > score[0]) : null;
  return { score, finished, victor };
}
