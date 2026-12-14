import Link from 'next/link';
import LegalPage, { COPYRIGHT_YEAR, LEGAL_CONTACT, LEGAL_PARTY, SECURITY_CONTACT, SUPPORT_CONTACT, WHITEDOG_LEGAL_URL } from '@/components/LegalPage';

export const metadata = {
  title: 'Terms of service',
  description: 'Terms for using emruz.com, Emruz accounts, Motiv subscriptions, Motiv Brain reservations, Emruz kits and Emruz Suite.',
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      summary="The terms for using emruz.com, your Emruz account, Motiv subscriptions, Motiv Brain reservations, Emruz kits and Emruz Suite."
      updated="13 December 2026"
      path="/terms"
    >
      <p>
        These terms are an agreement between you and {LEGAL_PARTY} (&quot;Emruz&quot;, &quot;we&quot;,
        &quot;us&quot;). They apply when you use emruz.com, create an account, buy a Motiv subscription, reserve or test Motiv Brain, or buy Emruz kits or Emruz Suite. If you
        use them for an organization, you agree on its behalf and confirm you have authority to do so. Use of the
        Motiv app itself is also governed by the <Link href="/motiv/eula">Motiv license agreement (EULA)</Link>, and
        our <Link href="/privacy">privacy policy</Link> explains how we handle personal information.
      </p>

      <h2>1. Using emruz.com</h2>
      <p>
        You may use the site to learn about Emruz, contact us, and manage your account and purchases. Don&apos;t
        misuse it: no attempts to break in, overload or disrupt it, scrape it at scale, or use it to send spam or
        unlawful content.
      </p>
      <p>
        Information on the site about our services is general and isn&apos;t professional advice for your situation.
        Consulting and managed security services are provided only under a separate written agreement, which governs
        those services instead of these terms.
      </p>

      <h3>Managed security services</h3>
      <p>
        EDR, MDR, XDR, ΔDR and the individual managed security services on this site are WhiteDog Cyber services that
        Emruz resells; they are not Emruz products. Their use is governed by
        your service agreement with Emruz and by WhiteDog Cyber&apos;s terms and conditions, available at{' '}
        <a href={WHITEDOG_LEGAL_URL}>{WHITEDOG_LEGAL_URL.replace('https://', '')}</a>. If those terms conflict with
        your agreement with Emruz, your agreement with Emruz controls as between you and us.
      </p>

      <h2>2. Your account</h2>
      <p>
        Keep your sign-in methods secure and your email address current; we send important notices there. You are
        responsible for activity in your account. Tell us at <a href={`mailto:${SECURITY_CONTACT}`}>{SECURITY_CONTACT}</a>{' '}
        if you think someone else has used it. To give support, Emruz administrators can view your account as you see
        it; that access is logged.
      </p>

      <h2 id="motiv">3. Motiv subscriptions</h2>
      <h3>Plans</h3>
      <table>
        <thead>
          <tr>
            <th>Plan</th>
            <th>Price</th>
            <th>Billing</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Monthly</td><td>$9 per month</td><td>Renews automatically every month</td></tr>
          <tr><td>Annual</td><td>$99 per year</td><td>Renews automatically every year</td></tr>
          <tr><td>Founder lifetime</td><td>$299 once</td><td>One payment, no renewal; limited places, sold until its closing date</td></tr>
        </tbody>
      </table>
      <p>
        Prices are in US dollars. Sales tax, VAT or GST is added at checkout where it applies. Payments are processed
        by Stripe.
      </p>

      <h3>Automatic renewal</h3>
      <p>
        Monthly and annual subscriptions renew automatically at the end of each period, charged to your payment
        method, until you cancel. We&apos;ll email you a receipt for each charge. If we change the price of your plan,
        we&apos;ll email you at least 30 days before it applies to your next renewal, and you can cancel before then.
      </p>

      <h3>Cancelling</h3>
      <p>
        Cancel any time from your <Link href="/account">account page</Link> (Billing &amp; receipts). Pro
        stays on until the end of the period you&apos;ve paid for, then stops. Cancelling doesn&apos;t delete
        anything in Motiv; free features and your meetings keep working.
      </p>

      <h3>Refunds</h3>
      <p>
        If Motiv Pro isn&apos;t right for you, email <a href={`mailto:${SUPPORT_CONTACT}`}>{SUPPORT_CONTACT}</a>{' '}
        within 14 days of your first purchase of a plan for a full refund. Renewals aren&apos;t refunded, but you can
        cancel at any time to stop the next one. A refund ends the subscription and Pro stops. Nothing here limits
        a refund right you have under the law where you live.
      </p>
      <p>
        Consumers in the EU and the UK have a legal right to withdraw from an online purchase within 14 days of the
        contract. Our 14-day full refund covers that right and doesn&apos;t ask you to pay for the days you used. To
        withdraw, email <a href={`mailto:${SUPPORT_CONTACT}`}>{SUPPORT_CONTACT}</a> with your name, email and the
        purchase; a clear statement is enough and no form is needed. The same applies to Motiv Brain, the kits and
        Emruz Suite.
      </p>

      <h3 id="lifetime">Lifetime plan</h3>
      <p>
        Every lifetime plan Emruz sells is a founder offer. Each one has a limited number of places and a closing date,
        both shown where it is sold, and stops selling when its places run out or after its closing date, whichever
        comes first. Emruz may add places or move the closing date; it won&apos;t sell a lifetime plan after the offer
        has closed. A lifetime plan you already hold is not affected when the offer closes.
      </p>
      <p>
        When you start a lifetime checkout, a place is held for you for 9 minutes; the payment page shows when the
        hold ends. If you pay after that and the last places sold in the meantime, we refund your payment in full
        automatically and tell you by email. No licence is issued for a refunded payment.
      </p>
      <p>
        A lifetime plan is a perpetual licence. Pro does not expire and keeps working after Emruz ends support
        for Motiv, without a check-in. While Motiv is supported, Emruz releases updates for it without further payment.
        Emruz will give at least 12 months&apos; written notice before ending support. If Emruz stops trading, it will
        give as much notice as it reasonably can. After support ends, Motiv receives no further updates or security
        fixes. A lifetime plan is subject to the same rules as other plans, including the limits below.
      </p>

      <h3>Computers and check-in</h3>
      <p>
        Each subscription can be used on up to two computers at a time unless your plan says otherwise. You can
        remove a computer from your account page to free its place. Motiv checks in with emruz.com about once a day to
        keep Pro on. For monthly and annual plans, if it can&apos;t reach us, Pro keeps working for a while and
        then pauses until it connects again. Lifetime Pro does not pause. Subscription IDs are personal to the subscriber and must not be shared beyond your computers.
      </p>

      <h3>Suspension and revocation</h3>
      <p>We may end a subscription or a lifetime licence, without refund, if:</p>
      <ul>
        <li>it is shared, resold or used on more computers than allowed;</li>
        <li>someone tries to get around Motiv&apos;s license checks;</li>
        <li>a payment is obtained by fraud; or</li>
        <li>it is used in serious breach of these terms or the EULA.</li>
      </ul>
      <p>
        A lifetime licence can be ended for misuse only while Motiv support runs. A refund or a chargeback ends the
        licence, and any subscription is cancelled. When we end a subscription for misuse, we cancel it so that it
        does not renew, and no refund is due.
      </p>
      <p>
        Where it&apos;s reasonable, we&apos;ll tell you first and give you a chance to fix the problem. Revoking
        Pro never deletes your meetings; free features keep working.
      </p>

      <h3>Changes to Motiv</h3>
      <p>
        We improve Motiv over time and may add, change or remove features. If we stop offering Motiv Pro, we&apos;ll
        give subscribers at least 60 days&apos; notice and refund the unused part of any prepaid monthly or annual
        period.
      </p>

      <h2 id="brain">4. Motiv Brain reservations and beta</h2>
      <p>
        Motiv Brain is not released yet. These terms cover reserving a founder&apos;s licence and taking part in the
        beta before release. After release, a Motiv Brain lifetime licence follows the{' '}
        <a href="#lifetime">lifetime plan</a> terms above, with up to three computers per licence.
      </p>

      <h3>Founder&apos;s reservation</h3>
      <ul>
        <li>
          A reservation saves your card with Stripe, our payment provider. Nothing is charged when you reserve.
        </li>
        <li>
          By reserving, you authorize Emruz to charge that card once, for the reserved price plus any sales tax, on
          release day. The price shown when you reserve is locked.
        </li>
        <li>
          The founder&apos;s licence is a founder offer, like every lifetime plan: places are limited, and reservations
          close on the closing date shown on the Motiv Brain page or when the places run out, whichever comes first.
          One reservation per email address; reserving again with the same email replaces the
          saved card.
        </li>
        <li>
          When Motiv Brain is ready, we email you. Your card is charged seven days after that email, on release
          day. We don&apos;t promise a release date.
        </li>
        <li>
          You can cancel at no cost any time before the charge, from the link in our emails or by writing to{' '}
          <a href={`mailto:${SUPPORT_CONTACT}`}>{SUPPORT_CONTACT}</a>. Cancelling removes the saved card.
        </li>
        <li>
          If the charge fails, we email you a link to pay. Your place and price are held for 14 days, then the place
          is released and the reservation ends.
        </li>
        <li>
          If we decide not to release Motiv Brain, we cancel every reservation, remove the saved cards and tell you.
          Nothing is charged.
        </li>
        <li>
          After the charge, your licence key arrives by email. You can ask for a full refund within 14 days of the
          charge by writing to <a href={`mailto:${SUPPORT_CONTACT}`}>{SUPPORT_CONTACT}</a>; a refund ends the licence.
        </li>
      </ul>

      <h3>Command-line beta</h3>
      <ul>
        <li>The beta is free, by invitation, and limited in places. We decide who takes part.</li>
        <li>
          Beta software is a preview. It is provided as is, may have errors, and may change or stop at any time.
          Keep your own backups.
        </li>
        <li>
          A beta licence ends 14 days after release unless you buy the beta tester&apos;s lifetime licence in that
          time; we email you on release day and before the end. The beta tester&apos;s lifetime licence is a founder
          offer like every lifetime plan: it has limited places and a closing date, and stops selling when either runs
          out, even inside those 14 days. When the beta licence ends, the command-line version stops
          working. Your vault files stay yours and stay readable.
        </li>
        <li>Beta licence keys are personal and must not be shared.</li>
      </ul>

      <h2 id="kits">5. Emruz kits</h2>
      <p>
        Emruz kits are sets of skills for AI apps, served from the emruz.com kits server to the apps you connect with
        your Emruz account. Prices are shown on the <Link href="/kits">kits page</Link> and at checkout, in US dollars,
        with sales tax, VAT or GST added where it applies. Payments are processed by Stripe.
      </p>
      <p>
        The Free Kit is a set of 2 to 3 skills from every kit, free to use with an Emruz account. The Emruz Kit Pass
        is every kit in one purchase, including packs added after you buy. Free Kit users get help through the
        documentation and self-serve pages; email support is for paying customers.
      </p>

      <h3>One-time purchase</h3>
      <p>
        A one-time purchase gives you the kit as of the release you bought, with no renewal. To get later releases,
        subscribe. A one-time purchase of a kit doesn&apos;t count toward the price of the Emruz Kit Pass.
      </p>

      <h3>Subscription</h3>
      <p>
        A subscription is billed monthly or yearly and renews automatically, charged to your payment method, until you
        cancel. It always includes the latest release. Cancel any time from your account; access continues to the end
        of the period you paid for, then the kit stops working. Free skills keep working. You can switch to another
        kit or to the Emruz Kit Pass from your account; Stripe charges or credits the difference for the rest of the
        period.
      </p>

      <h3 id="kits-lifetime">Founder lifetime</h3>
      <p>
        The kits founder lifetime is a single payment for the Emruz Kit Pass. It includes every release of every pack while
        Emruz offers the kits, including packs added after you buy, with no further payments. Like every lifetime plan
        (see <a href="#lifetime">Lifetime plan</a>), it is a founder offer with limited places and closes on the date shown on
        the kits page, or sooner if the places run out. Buying it does not cancel a kits subscription; cancel that
        from your account.
      </p>
      <p>
        The founder lifetime is for one person. It can be used from a limited number of connected apps at a time,
        shown on the kits page and at checkout; to connect another app, disconnect one from your account. Support is
        by email and the emruz.com website, on a best-effort basis, with no response time promised. If Emruz stops
        offering the kits, you keep running what you have (see <a href="#kits-end">End of service</a>), support ends,
        and no refund is due.
      </p>

      <h3>One person per purchase</h3>
      <p>
        Each purchase is for one person, linked to the Emruz account that bought it. It must not be shared, resold or
        used by others; each team member buys their own.
      </p>

      <h3>Refunds</h3>
      <p>
        Every kits purchase, including the founder lifetime and the first payment of a subscription, has a 14-day
        money-back guarantee: if you&apos;re not satisfied, you get a full refund when you ask within 14 days of buying.{' '}
        <Link href="/contact?topic=kits">Contact us</Link> to ask for one. Access to that purchase ends when it is
        refunded. Renewals and plan switches aren&apos;t refunded, but you can cancel a subscription at any time to stop
        the next renewal. Nothing here limits a refund right you have under the law where you live.
      </p>

      <h3 id="kits-end">End of service</h3>
      <p>
        The kits run from the emruz.com kits server, so they stop working if that server stops. Emruz will give at least
        12 months&apos; written notice before it stops offering the kits. Before the server shuts down, Emruz will give
        one-time and lifetime buyers a download of the skill files for every release they own, so those releases keep
        working without the emruz.com server. If Emruz stops trading, it will give as much notice as it reasonably can.
        Subscriptions end at shutdown, and we refund the unused part of any prepaid period.
      </p>

      <h3>Suspension</h3>
      <p>
        We may end access to a kit, without refund, if it is shared or resold, if someone tries to get around the
        kits server&apos;s sign-in or access checks, if a payment is obtained by fraud, or if it is used in serious
        breach of these terms. A chargeback ends access to that purchase. Where it&apos;s reasonable, we&apos;ll tell
        you first and give you a chance to fix the problem.
      </p>

      <h3>Not advice</h3>
      <p>
        The kits are tools. Their output is not legal, compliance or security advice, and you are responsible for
        checking it and for how you use it.
      </p>

      <h2 id="suite">6. Emruz Suite</h2>
      <p>
        Emruz Suite is Motiv Pro, Motiv Brain and Kit Pass (every Emruz kit, including packs added later) in one
        purchase, for one person. You get one subscription ID for Motiv Pro and Motiv Brain, and the kits on the Emruz
        account you buy with. Motiv Brain is not released yet: the suite is sold from its release, and before that only
        as a founder&apos;s reservation.
      </p>
      <table>
        <thead>
          <tr>
            <th>Plan</th>
            <th>Price</th>
            <th>Billing</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Monthly</td><td>$29 per month</td><td>Renews automatically every month</td></tr>
          <tr><td>Yearly</td><td>$279 per year</td><td>Renews automatically every year</td></tr>
          <tr><td>Founder lifetime</td><td>$799 once</td><td>Reserved now, charged at Motiv Brain&apos;s release; limited places, reserved until its closing date</td></tr>
        </tbody>
      </table>
      <ul>
        <li>
          <strong>Renewals and cancelling.</strong> Monthly and yearly plans renew and cancel as in{' '}
          <Link href="#motiv">Motiv subscriptions</Link>. Cancelling ends Motiv Pro, Motiv Brain and the kits together at
          the end of the period you paid for.
        </li>
        <li>
          <strong>Refunds.</strong> You can ask for a full refund within 14 days of your first purchase, or of the founder
          charge, by writing to <a href={`mailto:${SUPPORT_CONTACT}`}>{SUPPORT_CONTACT}</a>. Renewals aren&apos;t
          refunded. A refund or chargeback ends all three products. Nothing here limits a refund right you have under
          the law where you live.
        </li>
        <li>
          <strong>Founder lifetime.</strong> It is a founder offer like every lifetime plan, reserved on the same terms as
          a <a href="#brain">Motiv Brain founder&apos;s reservation</a>: nothing is charged until Motiv Brain is released,
          you can cancel at no cost before the charge, and the price is locked. Once paid, Motiv Pro and Motiv Brain
          follow the <a href="#lifetime">lifetime plan</a> terms and the kits follow the{' '}
          <a href="#kits-lifetime">kits founder lifetime</a> terms, including its limit on connected apps.
        </li>
        <li>
          <strong>Computers and accounts.</strong> The subscription ID works on the same number of computers as a Motiv
          Pro subscription. The kits belong to the Emruz account that bought the suite and must not be shared.
        </li>
        <li>
          <strong>End of service.</strong> If Emruz stops offering one of the three products, you keep what you have of it
          with no further updates, like every Emruz product: <a href="#lifetime">Motiv</a> and Motiv Brain as in section 3,
          and <a href="#kits-end">the kits</a> as in section 5. The other two carry on as before.
        </li>
        <li>
          <strong>Suspension.</strong> The suspension and revocation terms of each product apply. Ending the suite for
          misuse ends all three products.
        </li>
      </ul>

      <h2>7. Copyright and trademarks</h2>
      <p>
        © {COPYRIGHT_YEAR} {LEGAL_PARTY}. All rights reserved. The content, design and code of emruz.com, and the Motiv
        software, are protected by copyright. You may view the site and print or save pages for your own reference;
        any other copying, reproduction, distribution or reuse requires our written permission.
      </p>
      <p>
        Emruz, Motiv and their logos are trademarks of {LEGAL_PARTY}. WhiteDog Cyber and its product names are
        trademarks of WhiteDog Cyber. Other names and logos (including Microsoft, Google, Apple, Stripe, Zoom and
        Teams) belong to their owners and are used only to identify their products, without implying endorsement.
      </p>
      <p>
        Motiv includes open-source software, including Meetily Community Edition (MIT License), which remains under
        its own license. These terms don&apos;t give you any rights in our copyrights or trademarks except to use the
        site and Motiv as described here and in the EULA. If you send us feedback, we may use it without obligation to
        you.
      </p>
      <p>
        If you believe content on the site infringes your copyright, email{' '}
        <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a> with the work, where it appears, and your contact
        details.
      </p>

      <h2>8. Disclaimers</h2>
      <p>
        The site, Motiv and the kits are provided &quot;as is&quot; and &quot;as available&quot;. To the extent the law allows,
        we disclaim all implied warranties, including merchantability, fitness for a particular purpose and
        non-infringement. AI-generated summaries, transcripts and answers can be wrong or incomplete; check anything
        important.
      </p>

      <h2>9. Limitation of liability</h2>
      <p>
        To the extent the law allows, Emruz isn&apos;t liable for indirect, incidental, special, consequential or
        punitive damages, or for lost profits, revenue or data. Our total liability for any claim about the site, Motiv or
        the kits is limited to the total amount you paid us in the 6 months before the claim. Some places don&apos;t
        allow these limits, so they may not all apply to you.
      </p>

      <h2>10. Ending these terms</h2>
      <p>
        You can stop using the site and close your account at any time by emailing us. We may suspend or close
        accounts that break these terms. Sections that by their nature should survive (such as payment owed,
        disclaimers and limits of liability) continue after these terms end.
      </p>

      <h2>11. Law and disputes</h2>
      <p>
        These terms are governed by the laws of the State of California, USA, without regard to conflict-of-law rules.
        Disputes will be resolved in the state or federal courts located in Santa Clara County, California, and you and
        we consent to their jurisdiction. If you are a consumer, you keep the protections the law where you live gives
        you, and you can bring a claim in the courts there.
      </p>

      <h2>12. Changes to these terms</h2>
      <p>
        We may update these terms. We&apos;ll post the new version here and update the date above, and we&apos;ll email
        account holders about material changes before they take effect. Continuing to use the site or your
        subscription after that means you accept the new terms.
      </p>

      <h2>13. Contact</h2>
      <p>
        {LEGAL_PARTY}, Santa Clara, California, USA. <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>
      </p>
    </LegalPage>
  );
}
