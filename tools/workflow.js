import assert from 'node:assert/strict';
import { cases } from '../src/demo/checks.js';
import { certifyCases } from '../src/demo/certify-checks.js';
import { boutCertifyCases } from '../src/demo/bout-certify-checks.js';

const all = { ...cases, ...certifyCases, ...boutCertifyCases };
const selected = process.argv[2];
if (selected === undefined) throw new Error('请指定工作流标识');
const names = selected === 'all' ? Object.keys(all) : [selected];
for (const name of names) {
  if (!Object.hasOwn(all, name)) throw new Error(`未知工作流 ${name}`);
  const output = await all[name](assert);
  console.log(JSON.stringify({ workflow: name, ...output }));
}
