import assert from 'node:assert/strict';
import { recoveryCases } from '../src/demo/recovery-checks.js';

const selected = process.argv[2];
if (selected === undefined) throw new Error('请指定断录复赛工作流标识');
const names = selected === 'all' ? Object.keys(recoveryCases) : [selected];
for (const name of names) {
  if (!Object.hasOwn(recoveryCases, name)) throw new Error(`未知断录复赛工作流 ${name}`);
  const output = await recoveryCases[name](assert);
  console.log(JSON.stringify({ workflow: name, ...output }));
}
