import { Container, DetailHeader } from '@/components';
import { orgLeads } from '@/modules/chat';
import { fmtDate } from '@/lib/server/queries';
import { btn } from '@/app/admin/motiv/ui';
import { member, orgPath } from '../../member';

export const metadata = { title: 'Leads', robots: { index: false } };

// Confirmed leads and call requests from this organization's sites (#102).
export default async function OrgLeadsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const { ctx } = await member(org, orgPath(org, '/leads'));
  const leads = await orgLeads(ctx, 200);
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Chat admin', href: '/chat-admin' }, { label: ctx.orgName, href: orgPath(org) }, { label: 'Leads' }]} title="Leads" summary="People who left their details or asked for a call in the chat, after confirming their email." />
      <section className="py-8">
        <Container className="space-y-4">
          <a href={orgPath(org, '/leads/export')} className={btn}>Download CSV</a>
          <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
            {leads.length === 0 && <li className="p-4 text-sm text-gray-700">No leads yet.</li>}
            {leads.map((l) => (
              <li key={l.id} className="p-4 text-sm">
                <p className="font-semibold text-gray-900">
                  {l.name} · <a href={`mailto:${l.email}`} className="text-blue-700 hover:underline">{l.email}</a>
                  {l.company && ` · ${l.company}`}
                </p>
                <p className="text-gray-600">
                  {fmtDate(l.created_at)} · {l.kind === 'call' ? 'Call request' : 'Lead'} · {l.topic} · {l.site}
                </p>
                {l.note && <p className="mt-1 text-gray-800">{l.note}</p>}
                {l.question && <p className="mt-1 text-gray-600">Asked: {l.question}</p>}
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
