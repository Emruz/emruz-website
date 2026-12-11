import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DetailHeader, SaveBar } from '@/components';
import { applicants, approvedCount } from '@/lib/server/launch/beta';
import { AUDIENCE_LABEL, AUDIENCES, dollars, isProductKey, NOTICE_DAYS, type OfferPhase } from '@/lib/server/launch/core';
import { licenceList } from '@/lib/server/launch/licences';
import { betaOfferStatus, cardsToRemove, defaultAnnouncement, offerView, reservationList, unannounced } from '@/lib/server/launch/offer';
import { updates } from '@/lib/server/launch/updates';
import { fmtDate } from '@/lib/server/queries';
import { isAdmin, needsStepUp, requireAccount } from '@/lib/server/session';
import { launchNotice, unnotified, waitlistProducts, waitlistStats } from '@/lib/server/waitlist';
import { AI_TOOLS } from '@/lib/launch-shared';
import { btn, danger, input, Notice, ReauthBanner, StatusPill } from '../motiv/ui';
import {
  cancelWholeProject, closeFounderOffer, decideApplicant, newLicenceKey, notifyList, postUpdate, resendFounderAnnouncement, saveProduct, switchOffer,
  toggleProduct,
} from './actions';

export const metadata = { title: 'Launches admin', robots: { index: false } };

const PHASE: Record<OfferPhase, { text: string; tone: 'muted' | 'good' | 'warn' | 'info' | 'bad' }> = {
  off: { text: 'Hidden', tone: 'muted' },
  open: { text: 'Open', tone: 'good' },
  closing: { text: 'Closed: notice window', tone: 'warn' },
  launched: { text: 'Launched: charging', tone: 'info' },
  cancelled: { text: 'Project cancelled', tone: 'bad' },
};

const STATUS: Record<string, string> = {
  reserved: 'Reserved',
  cancelled: 'Cancelled by founder',
  charging: 'Charging',
  payment_due: 'Payment due',
  paid: 'Paid',
  released: 'Released',
  project_cancelled: 'Project cancelled',
};

const h2 = 'text-xl font-bold text-heading mb-3';
const box = 'mb-10 rounded-lg border border-line p-6';
const label = 'block text-sm';
const caption = 'font-semibold text-heading';

export default async function LaunchAdmin({ searchParams }: { searchParams: Promise<{ product?: string; msg?: string; err?: string }> }) {
  const sp = await searchParams;
  const here = `/admin/launch${sp.product ? `?product=${sp.product}` : ''}`;
  const account = await requireAccount(here);
  if (!isAdmin(account)) notFound();
  const locked = needsStepUp(account);

  const products = await waitlistProducts();
  const product = products.find((p) => p.key === (isProductKey(sp.product) ? sp.product : products[0]?.key)) ?? null;
  const [stats, notice, view, reservations, apps, approved, sent, licences] = product
    ? await Promise.all([
        waitlistStats(product.key),
        launchNotice(product.key),
        offerView(product.key),
        reservationList(product.key),
        applicants(product.key),
        approvedCount(product.key),
        updates(product.key),
        licenceList(product.key),
      ])
    : [null, null, null, [], [], 0, [], []];
  const announce = view ? defaultAnnouncement(view.name, view.offer.founder_cents) : null;
  // Sends that fell short and cards still to remove (#125)
  const [listLeft, founderLeft, cardsLeft] = product
    ? await Promise.all([
        notice ? unnotified(product.key) : 0,
        view && (view.phase === 'closing' || view.phase === 'launched') ? unannounced(product.key) : 0,
        view?.phase === 'cancelled' ? cardsToRemove(product.key) : 0,
      ])
    : [0, 0, 0];
  // Beta tester lifetime is a founder offer too (#138)
  const beta = view?.offer.beta_cents ? await betaOfferStatus(view.offer).catch(() => null) : null;

  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin' }, { label: 'Launches' }]}
        title="Launches"
        summary="Waiting lists, founder's offers, beta testers and updates."
      />
      <fieldset disabled={locked} className="contents">
        <section className="py-8">
          <Container>
            {locked && <ReauthBanner next={here} />}
            <Notice msg={sp.msg} error={sp.err === '1'} />

            <nav aria-label="Products" className="mb-8 flex flex-wrap gap-2">
              {products.map((p) => (
                <Link
                  key={p.key}
                  href={`/admin/launch?product=${p.key}`}
                  aria-current={p.key === product?.key ? 'page' : undefined}
                  className={`rounded-full border px-3 py-1 text-sm font-semibold ${p.key === product?.key ? 'border-primary bg-surface-tint text-heading' : 'border-line text-body hover:bg-surface'}`}
                >
                  {p.name}
                </Link>
              ))}
            </nav>

            {product && stats && (
              <>
                {/* ---------- Waiting list ---------- */}
                <h2 className={h2}>{product.name} waiting list</h2>
                <div className={box}>
                  <dl className="mb-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                    <div><dt className="text-body">Confirmed</dt><dd className="text-2xl font-bold text-heading">{stats.confirmed}</dd></div>
                    <div><dt className="text-body">Not confirmed yet</dt><dd className="text-2xl font-bold text-heading">{stats.unconfirmed}</dd></div>
                    <div><dt className="text-body">Left</dt><dd className="text-2xl font-bold text-heading">{stats.left}</dd></div>
                  </dl>
                  <div className="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2">
                    <div>
                      <p className={caption}>By page</p>
                      <ul className="mt-1 text-body">{stats.bySource.map((s) => <li key={s.source}>{s.source}: {s.count}</li>)}</ul>
                    </div>
                    <div>
                      <p className={caption}>Which AI tools</p>
                      <ul className="mt-1 text-body">
                        {stats.byTools.map((s) => <li key={s.ai_tools}>{AI_TOOLS[s.ai_tools as keyof typeof AI_TOOLS] ?? s.ai_tools}: {s.count}</li>)}
                      </ul>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <a href={`/admin/launch/csv?product=${product.key}`} className={btn}>Export CSV</a>
                    <form action={toggleProduct}>
                      <input type="hidden" name="product" value={product.key} />
                      <button className={btn}>{product.active ? 'Pause sign-ups' : 'Open sign-ups'}</button>
                    </form>
                    <span className="text-sm text-body">Sign-ups are {product.active ? 'open' : 'paused'}.</span>
                  </div>
                </div>

                <h3 className="mb-2 text-lg font-bold text-heading">Notify the list at launch</h3>
                {notice && !listLeft ? (
                  <p className="mb-10 text-sm text-body">Sent {fmtDate(notice.sent_at)} to {notice.sent_count} people by {notice.sent_by}. It can only be sent once.</p>
                ) : (
                  <form action={notifyList} className={`${box} max-w-2xl space-y-4`}>
                    <input type="hidden" name="product" value={product.key} />
                    {notice ? (
                      <p role="alert" className="text-sm text-danger-strong">
                        Sent {fmtDate(notice.sent_at)} to {notice.sent_count} people; {listLeft} didn&apos;t get it. Sending again reaches only them.
                      </p>
                    ) : (
                      <p className="text-sm text-body">One email to every confirmed member who hasn&apos;t left. It can only be sent once.</p>
                    )}
                    <label className={label}><span className={caption}>Subject</span>
                      <input name="subject" required maxLength={150} defaultValue={`${product.name} is available`} className={`${input} mt-2 w-full`} />
                    </label>
                    <label className={label}><span className={caption}>Message</span>
                      <textarea name="body" required rows={6} maxLength={20000} className={`${input} mt-2 w-full`} />
                    </label>
                    <label className="flex items-start gap-2 text-sm text-body"><input type="checkbox" name="confirm" value="yes" className="mt-1" /> Send to {notice ? listLeft : stats.confirmed} people now</label>
                    <button className={btn}>Send launch notice</button>
                  </form>
                )}

                {/* ---------- Founder's offer ---------- */}
                {view && announce && (
                  <>
                    <h2 className={h2}>Founder&apos;s offer</h2>
                    <div className={box}>
                      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
                        <StatusPill tone={PHASE[view.phase].tone}>{PHASE[view.phase].text}</StatusPill>
                        <span className="text-body">
                          {dollars(view.offer.founder_cents)} lifetime · {view.taken} of {view.terms.places} places taken · {view.left} left · last day {view.terms.until} (places and last day on <a href="/admin/settings" className="underline">site settings</a>)
                        </span>
                      </div>
                      {view.offer.charge_at && (
                        <p className="mb-4 text-sm text-body">
                          Closed {fmtDate(view.offer.closed_at as Date)} by {view.offer.closed_by}. Cards are charged on {fmtDate(view.offer.charge_at as Date)}.
                          {view.offer.beta_cents && beta?.ends
                            ? ` Beta testers can buy at ${dollars(view.offer.beta_cents)} until ${fmtDate(beta.ends)}, ${beta.sold} of ${beta.places} places sold${beta.open ? '' : ' (closed)'}.`
                            : ''}
                        </p>
                      )}
                      {(view.phase === 'off' || view.phase === 'open') && (
                        <form action={switchOffer} className="mb-2">
                          <input type="hidden" name="product" value={product.key} />
                          <input type="hidden" name="open" value={view.phase === 'off' ? 'true' : 'false'} />
                          <button className={btn}>{view.phase === 'off' ? "Show the founder's offer" : "Hide the founder's offer"}</button>
                        </form>
                      )}
                      {founderLeft > 0 && (
                        <form action={resendFounderAnnouncement} className="space-y-2">
                          <input type="hidden" name="product" value={product.key} />
                          <p role="alert" className="text-sm text-danger-strong">
                            {founderLeft} founders didn&apos;t get the launch announcement. Their cards aren&apos;t charged until {NOTICE_DAYS} days after they do.
                          </p>
                          <button className={btn}>Resend announcement</button>
                        </form>
                      )}
                      {cardsLeft > 0 && (
                        <form action={cancelWholeProject} className="space-y-2">
                          <input type="hidden" name="product" value={product.key} />
                          <input type="hidden" name="confirm" value={`cancel ${product.key}`} />
                          <p role="alert" className="text-sm text-danger-strong">{cardsLeft} saved cards are still to be removed from Stripe.</p>
                          <button className={danger}>Finish removing cards</button>
                        </form>
                      )}
                    </div>

                    {(view.phase === 'off' || view.phase === 'open') && (
                      <form action={closeFounderOffer} className={`${box} max-w-2xl space-y-4`}>
                        <input type="hidden" name="product" value={product.key} />
                        <h3 className="text-lg font-bold text-heading">Close the offer: {product.name} is ready</h3>
                        <p className="text-sm text-body">
                          Sends this announcement to every founder now. Cards are charged automatically {NOTICE_DAYS} days later, on release day.
                          There is no postpone after this.
                        </p>
                        <label className={label}><span className={caption}>Subject</span>
                          <input name="subject" required maxLength={150} defaultValue={announce.subject} className={`${input} mt-2 w-full`} />
                        </label>
                        <label className={label}><span className={caption}>Announcement</span>
                          <span className="block text-body">A small line with their cancel link is added at the bottom.</span>
                          <textarea name="body" required rows={8} maxLength={20000} defaultValue={announce.body} className={`${input} mt-2 w-full`} />
                        </label>
                        <label className="flex items-start gap-2 text-sm text-body">
                          <input type="checkbox" name="confirm" value="yes" className="mt-1" /> The release build is signed, tested and ready to ship in {NOTICE_DAYS} days
                        </label>
                        <button className={btn}>Close offer and announce</button>
                      </form>
                    )}

                    {view.phase !== 'launched' && view.phase !== 'cancelled' && (
                      <form action={cancelWholeProject} className={`${box} max-w-2xl space-y-4 border-danger-line`}>
                        <input type="hidden" name="product" value={product.key} />
                        <h3 className="text-lg font-bold text-danger-strong">Project cancelled</h3>
                        <p className="text-sm text-body">Cancels every reservation, removes every saved card in Stripe and emails each founder. This can&apos;t be undone.</p>
                        <label className={label}><span className={caption}>Type &quot;cancel {product.key}&quot; to confirm</span>
                          <input name="confirm" autoComplete="off" className={`${input} mt-2 w-full`} />
                        </label>
                        <button className={danger}>Cancel the project</button>
                      </form>
                    )}

                    <h3 className="mb-2 text-lg font-bold text-heading">Reservations</h3>
                    <div className="mb-10 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="border-b border-line text-heading"><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Status</th><th className="py-2 pr-4">Price</th><th className="py-2 pr-4">Reserved</th><th className="py-2 pr-4">Charged</th><th className="py-2">Problem</th></tr></thead>
                        <tbody>
                          {reservations.map((r) => (
                            <tr key={r.id} className="border-b border-line text-body">
                              <td className="py-2 pr-4">{r.email}</td>
                              <td className="py-2 pr-4">{STATUS[r.status] ?? r.status}{r.payment_due_since ? ` since ${fmtDate(r.payment_due_since)}` : ''}</td>
                              <td className="py-2 pr-4">{dollars(r.price_cents)}</td>
                              <td className="py-2 pr-4">{fmtDate(r.created_at)}</td>
                              <td className="py-2 pr-4">{fmtDate(r.charged_at)}</td>
                              <td className="max-w-xs py-2 text-danger-strong">
                                {r.charge_error ? `Charge failed ${r.charge_attempts}×: ${r.charge_error}` : ''}
                                {view.offer.closed_at && r.status === 'reserved' && (!r.notice_sent_at || !Number.isFinite(new Date(r.notice_sent_at).getTime())) ? 'No announcement yet' : ''}
                              </td>
                            </tr>
                          ))}
                          {!reservations.length && <tr><td colSpan={6} className="py-3 text-body">No reservations yet.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {/* ---------- Beta ---------- */}
                {product.beta_places ? (
                  <>
                    <h2 className={h2}>Beta applicants</h2>
                    <p className="mb-3 text-sm text-body">{approved} of {product.beta_places} places used. Approving sends the beta licence by email; declined applicants stay on the waiting list.</p>
                    <div className="mb-10 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="border-b border-line text-heading"><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Applied</th><th className="py-2 pr-4">From</th><th className="py-2 pr-4">AI tools</th><th className="py-2 pr-4">What for</th><th className="py-2 pr-4">Status</th><th className="py-2">Last check-in</th></tr></thead>
                        <tbody>
                          {apps.map((a) => (
                            <tr key={a.id} className="border-b border-line align-top text-body">
                              <td className="py-2 pr-4">{a.email}{!a.confirmed_at && <span className="block text-xs text-warning-strong">Email not confirmed</span>}</td>
                              <td className="py-2 pr-4">{fmtDate(a.created_at)}</td>
                              <td className="py-2 pr-4">{a.source ?? ''}</td>
                              <td className="py-2 pr-4">{a.ai_tools ? AI_TOOLS[a.ai_tools as keyof typeof AI_TOOLS] : ''}</td>
                              <td className="max-w-xs py-2 pr-4">{a.beta_use ?? ''}</td>
                              <td className="py-2 pr-4">
                                {a.beta_status === 'applied' ? (
                                  <div className="flex gap-2">
                                    <form action={decideApplicant}>
                                      <input type="hidden" name="product" value={product.key} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="decision" value="approve" />
                                      <button className={btn} disabled={!a.confirmed_at || approved >= product.beta_places!}>Approve</button>
                                    </form>
                                    <form action={decideApplicant}>
                                      <input type="hidden" name="product" value={product.key} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="decision" value="decline" />
                                      <button className={btn}>Decline</button>
                                    </form>
                                  </div>
                                ) : (
                                  <>{a.beta_status === 'approved' ? (a.licence_kind === 'lifetime' ? 'Approved, bought lifetime' : 'Approved') : 'Declined'}</>
                                )}
                              </td>
                              <td className="py-2">{a.last_seen ? fmtDate(a.last_seen) : ''}</td>
                            </tr>
                          ))}
                          {!apps.length && <tr><td colSpan={7} className="py-3 text-body">No applicants yet.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : null}

                {/* ---------- Licences ---------- */}
                {licences.length > 0 && (
                  <>
                    <h2 className={h2}>Licences</h2>
                    <p className="mb-3 text-sm text-body">Keys are stored only as a hash, so they can&apos;t be shown. A new key replaces the old one and frees its computers.</p>
                    <div className="mb-10 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="border-b border-line text-heading"><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Key ends</th><th className="py-2 pr-4">Kind</th><th className="py-2 pr-4">Status</th><th className="py-2 pr-4">Computers</th><th className="py-2 pr-4">Last check-in</th><th className="py-2" /></tr></thead>
                        <tbody>
                          {licences.map((l) => (
                            <tr key={l.id} className="border-b border-line text-body">
                              <td className="py-2 pr-4">{l.email}</td>
                              <td className="py-2 pr-4">{l.key_last4 ?? ''}</td>
                              <td className="py-2 pr-4">{l.kind === 'beta' ? 'Beta' : 'Lifetime'} ({l.source.replace('_', ' ')})</td>
                              <td className="py-2 pr-4">{l.status}{l.expires_at ? `, ends ${fmtDate(l.expires_at)}` : ''}</td>
                              <td className="py-2 pr-4">{l.devices}</td>
                              <td className="py-2 pr-4">{l.last_seen ? fmtDate(l.last_seen) : ''}</td>
                              <td className="py-2">
                                {l.status !== 'revoked' && (
                                  <form action={newLicenceKey}>
                                    <input type="hidden" name="product" value={product.key} /><input type="hidden" name="id" value={l.id} />
                                    <button className={btn}>Send a new key</button>
                                  </form>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {/* ---------- Updates ---------- */}
                <h2 className={h2}>Send an update</h2>
                <form action={postUpdate} className={`${box} max-w-2xl space-y-4`}>
                  <input type="hidden" name="product" value={product.key} />
                  <label className={label}><span className={caption}>Title</span>
                    <input name="title" required maxLength={150} className={`${input} mt-2 w-full`} />
                  </label>
                  <label className={label}><span className={caption}>Message</span>
                    <textarea name="body" required rows={8} maxLength={20000} className={`${input} mt-2 w-full`} />
                  </label>
                  <fieldset>
                    <legend className={`${caption} text-sm`}>Send to</legend>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-body">
                      {AUDIENCES.map((a) => (
                        <label key={a} className="inline-flex items-center gap-2"><input type="checkbox" name="audiences" value={a} /> {AUDIENCE_LABEL[a]}</label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="flex items-start gap-2 text-sm text-body"><input type="checkbox" name="public" value="yes" className="mt-1" /> Also show it on the product page</label>
                  <button className={btn}>Send update</button>
                </form>

                <h3 className="mb-2 text-lg font-bold text-heading">Sent updates</h3>
                <ul className="mb-10 space-y-2 text-sm">
                  {sent.map((u) => (
                    <li key={u.id} className="text-body">
                      <span className="font-semibold text-heading">{u.title}</span> · {fmtDate(u.sent_at)} · {u.audiences.map((a) => AUDIENCE_LABEL[a]).join(', ')} · {u.sent_count} sent{u.is_public ? ' · on the page' : ''}
                    </li>
                  ))}
                  {!sent.length && <li className="text-body">None yet.</li>}
                </ul>
              </>
            )}

            {/* ---------- Products ---------- */}
            <h2 className={h2}>Add or rename a product</h2>
            <form action={saveProduct} className={`${box} max-w-xl space-y-4`}>
              <SaveBar label="Save product" note="A new product's form works once it is saved here." />
              <label className={label}><span className={caption}>Key</span>
                <span className="block text-body">Used by the form, for example motiv-brain. Can&apos;t be changed later.</span>
                <input name="key" required maxLength={40} pattern="[a-z0-9][a-z0-9\-]{0,39}" className={`${input} mt-2 w-full`} />
              </label>
              <label className={label}><span className={caption}>Name</span>
                <input name="name" required maxLength={80} className={`${input} mt-2 w-full`} />
              </label>
              <label className={label}><span className={caption}>Beta places</span>
                <span className="block text-body">Empty for no beta.</span>
                <input name="beta_places" inputMode="numeric" maxLength={4} className={`${input} mt-2 w-full`} />
              </label>
            </form>
          </Container>
        </section>
      </fieldset>
    </>
  );
}
