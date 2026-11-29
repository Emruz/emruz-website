import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader, SaveBar } from '@/components';
import { OPERATOR_DAYS, operatorOrgs } from '@/modules/chat';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { Notice, ReauthBanner, StatusPill } from '../motiv/ui';
import { createOrgAction } from './actions';

export const metadata = { title: 'Chat customers', robots: { index: false } };

const input = 'mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm';

// Chat operator (#105): every organization that runs the chat, its usage, and new customers set up by hand.
export default async function ChatOperator({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await searchParams;
  const account = await requireAccount('/admin/chat');
  if (!isAdmin(account) || account.impersonatedBy) notFound();
  const locked = needsStepUp(account);
  const orgs = await operatorOrgs();
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Chat customers' }]}
        title="Chat customers"
        summary={`Every organization that runs the chat. Questions and confirmed leads are for the last ${OPERATOR_DAYS} days.`}
      />
      <section className="py-8">
        <Container className="space-y-8">
          {locked && <ReauthBanner next="/admin/chat" />}
          <Notice msg={sp.msg} error={!!sp.err} />
          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-gray-700">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Organization</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Created</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Sites</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Bots</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Entries</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Members</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Questions</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Leads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {orgs.map((o) => (
                  <tr key={o.key}>
                    <td className="px-4 py-3">
                      <Link href={`/admin/chat/${o.key}`} className="font-semibold text-blue-700 hover:underline">{o.name}</Link>
                      <span className="ml-2 font-mono text-xs text-gray-500">{o.key}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-700">{fmtDate(o.created_at)}</td>
                    <td className="px-4 py-3">
                      {o.kind === 'host' ? <StatusPill tone="info">Emruz</StatusPill> : o.active ? <StatusPill tone="good">Active</StatusPill> : <StatusPill tone="bad">Suspended</StatusPill>}
                    </td>
                    <td className="px-4 py-3 text-right">{o.sites}</td>
                    <td className="px-4 py-3 text-right">{o.bots}</td>
                    <td className="px-4 py-3 text-right">{o.kind === 'host' ? 'emruz-kb' : `${o.entries} in ${o.kbs}`}</td>
                    <td className="px-4 py-3 text-right">{o.members}</td>
                    <td className="px-4 py-3 text-right">{o.questions}</td>
                    <td className="px-4 py-3 text-right">{o.leads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-gray-900">New customer</h2>
            <p className="mt-1 text-sm text-gray-700">For a customer onboarded by hand. The first owner gets an invitation by email and sets up sites and bots in Chat admin.</p>
            <form action={createOrgAction} className="mt-4 max-w-3xl space-y-5">
              <fieldset disabled={locked} className="space-y-5">
                <SaveBar label="Create and invite" note="Creates the organization and emails the owner." />
                <div className="grid gap-5 sm:grid-cols-3">
                  <div>
                    <label htmlFor="o-key" className="text-sm font-semibold text-gray-900">Key</label>
                    <input id="o-key" name="key" required pattern="[a-z0-9][a-z0-9-]{0,39}" maxLength={40} className={`${input} font-mono`} aria-describedby="o-key-help" />
                    <p id="o-key-help" className="mt-1 text-xs text-gray-500">Lowercase. It can&apos;t change later.</p>
                  </div>
                  <div>
                    <label htmlFor="o-name" className="text-sm font-semibold text-gray-900">Name</label>
                    <input id="o-name" name="name" required maxLength={80} className={input} />
                  </div>
                  <div>
                    <label htmlFor="o-owner" className="text-sm font-semibold text-gray-900">First owner&apos;s email</label>
                    <input id="o-owner" name="owner" type="email" required maxLength={254} className={input} />
                  </div>
                </div>
              </fieldset>
            </form>
          </div>
        </Container>
      </section>
    </>
  );
}
