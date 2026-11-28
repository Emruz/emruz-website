// Check an emruz-kb checkout (#98) the way the site reads it: every entry valid, keys unique,
// synonyms well formed, no em dashes, answers short. Exits 1 on any problem.
//   npm run kb:check -- ../emruz-kb
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$|\.json$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const coreUrl = new URL('../src/modules/chat/kb-core.ts', import.meta.url).href;
const { readKbFiles } = (await import(coreUrl)) as typeof import('../src/modules/chat/kb-core');

const root = path.resolve(process.argv[2] ?? '../emruz-kb');
const files = new Map<string, Buffer>();
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.set(path.relative(root, p).split(path.sep).join('/'), readFileSync(p));
  }
};
walk(root);
const { entries, synonyms, problems } = readKbFiles(files);
for (const e of entries) {
  if (/—/.test(e.question + e.answer)) problems.push(`entries/${e.key}.md: has an em dash.`);
  if (!e.source) problems.push(`entries/${e.key}.md: no source page.`);
}
console.log(`${root}: ${entries.length} entries, ${synonyms.length} synonym lines.`);
if (problems.length) {
  console.error(problems.map((p) => `  ${p}`).join('\n'));
  process.exit(1);
}
console.log('OK');
