// 用法：
//   node -I relay-cli.js check <赛制A.json> <赛制B.json> [--out 分歧录像.json]
//   node -I relay-cli.js replay <接力录像v2.json|旧单场录像v1.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { checkEquivalence } from './equivalence.js';
import { replayAny } from './replay.js';

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const kindName = {
  acceptance: '动作受理分歧',
  score: '正式队分分歧',
  finish: '终局结果分歧',
  isomorphic: '结构同构等价',
  'exhaustive-equivalent': '穷尽验证等价',
  inconclusive: '预算内未穷尽（无法定论）',
};

const [command, ...args] = process.argv.slice(2);

if (command === 'check') {
  const outAt = args.indexOf('--out');
  const outPath = outAt >= 0 ? args[outAt + 1] : null;
  const positional = args.filter((_, i) => i !== outAt && (outAt < 0 || i !== outAt + 1));
  if (positional.length !== 2) throw new Error('用法：check <赛制A> <赛制B> [--out 文件]');
  const result = checkEquivalence(readJson(positional[0]), readJson(positional[1]));
  const verdict = result.equivalent === true ? '等价' : result.equivalent === false ? '存在分歧' : '无法定论';
  console.log(`结论：${verdict}（${kindName[result.kind]}）`);
  console.log(`说明：${result.details}`);
  console.log(`搜索：访问联合状态 ${result.exploredStates} 个、候选输入边 ${result.exploredEdges} 条`);
  if (!result.equivalent) {
    console.log(`最少拍数：${result.ticks}`);
    console.log('最后一次输入：', JSON.stringify(result.lastInput));
    console.log('赛制A 末拍：', JSON.stringify(result.lastOutcome.A));
    console.log('赛制B 末拍：', JSON.stringify(result.lastOutcome.B));
    if (outPath) {
      writeFileSync(outPath, JSON.stringify(result.record, null, 2));
      console.log(`双人录像已写出：${outPath}`);
    }
  }
} else if (command === 'replay') {
  if (args.length !== 1) throw new Error('用法：replay <录像文件>');
  const doc = readJson(args[0]);
  if (doc.version === 2 && doc.configs) {
    for (const side of ['A', 'B']) {
      const out = replayAny(doc, side);
      console.log(`--- 赛制 ${side}：受理 ${out.steps.length} 拍，拒绝 ${out.rejected.length} 拍 ---`);
      for (const step of out.steps) {
        console.log(JSON.stringify({
          head: `棒${step.leg}/${step.legTick} ${step.fencers.join(' vs ')}`,
          intents: step.intents, reason: step.reason, endReason: step.endReason ?? null,
          score: step.score,
        }));
      }
      for (const r of out.rejected) console.log('拒绝：', JSON.stringify(r));
      console.log('终局：', JSON.stringify({ phase: out.state.phase, score: out.state.score, victor: out.state.last?.victor ?? null }));
    }
  } else {
    const out = replayAny(doc);
    console.log(`版本：${out.record.version}，受理 ${out.steps.length} 拍`);
    for (const step of out.steps) {
      const who = step.fencers ? `棒${step.leg}/${step.legTick} ${step.fencers.join(' vs ')}` : `拍${step.tick}`;
      console.log(JSON.stringify({
        head: who, intents: step.intents, reason: step.reason,
        endReason: step.endReason ?? null, score: step.score, phase: out.state.phase,
      }));
    }
    for (const r of out.rejected ?? []) console.log('拒绝：', JSON.stringify(r));
    console.log('终局：', JSON.stringify({ phase: out.state.phase, score: out.state.score, victor: out.state.last?.victor ?? null }));
  }
} else {
  throw new Error('未知命令，可用 check / replay');
}
