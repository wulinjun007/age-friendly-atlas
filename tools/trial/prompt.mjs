// 把事实表填进提示词模板，得到每个样本的完整提示词。
// 用法：node tools/trial/prompt.mjs <样本目录>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('用法：node tools/trial/prompt.mjs <样本目录>'); process.exit(2); }
const template = readFileSync(new URL('../../trial/prompt.template.md', import.meta.url), 'utf8');
for (const name of ['pro', 'elder']) {
  const text = template.replace('{{FACTS}}', readFileSync(join(dir, `${name}.facts.txt`), 'utf8'));
  writeFileSync(join(dir, `${name}.prompt.txt`), text);
  console.log(`${name}.prompt.txt  ${text.length} 个字符`);
}
