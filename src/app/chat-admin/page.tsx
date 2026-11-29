import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Container, DetailHeader } from '@/components';
import { memberOrgs } from '@/modules/chat';
import { requireAccount } from '@/lib/server/session';

export const metadata = { title: 'Chat admin', robots: { index: false } };

// Customer admin (#102): the organizations this account manages.
export default async function ChatAdminHome() {
  const account = await requireAccount('/chat-admin');
  const orgs = account.impersonatedBy ? [] : await memberOrgs(account.id);
  if (orgs.length === 1) redirect(`/chat-admin/${orgs[0].key}`);
  return (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Chat admin' }]} title="Chat admin" summary="The website chats you manage." />
      <section className="py-8">
        <Container>
          {orgs.length === 0 ? (
            <p className="text-gray-700">You don&apos;t manage a chat yet. If someone invited you, open the link in their email while signed in with the address it was sent to.</p>
          ) : (
            <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
              {orgs.map((o) => (
                <li key={o.key} className="flex items-center justify-between p-4">
                  <Link href={`/chat-admin/${o.key}`} className="font-semibold text-blue-700 hover:underline">{o.name}</Link>
                  <span className="text-sm text-gray-600">
                    {o.suspended && <span className="mr-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Suspended</span>}
                    {o.role}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Container>
      </section>
    </>
  );
}
