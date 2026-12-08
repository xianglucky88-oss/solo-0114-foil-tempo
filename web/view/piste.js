import { element, field } from '../common/dom.js';
import { PISTE } from '../../src/match/rules.js';

const leftPercent = point => `${(Number(point) / PISTE * 100).toFixed(3)}%`;

function verdictText(state) {
  const base = state.last?.reason ?? '准备交锋';
  const coin = state.last?.coin;
  if (!coin) return base;
  const ratios = coin.ratios.map(ratio => `${Math.round(ratio * 100)}%`).join('/');
  const finish = coin.finish?.finished
    ? `｜${coin.finish.reason}：夺币 ${coin.collected[0]}∶${coin.collected[1]}${coin.finish.winner === null ? '，平' : coin.finish.winner === 0 ? '，我方胜' : '，对手胜'}`
    : '';
  return `${base}｜移动完成 ${ratios}，拾币 ${coin.pickups.length}，跨门放行 ${coin.crossings.length}${finish}`;
}

function drawCoinLayers(piste, state) {
  if (!state.coin) return;
  for (const gate of state.coin.config.gates) {
    const line = element('span', '', {
      class: 'gate-line',
      title: `双向门线 ${gate.at}；开放时格 ${gate.openCells.join('、')}`,
    });
    line.style.left = leftPercent(gate.at);
    piste.append(line);
  }

  const trace = state.last?.coin?.trace ?? [];
  for (const cell of trace) {
    cell.positions.forEach((point, side) => {
      if (point < 0 || point > PISTE) return;
      const dot = element('span', '', {
        class: `trace-dot ${side === 0 ? 'trace-self' : 'trace-rival'}`,
        title: `第 ${cell.cell} 时格 · ${side === 0 ? '我方' : '对手'} · 位置 ${point}`,
      });
      dot.style.left = leftPercent(point);
      piste.append(dot);
    });
  }

  for (const coin of state.coin.coins) {
    const status = coin.takenBy === null ? '未拾取' : `归${coin.takenBy === 0 ? '我方' : '对手'}（第 ${coin.tick} 拍第 ${coin.cell} 时格）`;
    const marker = element('span', coin.takenBy === null ? '金币' : coin.takenBy === 0 ? '币·我' : '币·对', {
      class: `coin-marker ${coin.takenBy === null ? 'coin-available' : `coin-taken coin-taken-${coin.takenBy}`}`,
      title: `一次性金币 ${coin.at} · ${status}`,
    });
    marker.style.left = leftPercent(coin.at);
    piste.append(marker);
  }
}

export function drawPiste(state) {
  const piste = field('piste');
  piste.replaceChildren();
  drawCoinLayers(piste, state);

  const positions = state.last?.position.every(x => x >= 0 && x <= PISTE) ? state.last.position : state.position;
  const nodes = positions.map((point, side) => {
    const token = element('span', side === 0 ? '我' : '对', { class: `fencer ${side === 0 ? 'self' : 'rival'}` });
    token.style.left = leftPercent(point);
    token.title = `剑道位置 ${point}`;
    return token;
  });
  piste.append(...nodes);
  field('verdict').textContent = verdictText(state);
}
