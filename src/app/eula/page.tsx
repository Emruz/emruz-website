import Link from 'next/link';
import LegalPage, { COPYRIGHT_YEAR, LEGAL_CONTACT, LEGAL_PARTY } from '@/components/LegalPage';
import { ASSISTANT_NAME } from '@/lib/brand';
import { legalHref } from '@/content/legal';

// One license agreement for every Emruz product (#184): a section per product, then the terms
// shared by all of them. The Motiv section is the former /motiv/eula, unchanged in substance.

export const metadata = {
  title: 'License agreement (EULA)',
  description: 'The end user license agreement for Motiv, Motiv Brain, Emruz kits, the chat and Partner Workbench.',
};

export default function EulaPage() {
  return (
    <LegalPage
      title="License agreement"
      summary="The end user license agreement (EULA) for Emruz products, with a section for each product."
      updated="14 December 2026"
      path="/eula"
      sections
    >
      <p>
        This agreement is between you and {LEGAL_PARTY} (&quot;the publisher&quot;). It covers Motiv, Motiv Brain, Emruz
        kits, the {ASSISTANT_NAME} chat and Partner Workbench. Each product has its own section below, and the{' '}
        <a href="#shared">terms for every product</a> follow them. By installing or using a product you agree to this
        agreement, including that product&apos;s section. If you use a product for an organization, you agree on its
        behalf. Buying and managing a subscription or license is also covered by the{' '}
        <Link href="/terms">terms of service</Link>. If this agreement and the terms of service differ, the terms of
        service apply.
      </p>

      <h2 id="motiv">Motiv</h2>
      <h3>License</h3>
      <p>
        The publisher grants you a personal, non-exclusive, non-transferable, revocable license to install and use
        Motiv on computers you own or control.
      </p>
      <ul>
        <li>The free features may be used without charge.</li>
        <li>
          Pro features require an active subscription and may be used only by its holder, on no more computers
          than the subscription allows (two unless your plan says otherwise). Don&apos;t share subscription IDs beyond
          your allowed computers.
        </li>
        <li>
          With Pro, Motiv checks in with emruz.com when you register a computer and about once a day after that. If a
          monthly or annual plan can&apos;t check in, Pro keeps working for a limited time, then pauses until the next
          successful check-in. A lifetime plan doesn&apos;t pause.
        </li>
        <li>
          Motiv also connects to emruz.com to check for updates (you can turn this off in About Motiv), to report
          whether an update installed, and to send a crash report, problem report or feature suggestion only when
          you choose to. What each connection sends is in the <Link href={legalHref('privacy', 'motiv')}>Motiv section of the privacy policy</Link>.
        </li>
      </ul>

      <h3>Recording and consent</h3>
      <p>
        Many places require the consent of everyone in a conversation before it is recorded, and some treat
        voiceprints as biometric data that needs consent. You are responsible for telling participants, getting any
        consent the law requires, and following your organization&apos;s policies before you record a meeting or save
        someone&apos;s voiceprint.
      </p>

      <h3>Your data and AI providers</h3>
      <p>
        Motiv runs on your computer. The publisher doesn&apos;t receive your recordings, transcripts, summaries or
        meeting details; see the <Link href={legalHref('privacy', 'motiv')}>privacy policy</Link>. If you choose a cloud AI
        provider for summaries or chat, transcript text is sent to that provider under your own agreement with them,
        and the publisher isn&apos;t responsible for their service. AI output can be wrong or incomplete; review it
        before you rely on it.
      </p>

      <h3>Open-source components</h3>
      <p>
        Parts of Motiv come from Meetily Community Edition and other open-source libraries. Only that code is under
        the MIT License or its own open-source license, which this agreement doesn&apos;t limit. Their notices are
        included with the app and published in the{' '}
        <a href="https://github.com/Emruz/motiv-releases/blob/main/THIRD-PARTY-NOTICES.md">Motiv third-party notices</a>.
      </p>
      <p>
        Motiv is proprietary software, in both its free and Pro features. It is based on Meetily Community Edition
        v0.5.0 by Zackriya Solutions. The MIT License applies only to the code that came from Meetily, not to Motiv as
        a whole; that code remains under its license, and its copyright notice is included with the app. Motiv and the
        Motiv logo are trademarks of the publisher.
      </p>

      <h3>Updates</h3>
      <p>
        The publisher may release updates that fix, change, add or remove features. Some updates may be needed to keep
        using Pro or to keep connecting to emruz.com. Updates are downloaded from GitHub and their signature is
        checked before they are installed.
      </p>

      <h3>When Pro ends</h3>
      <p>
        Pro features stop when a subscription ends, is cancelled or is revoked; free features and your existing
        meetings keep working while this license is in effect.
      </p>

      <h2 id="brain">Motiv Brain</h2>
      <p>
        Motiv Brain is in beta and not released yet. This section covers the beta: the <code>brain</code> command-line
        tool given to beta testers. After release, a Motiv Brain license follows this agreement and the{' '}
        <Link href="/terms#brain">Motiv Brain terms</Link> in the terms of service.
      </p>
      <ul>
        <li>
          The publisher grants you a personal, non-exclusive, non-transferable, revocable license to install and use
          the beta on computers you own or control, for your own notes, while the beta runs.
        </li>
        <li>
          Beta software can change, lose features or have errors. Your vault is plain Markdown in a folder you own;
          keep your own copies and backups of anything important.
        </li>
        <li>
          Your notes are yours. The publisher doesn&apos;t receive them and claims no rights in them; see the{' '}
          <Link href={legalHref('privacy', 'brain')}>privacy policy</Link>.
        </li>
        <li>
          Backups go to a git repository on a host you choose, under your own agreement with that host. The
          publisher has no access to it, isn&apos;t a party to that agreement and isn&apos;t responsible for that
          service.
        </li>
        <li>Open-source libraries in Motiv Brain remain under their own licenses, which this agreement doesn&apos;t limit.</li>
      </ul>

      <h2 id="kits">Emruz kits</h2>
      <p>
        Emruz kits are sets of skills for AI apps, served from the emruz.com kits server to the apps you connect with
        your Emruz account. Buying, refunds, the limit on connected apps and what happens if the kits end are in the{' '}
        <Link href="/terms#kits">kits terms</Link> of the terms of service.
      </p>
      <ul>
        <li>
          The publisher grants the holder of the Emruz account a personal, non-exclusive, non-transferable, revocable
          license to read the kit skills that account has, including the Free Kit, through the apps connected to it,
          and to use them, and what you make with them, in your own work.
        </li>
        <li>
          Don&apos;t share your account or your kits, and don&apos;t resell, republish or redistribute the skills or
          their text, in whole or in part.
        </li>
        <li>Don&apos;t get around the kits server&apos;s sign-in, access checks or rate limits.</li>
        <li>
          The kits are tools. Their output is not legal, compliance or security advice, and you are responsible for
          how you use it.
        </li>
      </ul>

      <h2 id="chat">{ASSISTANT_NAME} chat</h2>
      <p>
        The {ASSISTANT_NAME} chat apps are not released yet. Their license terms will be added here when they are.
      </p>

      <h2 id="workbench">Partner Workbench</h2>
      <p>Partner Workbench is not released yet. Its terms will be added here when it is.</p>

      <h2 id="shared">Terms for every product</h2>

      <h3>Restrictions</h3>
      <p>Except where the law allows it despite this restriction, you may not:</p>
      <ul>
        <li>copy, modify, translate or create derivative works of a product;</li>
        <li>reverse engineer, decompile or disassemble it;</li>
        <li>rent, lend, resell, sublicense or redistribute it;</li>
        <li>remove, disable or work around license checks or other technical limits; or</li>
        <li>use a product to break the law or anyone&apos;s rights, including privacy and recording laws.</li>
      </ul>

      <h3>Ownership and copyright</h3>
      <p>
        The products are licensed, not sold. © {COPYRIGHT_YEAR} {LEGAL_PARTY}. All rights reserved. The publisher and its
        licensors keep all rights in the products, including their code, content, design, names and logos, except the
        rights this agreement grants you.
      </p>

      <h3>No warranty</h3>
      <p>
        Each product is provided &quot;as is&quot;, without warranty of any kind. To the extent the law allows, the
        publisher disclaims all implied warranties, including merchantability, fitness for a particular purpose and
        non-infringement, and doesn&apos;t promise that a product will be error-free or uninterrupted, or that its
        output, recordings or transcripts will be complete or accurate. Keep backups of anything important.
      </p>

      <h3>Limitation of liability</h3>
      <p>
        To the extent the law allows, the publisher isn&apos;t liable for indirect, incidental, special or
        consequential damages, or for lost data, profits or business. Total liability is limited to the total amount you
        paid us in the 6 months before the claim. Some places don&apos;t allow these limits, so they may not all apply
        to you.
      </p>

      <h3>Termination</h3>
      <p>
        This license ends automatically if you breach it. You may end it at any time by uninstalling the product or,
        for the kits, disconnecting your apps and closing or no longer using your account.
      </p>

      <h3>Export and government use</h3>
      <p>
        You may not use or export a product in breach of US export laws or sanctions. The products are commercial
        computer software; government users receive only the rights in this agreement.
      </p>

      <h3>Law</h3>
      <p>
        This agreement is governed by the laws of the State of California, USA, with disputes resolved in the courts of
        Santa Clara County, California. If you are a consumer, you keep the protections the law where you live gives
        you, and you can bring a claim in the courts there. If any part is unenforceable, the rest still applies.
      </p>

      <h3>Contact</h3>
      <p>
        {LEGAL_PARTY}, Santa Clara, California, USA. <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>
      </p>
    </LegalPage>
  );
}
