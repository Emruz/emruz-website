import { notFound } from 'next/navigation';
import { Container, DetailHeader, SaveBar } from '@/components';
import { synonymsToText } from '@/lib/server/chat/core';
import { DRAFT } from '@/lib/server/kb/core';
import { currentVersion } from '@/lib/server/kb/store';
import { db } from '@/lib/server/db';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { Notice, ReauthBanner } from '../../motiv/ui';
import { saveSynonymsForm } from '../actions';

export const metadata = { title: 'Synonyms', robots: { index: false } };

// Synonyms (#97, #98): synonyms.txt in emruz-kb. A question word matches its whole line.
export default async function Synonyms({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/admin/faq/synonyms');
  if (!isAdmin(account)) notFound();
  const locked = needsStepUp(account);
  const current = await currentVersion();
  const rows = await db()<{ version: string; synonyms: { term: string; synonyms: string[] }[] }[]>`
    select version, synonyms from kb_versions where version in (${DRAFT}, ${current ?? DRAFT})`;
  const syn = (rows.find((r) => r.version === DRAFT) ?? rows[0])?.synonyms ?? [];
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Knowledge base', href: '/admin/faq' }, { label: 'Synonyms' }]}
        title="Synonyms"
        summary="Words that mean the same thing in a question. A word on a line matches every word on that line. Saved to the draft."
      />
      <section className="py-8">
        <Container>
          {locked && <ReauthBanner next="/admin/faq/synonyms" />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <form action={saveSynonymsForm} className="max-w-3xl space-y-4">
            <SaveBar label="Save to draft" note="One line per word: word: synonym, synonym. Single words only." />
            <label htmlFor="synonyms" className="block text-sm font-semibold text-gray-800">Synonyms</label>
            <textarea
              id="synonyms"
              name="synonyms"
              rows={Math.min(30, syn.length + 4)}
              defaultValue={synonymsToText(syn)}
              disabled={locked}
              className="w-full px-3 py-2 border border-gray-300 rounded-md font-mono text-sm"
            />
          </form>
        </Container>
      </section>
    </>
  );
}
