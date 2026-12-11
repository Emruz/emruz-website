import Link from 'next/link';
import LegalPage, { COPYRIGHT_YEAR, LEGAL_CONTACT, LEGAL_PARTY } from '@/components/LegalPage';

export const metadata = {
  title: 'Motiv license agreement (EULA)',
  description: 'The end user license agreement for the Motiv desktop app.',
};

export default function EulaPage() {
  return (
    <LegalPage
      title="Motiv license agreement"
      summary="The end user license agreement (EULA) for the Motiv desktop app."
      updated="11 December 2026"
      path="/motiv/eula"
      parent={{ label: 'Motiv', href: '/motiv' }}
    >
      <p>
        This agreement is between you and {LEGAL_PARTY} (&quot;the publisher&quot;). By installing or using Motiv you
        agree to it. If you use Motiv for an organization, you agree on its behalf. Buying and managing Pro is also
        covered by the <Link href="/terms">terms of service</Link>.
      </p>

      <h2>1. License</h2>
      <p>
        The publisher grants you a personal, non-exclusive, non-transferable, revocable license to install and use
        Motiv on computers you own or control.
      </p>
      <ul>
        <li>The free features may be used without charge.</li>
        <li>
          Pro features require an active subscription and may be used only by its holder, on no more computers
          than the subscription allows (two unless your plan says otherwise).
        </li>
        <li>
          With Pro, Motiv checks in with emruz.com when you register a computer and about once a day after that. If a
          monthly or annual plan can&apos;t check in, Pro keeps working for a limited time, then pauses until the next
          successful check-in. A lifetime plan doesn&apos;t pause.
        </li>
        <li>
          Motiv also connects to emruz.com to check for updates (you can turn this off in About Motiv), to report
          whether an update installed, and to send a crash report, problem report or feature suggestion only when
          you choose to. What each connection sends is in the <Link href="/motiv/privacy">Motiv privacy policy</Link>.
        </li>
      </ul>

      <h2>2. Restrictions</h2>
      <p>Except where the law allows it despite this restriction, you may not:</p>
      <ul>
        <li>copy, modify, translate or create derivative works of Motiv;</li>
        <li>reverse engineer, decompile or disassemble it;</li>
        <li>rent, lend, resell, sublicense or redistribute it;</li>
        <li>share subscription IDs beyond your allowed computers;</li>
        <li>remove, disable or work around license checks or other technical limits; or</li>
        <li>use Motiv to break the law or anyone&apos;s rights, including privacy and recording laws.</li>
      </ul>

      <h2>3. Recording and consent</h2>
      <p>
        Many places require the consent of everyone in a conversation before it is recorded, and some treat
        voiceprints as biometric data that needs consent. You are responsible for telling participants, getting any
        consent the law requires, and following your organization&apos;s policies before you record a meeting or save
        someone&apos;s voiceprint.
      </p>

      <h2>4. Your data and AI providers</h2>
      <p>
        Motiv runs on your computer. The publisher doesn&apos;t receive your recordings, transcripts, summaries or
        meeting details; see the <Link href="/motiv/privacy">Motiv privacy policy</Link>. If you choose a cloud AI
        provider for summaries or chat, transcript text is sent to that provider under your own agreement with them,
        and the publisher isn&apos;t responsible for their service. AI output can be wrong or incomplete; review it
        before you rely on it.
      </p>

      <h2>5. Open-source components</h2>
      <p>
        Parts of Motiv come from Meetily Community Edition and other open-source libraries. Only that code is under
        the MIT License or its own open-source license, which this agreement doesn&apos;t limit. Their notices are
        included with the app and published in the{' '}
        <a href="https://github.com/Emruz/motiv-releases/blob/main/THIRD-PARTY-NOTICES.md">Motiv third-party notices</a>.
      </p>

      <h2>6. Updates</h2>
      <p>
        The publisher may release updates that fix, change, add or remove features. Some updates may be needed to keep
        using Pro or to keep connecting to emruz.com. Updates are downloaded from GitHub and their signature is
        checked before they are installed.
      </p>

      <h2>7. Ownership and copyright</h2>
      <p>
        Motiv is licensed, not sold. Motiv © {COPYRIGHT_YEAR} {LEGAL_PARTY}. All rights reserved. The publisher and its
        licensors keep all rights in Motiv, including its code, design, name and logo, except the rights this agreement
        grants you. Motiv and the Motiv logo are trademarks of the publisher.
      </p>
      <p>
        Motiv is proprietary software, in both its free and Pro features. It is based on Meetily Community Edition
        v0.5.0 by Zackriya Solutions. The MIT License applies only to the code that came from Meetily, not to Motiv as
        a whole; that code remains under its license, and its copyright notice is included with the app.
      </p>

      <h2>8. No warranty</h2>
      <p>
        Motiv is provided &quot;as is&quot;, without warranty of any kind. To the extent the law allows, the publisher
        disclaims all implied warranties, including merchantability, fitness for a particular purpose and
        non-infringement, and doesn&apos;t promise that Motiv will be error-free, uninterrupted, or that recordings or
        transcripts will be complete or accurate. Keep backups of anything important.
      </p>

      <h2>9. Limitation of liability</h2>
      <p>
        To the extent the law allows, the publisher isn&apos;t liable for indirect, incidental, special or
        consequential damages, or for lost data, profits or business. Total liability is limited to the amount you paid
        for Motiv in the 12 months before the claim, or $50 if you paid nothing.
      </p>

      <h2>10. Termination</h2>
      <p>
        This license ends automatically if you breach it. Pro features stop when a subscription ends, is
        cancelled or is revoked; free features and your existing meetings keep working while this license is in
        effect. You may end it at any time by uninstalling Motiv.
      </p>

      <h2>11. Export and government use</h2>
      <p>
        You may not use or export Motiv in breach of US export laws or sanctions. Motiv is commercial computer software;
        government users receive only the rights in this agreement.
      </p>

      <h2>12. Law</h2>
      <p>
        This agreement is governed by the laws of the State of California, USA, with disputes resolved in the courts of
        Santa Clara County, California. If any part is unenforceable, the rest still applies.
      </p>

      <h2>Contact</h2>
      <p>
        {LEGAL_PARTY}, Santa Clara, California, USA. <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>
      </p>
    </LegalPage>
  );
}
