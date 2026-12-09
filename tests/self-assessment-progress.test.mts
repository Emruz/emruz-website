// Workbench self-assessments (#156): Admin menu item, answers so far on
// unfinished ones, the Continue rule, and access unchanged. Run: npm test
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});

const sa = await import('../src/content/self-assessment.ts');
const { answerLabel, progressOf, selfContinueHref, categories, inScope, profileQuestions, NOT_SURE } = sa;
const read = (p: string) => readFileSync(p, 'utf8');
const flat = (s: string) => s.replace(/\s+/g, ' ');

// Admin menu: Self-assessments right after Workbench; desktop and phone both render adminLinks
{
  const menu = read('src/components/AccountMenu.tsx');
  const fn = menu.slice(menu.indexOf('export function adminLinks'));
  const wb = fn.indexOf("{ label: 'Workbench', href: '/workbench',");
  const self = fn.indexOf("{ label: 'Self-assessments', href: '/workbench/self',");
  assert.ok(wb > 0 && self > wb, 'Self-assessments is in the Admin menu');
  assert.equal(fn.slice(wb, self).split('\n').length, 2, 'right after Workbench');
  assert.match(fn, /if \(!me\?\.account \|\| !me\.isAdmin\) return \[\];/, 'admins only');
  const header = read('src/components/Header.tsx');
  assert.equal(header.match(/\{admin\.map\(\(item\) =>/g)?.length, 2, 'desktop and phone menus list adminLinks');
}

// Answer labels
{
  assert.equal(answerLabel(undefined), null);
  assert.equal(answerLabel(0), 'Not in place');
  assert.equal(answerLabel(4), 'Fully');
  assert.equal(answerLabel(NOT_SURE), 'Not sure');
}

// Answers so far: profile, then every question in scope, unanswered marked null
{
  const profile = { size: 'small', data: 'basic', team: 'none', dev: 'no' } as const;
  const tier = 1 as const;
  const inTier = categories.flatMap((c) => inScope(c, tier, profile));
  const [a, b] = inTier;
  const p = progressOf({ [a.id]: 3, [b.id]: NOT_SURE }, profile, tier);
  assert.equal(p.profile.length, profileQuestions.length, 'every profile question');
  assert.equal(p.profile.find((q) => q.key === 'size')?.answer, 'Under 100');
  assert.equal(p.profile.find((q) => q.key === 'network')?.answer, null, 'unanswered profile question');
  const qs = p.functions.flatMap((f) => f.categories.flatMap((c) => c.questions));
  assert.deepEqual(qs.map((q) => q.id), inTier.map((q) => q.id), 'every in-scope question, in order');
  assert.equal(qs[0].answer, 'Mostly');
  assert.equal(qs[1].answer, 'Not sure');
  assert.ok(qs.slice(2).every((q) => q.answer === null), 'the rest not answered yet');
  assert.ok(!qs.some((q) => q.id === 'PR.PS-d'), 'questions that do not apply are left out');
  assert.ok(p.functions.every((f) => f.categories.every((c) => c.questions.length)), 'no empty categories');
}

// Continue rule: the customer, and every staff member who can open it
{
  const r = { id: 'a1', account_id: 'cust', performed_by: null as string | null, assigned_to: 'ana' as string | null, status: 'in_progress', deleted_at: null as Date | null };
  const take = '/workbench/self/a1/take';
  assert.equal(selfContinueHref(r, 'cust', 'analyst'), '/assessments/self', 'the customer resumes their own');
  assert.equal(selfContinueHref(r, 'cust', null), '/assessments/self');
  assert.equal(selfContinueHref(r, 'ana', 'analyst'), take, 'assigned analyst continues the customer\'s own');
  assert.equal(selfContinueHref(r, 'boss', 'admin'), take, 'admin');
  assert.equal(selfContinueHref(r, 'lee', 'lead'), take, 'lead');
  assert.equal(selfContinueHref(r, 'other', 'analyst'), null, 'analyst not assigned');
  assert.equal(selfContinueHref(r, 'other', null), null, 'not staff');
  const g = { ...r, performed_by: 'guide' };
  assert.equal(selfContinueHref(g, 'guide', 'analyst'), take, 'the guide');
  assert.equal(selfContinueHref(g, 'cust', 'analyst'), '/assessments/self', 'the customer resumes in their own flow');
  assert.equal(selfContinueHref({ ...g, status: 'completed' }, 'guide', 'analyst'), null, 'not once completed');
  assert.equal(selfContinueHref({ ...g, deleted_at: new Date() }, 'guide', 'analyst'), null, 'not when marked for deletion');
  // The take page and its save action allow the same staff
  const takePage = flat(read('src/app/workbench/self/[id]/take/page.tsx'));
  assert.match(takePage, /if \(!seesAll\(role\) && r\.performed_by !== account\.id && r\.assigned_to !== account\.id\) notFound\(\);/);
  assert.doesNotMatch(takePage, /!r\.performed_by/, 'customer-filled ones open too');
  assert.match(flat(read('src/app/workbench/actions.ts')), /\} else if \(!seesAll\(role\) && row\.performed_by !== account\.id && row\.assigned_to !== account\.id\) \{ throw new Error\('Not found'\);/);
  // Partners: every in-progress row they can see has Continue
  const partnerPage = flat(read('src/app/partner/page.tsx'));
  assert.match(partnerPage, /r\.performed_by === account\.id \|\| r\.assigned_to === account\.id \|\| partner\.admin \? \( <Link href=\{`\/partner\/\$\{r\.id\}\/take`\}/);
}

// Detail page: answers and Continue on unfinished; completed keeps ResultsView
{
  const page = flat(read('src/app/workbench/self/[id]/page.tsx'));
  assert.match(page, /const continueHref = selfContinueHref\(r, account\.id, role\);/);
  assert.match(page, /<Progress answers=\{r\.answers\} profile=\{r\.profile\} tier=\{ig\} \/>/);
  assert.match(page, /\{r\.status === 'completed' \? \( <ResultsView answers=\{r\.answers\}/);
  assert.match(page, /<Link href=\{continueHref\} className=\{btn\}>/);
  const progress = read('src/app/workbench/self/Progress.tsx');
  assert.match(progress, /Not answered yet/);
  assert.doesNotMatch(progress, /Score|overallScore/, 'no score while unfinished');
}

// Workbench list: Continue on each unfinished row the viewer can continue
{
  const list = flat(read('src/app/workbench/self/page.tsx'));
  assert.match(list, /\) : selfContinueHref\(r, account\.id, role\) \? \( <Link href=\{selfContinueHref\(r, account\.id, role\)!\}[^>]*>Continue<\/Link>/);
}

// Access unchanged: admins and leads see all, others only assigned or guided, partners their tenant
{
  const data = flat(read('src/app/workbench/self/data.ts'));
  assert.match(data, /and \(\$\{opts\.all\} or s\.assigned_to = \$\{opts\.accountId\} or s\.performed_by = \$\{opts\.accountId\}\)/);
  assert.match(data, /s\.partner_id = \$\{opts\.partnerId \?\? null\}/);
  const page = flat(read('src/app/workbench/self/[id]/page.tsx'));
  assert.match(page, /const all = seesAll\(role\); const \[r\] = await selfAssessments\(\{ accountId: account\.id, all, id \}\); if \(!r\) notFound\(\);/);
  assert.match(read('src/lib/server/workbench.ts'), /export const seesAll = \(role: string \| null\) => role === 'admin' \|\| role === 'lead';/);
}

console.log('self-assessment progress: ok');
