import Link from 'next/link';
import { notFound } from 'next/navigation';
import LiveSearch from '@/components/LiveSearch';
import { DetailHeader, Container } from '@/components';
import { db } from '@/lib/server/db';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, requireAccount } from '@/lib/server/session';
import { viewAs } from './actions';

export const metadata = { title: 'Accounts', robots: { index: false } };

interface Row {
  id: string;
  email: string;
  name: string | null;
  created_at: Date;
  subs: number;
  providers: string | null;
}

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const account = await requireAccount('/admin/users');
  if (!isAdmin(account)) notFound();
  const q = (await searchParams).q?.trim().toLowerCase() || '';
  const like = `%${q}%`;
  const rows = await db()<Row[]>`
    select a.id, a.email, a.name, a.created_at,
      (select count(*)::int from subscriptions s where s.account_id = a.id) as subs,
      (select string_agg(distinct i.provider, ', ') from identities i where i.account_id = a.id) as providers
    from accounts a
    where ${q} = '' or lower(a.email) like ${like} or lower(coalesce(a.name, '')) like ${like}
      or exists (select 1 from identities i where i.account_id = a.id and lower(coalesce(i.email, '')) like ${like})
    order by a.created_at desc limit 50`;

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin', href: '/admin/motiv' }, { label: 'Accounts' }]}
        title="Accounts"
        summary="Help a customer with their account: email addresses and changes, sign-in methods and security events. View as shows the site as they see it; switching back returns you to your own account."
      />
      <section className="py-8">
        <Container>
          <LiveSearch server placeholder="Search by email or name" className="max-w-xl mb-6" />
          {rows.length === 0 && <p className="text-body">No accounts found.</p>}
          <ul data-search-list className="divide-y divide-line border-y border-line">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-heading">
                    {r.email}
                    {r.name && <span className="text-muted font-normal"> · {r.name}</span>}
                  </p>
                  <p className="text-xs text-muted">
                    Joined {fmtDate(r.created_at)} · {r.subs} subscription{r.subs === 1 ? '' : 's'}
                    {r.providers && ` · signs in with ${r.providers}`}
                  </p>
                </div>
                <span className="flex items-center gap-2">
                  <Link href={`/admin/users/${r.id}`} className="px-3 py-1.5 rounded-lg text-sm font-semibold border border-input hover:bg-surface">
                    Support
                  </Link>
                {r.id === account.id ? (
                  <span className="text-xs text-muted">You</span>
                ) : (
                  <form action={viewAs}>
                    <input type="hidden" name="account" value={r.id} />
                    <button className="px-3 py-1.5 rounded-lg text-sm font-semibold border border-input hover:bg-surface">
                      View as
                    </button>
                  </form>
                )}
                </span>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
