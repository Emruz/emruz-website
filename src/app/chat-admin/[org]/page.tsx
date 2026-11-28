import Link from 'next/link';
import { Container, DetailHeader } from '@/components';
import { orgKbs, orgReview } from '@/modules/chat';
import { Notice } from '@/app/admin/motiv/ui';
import { kbPath, member, orgPath } from '../member';

export const metadata = { title: 'Chat admin', robots: { index: false } };

// An organization's chat (#102): its knowledge bases, what needs review, leads and people.
export default async function OrgHome({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const { ctx } = await member(org, orgPath(org));
  const [kbs, review] = await Promise.all([orgKbs(ctx), orgReview(ctx)]);
  const t = review.totals;
  const waiting = review.questions.length + review.lowRated.length;
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Chat admin', href: '/chat-admin' }, { label: ctx.orgName }]}
        title={`${ctx.orgName} chat`}
        summary={`Last 30 days: ${t.questions} questions, ${t.answered} answered, ${t.up} rated helpful, ${t.down} not, ${t.leads} leads.`}
      />
      <section className="py-8">
        <Container className="space-y-8">
          <Notice msg={sp.msg} error={!!sp.err} />
          <div className="grid gap-4 sm:grid-cols-4">
            <Link href={orgPath(org, '/review')} className="rounded-xl border border-gray-200 p-5 hover:border-blue-300">
              <p className="text-2xl font-bold text-gray-900">{waiting}</p>
              <p className="text-sm text-gray-700">to review</p>
            </Link>
            <Link href={orgPath(org, '/leads')} className="rounded-xl border border-gray-200 p-5 hover:border-blue-300">
              <p className="text-2xl font-bold text-gray-900">{t.leads}</p>
              <p className="text-sm text-gray-700">leads in 30 days</p>
            </Link>
            <Link href={orgPath(org, '/settings')} className="rounded-xl border border-gray-200 p-5 hover:border-blue-300">
              <p className="text-2xl font-bold text-gray-900">Settings</p>
              <p className="text-sm text-gray-700">sites, bots and routes</p>
            </Link>
            {ctx.role === 'owner' ? (
              <Link href={orgPath(org, '/people')} className="rounded-xl border border-gray-200 p-5 hover:border-blue-300">
                <p className="text-2xl font-bold text-gray-900">People</p>
                <p className="text-sm text-gray-700">invite and manage</p>
              </Link>
            ) : (
              <div className="rounded-xl border border-gray-200 p-5">
                <p className="text-2xl font-bold text-gray-900">Editor</p>
                <p className="text-sm text-gray-700">your role</p>
              </div>
            )}
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Knowledge bases</h2>
            {kbs.length === 0 ? (
              <p className="mt-2 text-sm text-gray-700">No knowledge bases yet. Emruz sets them up with your bots.</p>
            ) : (
              <ul className="mt-3 divide-y divide-gray-200 rounded-xl border border-gray-200">
                {kbs.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                    <Link href={kbPath(org, k.key)} className="font-semibold text-blue-700 hover:underline">{k.name}</Link>
                    <span className="text-sm text-gray-600">
                      {k.live ? `Live ${k.live}${k.hold ? ' (held)' : ''}` : 'Nothing published'} · {k.entries} entries
                      {k.draftChanges > 0 && ` · ${k.draftChanges} draft change${k.draftChanges === 1 ? '' : 's'}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}
