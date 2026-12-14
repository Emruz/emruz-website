import Link from 'next/link';
import { ASSISTANT_NAME } from '@/lib/brand';
import LegalPage, { COPYRIGHT_YEAR, LEGAL_CONTACT, LEGAL_PARTY, SECURITY_CONTACT, WHITEDOG_LEGAL_URL } from '@/components/LegalPage';
import { legalHref } from '@/content/legal';

// One privacy policy for emruz.com and every Emruz product (#184): site-wide parts first, then a section per
// product, then rights, changes and contact once. The Motiv section is the former /motiv/privacy.

export const metadata = {
  title: 'Privacy policy',
  description: 'How Emruz collects, uses and protects personal information on emruz.com and in Motiv, Motiv Brain, Emruz kits, the chat and Partner Workbench.',
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      summary="What we collect on emruz.com and in each Emruz product, why, who helps us run it, and the choices you have."
      updated="13 December 2026"
      path="/privacy"
      sections
    >
      <p>
        This policy covers emruz.com, including the contact form, the Insights newsletter, product waitlists, your Emruz account, Motiv and kit purchases and the
        licensing service Motiv uses to keep Pro on. It is published by {LEGAL_PARTY} (&quot;Emruz&quot;,
        &quot;we&quot;, &quot;us&quot;). Each Emruz product has its own section below: <a href="#motiv">Motiv</a>,{' '}
        <a href="#brain">Motiv Brain</a>, <a href="#kits">Emruz kits</a>, the <a href="#chat">{ASSISTANT_NAME} chat</a>{' '}
        and <a href="#workbench">Partner Workbench</a>. Your rights, changes to this policy and how to contact us apply
        to all of them.
      </p>
      <p>
        <strong>The short version:</strong> we collect only what we need to answer you, run your account and sell
        Motiv. We don&apos;t use advertising trackers or third-party analytics, and we don&apos;t sell or share personal
        information for advertising. Anything beyond necessary cookies is off unless you turn it on, and we honor
        Global Privacy Control. Every page, font and image on emruz.com is served from emruz.com itself, so
        simply visiting the site doesn&apos;t send information about you to anyone else.
      </p>

      <h2>What we collect</h2>
      <h3>When you contact us</h3>
      <p>
        The contact form collects your name, email address, company (optional), the topic and your message. We use
        it only to reply to you and to follow up on your request. Your message is stored in our database and emailed
        to us.
      </p>

      <h3>When you subscribe to Insights</h3>
      <p>
        We collect your email address, when you signed up, when you confirmed and, if it happens, when you
        unsubscribed. We send one email asking you to confirm, and add you only after you do. Every newsletter
        email has a link to unsubscribe.
      </p>

      <h3>When you join a product waitlist</h3>
      <p>
        For a product that is coming soon, such as Motiv Brain, we collect your email address, the product, the
        page you signed up on, the consent wording you agreed to, when you signed up, when you confirmed and, if it
        happens, when you left the list. If you choose to answer, we also keep which AI tools you use and, if you
        apply for a beta, what you would use it for. We send one email asking you to confirm, and add you only
        after you do. We use it to send launch news and occasional updates about that product. Every email has a
        link to leave the list.
      </p>

      <h3>When you reserve a founder&apos;s place or join a beta</h3>
      <p>
        A founder&apos;s reservation saves your card with Stripe, our payment provider; your card number never
        reaches our servers. We keep your email address, the product, the reserved price, the status of the
        reservation and Stripe&apos;s references to your card and invoice. Your card is charged only when the
        product is released, after an email telling you so, and you can cancel before then at no cost, which
        removes the card. For a beta or a license, we keep the license key, your email address and, for each
        computer that uses it, an identifier, its name and platform, and when it last checked in.
      </p>

      <h3>When you create an account or sign in</h3>
      <ul>
        <li>Your email address, and your name if you or your sign-in provider gives it.</li>
        <li>
          If you sign in with Microsoft, Google or Apple: an identifier for your account with that provider, the
          email it shares and whether it has verified that email. We never receive your password. If you use
          Apple&apos;s &quot;Hide My Email&quot;, we receive the relay address Apple creates.
        </li>
        <li>If you sign in with an email link: the address the link was sent to and when it was used.</li>
        <li>A session cookie that keeps you signed in (see Cookies below).</li>
      </ul>

      <h3>When you take the security self-assessment</h3>
      <p>
        The self-assessment is open to registered users. When you register we collect your name, company, and
        optionally your job title and phone number, together with a record of your consent: the wording you agreed
        to, when, and the IP address it came from. We store your answers, your organization profile (size, type of
        data, who looks after security) and your results, so you can stop and come back and so we can follow up with
        you about them. We email your results to you and notify our team when you finish.
      </p>

      <h3>When we perform an assessment for your organization</h3>
      <p>
        For assessment clients, we store the details you give us during intake, our ratings and notes, the evidence you
        or our assessors upload or link (such as policies, screenshots and exports), evidence requests, and each version
        of your report. Files are kept in private storage on our hosting provider and can only be opened by Emruz
        assessors and the contacts your organization has named for the client portal. We use this only to perform the
        engagement and deliver your report, under your agreement with us.
      </p>

      <h3>When you buy Motiv</h3>
      <p>
        Payments are handled by Stripe. Your card details go directly to Stripe and never reach our servers. From
        Stripe we receive and keep your email address, name, billing country and postal code (to calculate tax),
        the plan you bought, its status and renewal date, and Stripe&apos;s references to your customer record and
        payments.
      </p>

      <h3>When you use Ask Emruz</h3>
      <p>
        If you use Ask Emruz in Motiv, Motiv Brain or on emruz.com, the app shows you exactly what will be sent before
        you send it. We store only that, with your account, to answer you by email. Motiv and Motiv Brain never send
        support questions to us on their own: they answer from a copy of our public help content on your computer.
      </p>

      <h3>Technical information</h3>
      <p>
        Like most websites, our hosting provider records technical details of requests, such as IP address, browser
        and the page requested, to deliver the site and protect it from abuse. We use IP addresses briefly to limit
        repeated requests (for example, too many sign-in attempts), and keep the IP address sent with a contact
        form message to help stop spam.
      </p>
      <p>
        We don&apos;t load fonts, scripts, images or other content from other companies&apos; servers, such as Google
        Fonts or content delivery networks. Other services are reached only when you choose them: signing in with
        Microsoft, Google or Apple, paying through Stripe checkout, or following a link to another site.
      </p>

      <h2>How we use it</h2>
      <ul>
        <li>To provide your account, sign you in and keep it secure.</li>
        <li>To sell, deliver and manage Motiv subscriptions, including tax, receipts, renewals and refunds.</li>
        <li>To confirm that a computer is entitled to Motiv Pro and to enforce the number of computers per subscription.</li>
        <li>To send emails you need: sign-in links, purchase confirmations and important account notices.</li>
        <li>To answer questions and give support.</li>
        <li>To send you your self-assessment results and contact you about them, with your consent.</li>
        <li>To send the Insights newsletter, only if you subscribed and confirmed.</li>
        <li>To tell you when a product is available, only if you joined its waitlist and confirmed.</li>
        <li>To detect and prevent fraud and abuse, and to meet legal and tax obligations.</li>
      </ul>
      <p>
        We don&apos;t send marketing email unless you ask for it, and you can stop it any time. To help you, our
        support staff may view your account as you see it, for example to check a subscription or a registered
        computer. That access is limited to Emruz administrators and is logged.
      </p>

      <h2>Who helps us run emruz.com</h2>
      <p>We share information only with service providers who process it for us, under their own privacy terms:</p>
      <table>
        <thead>
          <tr>
            <th>Provider</th>
            <th>What it does</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Netlify</td><td>Hosts the website, the database and private file storage, including contact form messages, newsletter subscriptions, waitlist sign-ups, self-assessments and assessment evidence</td></tr>
          <tr><td>Stripe</td><td>Payments, tax calculation, invoices and the billing portal</td></tr>
          <tr><td>Resend</td><td>Sends sign-in, purchase, newsletter, waitlist and self-assessment emails, and delivers contact form messages to us</td></tr>
          <tr><td>Microsoft, Google, Apple</td><td>Sign-in, only if you choose that option</td></tr>
        </tbody>
      </table>
      <p>
        <strong>Managed security customers:</strong> EDR, MDR, XDR, ΔDR and the individual managed security services are
        WhiteDog Cyber services that Emruz resells.
        Data processed to deliver those services is handled under your service agreement with Emruz and WhiteDog
        Cyber&apos;s terms, at <a href={WHITEDOG_LEGAL_URL}>{WHITEDOG_LEGAL_URL.replace('https://', '')}</a>. This
        policy covers emruz.com itself.
      </p>
      <p>
        We may also disclose information if the law requires it, to protect our rights or the safety of others, or as
        part of a sale or reorganization of the business, in which case this policy continues to apply.
      </p>

      <h2>Information from Google</h2>
      <p>
        If you sign in with Google, we receive only your basic profile: an account identifier, your name and your
        email address. Our use of information received from Google APIs adheres to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>,
        including the Limited Use requirements. We use it only to sign you in and link your purchases, and we
        don&apos;t transfer it for advertising or let anyone read it except as needed to support you.
      </p>

      <h2 id="cookies">Cookies</h2>
      <p>
        All our cookies are first-party: set by emruz.com and read only by emruz.com. There are two kinds.
        <strong> Necessary</strong> cookies are always on, because the site can&apos;t work without them.
        <strong> Improvement</strong> cookies link the questions you ask in the {ASSISTANT_NAME} chat from this browser, and
        are off unless you turn them on. We don&apos;t run site analytics. On your first visit we ask which you
        allow, and you can change your choice any time in <Link href="/cookies">Cookie settings</Link>, linked at
        the bottom of every page. If your browser sends a Global Privacy Control signal, we treat it as a choice to keep improvement cookies off. We
        don&apos;t use advertising cookies.
      </p>
      <table>
        <thead>
          <tr>
            <th>Cookie</th>
            <th>Kind</th>
            <th>Purpose</th>
            <th>Lasts</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>emruz_session</td><td>Necessary</td><td>Keeps you signed in</td><td>30 days</td></tr>
          <tr><td>emruz_oauth_…</td><td>Necessary</td><td>Protects a Microsoft, Google or Apple sign-in while it is in progress</td><td>10 minutes</td></tr>
          <tr><td>emruz_admin_session</td><td>Necessary</td><td>Emruz administrators only, while viewing an account to give support</td><td>Up to 30 days, or until they switch back</td></tr>
          <tr><td>emruz_consent</td><td>Necessary</td><td>Remembers your cookie choice</td><td>12 months</td></tr>
          <tr><td>emruz_chat</td><td>Improvement</td><td>A random ID that links the questions you ask in the {ASSISTANT_NAME} chat from this browser. Set only with your permission</td><td>30 days</td></tr>
        </tbody>
      </table>

      <p>
        Some forms save what you have typed in your browser&apos;s local storage, so you don&apos;t lose it if you are
        signed out or the page reloads. The draft stays on your device, is never sent to us, and is removed when you
        submit the form.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Contact form messages: as long as needed to handle your request and any follow-up.</li>
        <li>Newsletter subscriptions: until you unsubscribe or ask us to delete them; if you don&apos;t confirm, 7 days.</li>
        <li>Waitlist sign-ups: until you leave the list or ask us to delete them; if you don&apos;t confirm, 7 days.</li>
        <li>Account and sign-in details: while your account is open.</li>
        <li>
          Purchase and billing records: for as long as tax and accounting law requires, usually up to seven years,
          even after an account is closed.
        </li>
        <li>Registered computers: until you remove them or your account is closed.</li>
        <li>Assessment engagements, evidence and reports: for the period set in your agreement with us, then deleted.</li>
        <li>
          Self-assessments and registration details: until you delete them, withdraw consent on your assessments
          page, or close your account. Withdrawing consent deletes them; we keep only the date you consented and
          withdrew.
        </li>
        <li>Chat logs: 13 months.</li>
        <li>Ask Emruz questions: 13 months.</li>
        <li>Details and call requests left in the chat: 13 months; if you don&apos;t confirm them, 7 days.</li>
        <li>Activity and security logs: 13 months.</li>
        <li>Email log (the kind of email, when, and a one-way hash of the address, not the address itself): 13 months.</li>
        <li>
          Accounts you ask us to delete: until we approve the request, then permanently deleted. Purchase records are
          kept as described above.
        </li>
        <li>Privacy requests: two years after we close them, as a record of how we handled them.</li>
        <li>Sign-in links, sign-in attempts and rate-limit records: hours to days.</li>
      </ul>

      <h2 id="motiv">Motiv</h2>
      <p>
        Motiv is a desktop app. It runs on your computer and has no analytics. We don&apos;t receive, store or have
        access to your recordings, transcripts or meeting data. Buying and managing Pro on emruz.com is covered by the
        site-wide parts of this policy above.
      </p>

      <h3>What stays on your computer</h3>
      <ul>
        <li><strong>Audio recordings</strong> of your meetings, in the folder you choose (Settings &gt; Storage).</li>
        <li><strong>Transcripts, summaries, chat conversations, action items</strong> and meeting details, in a local database.</li>
        <li><strong>Speaker information:</strong> speaker labels and names for each meeting.</li>
        <li>
          <strong>Voiceprints:</strong> created only when you tick &quot;Recognize this voice&quot; for a speaker. A
          voiceprint is a numeric representation of a voice used to recognize that person in later meetings. Each
          sample of a voiceprint also keeps a short voice clip (at most 12 seconds of that sample, never the whole
          recording) so you can still listen to it after the recording is cleaned up. Voiceprints and their clips are
          biometric data; they are stored only in Motiv&apos;s local database and never uploaded. A voiceprint is never
          deleted automatically; it keeps its 24 newest samples, so when a new one is saved the oldest beyond that is
          removed with its clip. You can delete them at any time in Settings &gt; Contacts. Ask people for consent
          before saving their voiceprint, as the law where you or they live may require it.
        </li>
        <li>
          <strong>Your subscription</strong>, if you have Pro: the subscription ID and a signed lease, in the macOS
          Keychain, Windows Credential Manager or, on Linux, the Secret Service (GNOME Keyring or KWallet; a
          file only your user can read if neither is available).
        </li>
        <li>
          <strong>Settings</strong>, including Names &amp; terms, and <strong>calendar sign-ins</strong> (stored in the
          macOS Keychain, Windows Credential Manager or Linux Secret Service).
        </li>
        <li>
          <strong>API keys</strong> for a cloud AI provider you set up, in the local database. Motiv doesn&apos;t encrypt
          the database or recordings itself; use your computer&apos;s disk encryption.
        </li>
      </ul>
      <p>
        Transcription and speaker identification run entirely on your computer. Motiv downloads model files (for
        transcription, speaker identification and, if you choose it, the built-in summary engine) from public model
        repositories (Hugging Face and GitHub); those downloads send no personal data.
      </p>

      <h3>What leaves your computer, and only when you choose</h3>
      <ul>
        <li>
          <strong>Summary and chat providers.</strong> If you choose a cloud provider (for example Anthropic Claude,
          OpenAI, Groq, OpenRouter or a custom endpoint), the meeting&apos;s transcript text, your question and
          participant names (with their title, company and role when Motiv knows them) are sent to that provider to
          produce the answer, under that provider&apos;s terms and privacy policy. With Pro, your notes for the meeting,
          the invitation text and, if you leave it on, summaries of earlier meetings with the same people are sent too.
          Enrich sends a contact&apos;s details and the LinkedIn profile you picked. Audio is never sent. Local providers
          (Ollama on your computer, the built-in engine) keep everything on your computer.
        </li>
        <li>
          <strong>Apple Calendar (macOS).</strong> If you allow it, Motiv reads events from the calendars on your Mac
          through macOS, on your computer only.
        </li>
        <li>
          <strong>Microsoft 365 and Google calendars.</strong> If you connect them, Motiv reads your calendar events
          (titles, times, organizer, attendees and their responses, meeting links, location and description) and, if
          you turn it on, Microsoft Teams attendance reports, directly from Microsoft or
          Google to your computer. Motiv only reads; it never creates, changes or deletes calendar or meeting data.
          This data is used only to name recordings, show who was in a meeting, name speakers, and help the summary
          use correct names.
        </li>
        <li>
          <strong>Transcript files you import.</strong> A .vtt or .srt file you choose is read on your computer to
          name speakers, and is not sent anywhere.
        </li>
        <li>
          <strong>Browser tabs (macOS).</strong> To notice a Google Meet call, while a browser is using the microphone
          Motiv reads that browser&apos;s open tab addresses on your computer, with your permission. It looks only for
          Meet addresses and does not store or send them.
        </li>
        <li>
          <strong>Updates.</strong> Motiv asks emruz.com for a newer version at launch, every 24 hours while it runs,
          and when you click Check for Updates. The request carries the Motiv version, operating system family and
          processor type, and no subscription, device or user ID. emruz.com keeps only a daily count per version and
          platform, and doesn&apos;t store your IP address. Only if emruz.com can&apos;t be reached, Motiv asks GitHub
          (api.github.com) instead. Updates are downloaded from GitHub (github.com) and their signature is checked
          before they are installed. After an update, Motiv tells emruz.com the previous and new version, the platform,
          whether it worked, and whether you have Free or Pro; this is also kept only as daily totals. Turn update
          checks off in About Motiv &gt; Check for updates automatically.
        </li>
        <li>
          <strong>Gravatar.</strong> When you click Find details or Enrich for a contact with an email address and no
          photo, Motiv asks gravatar.com for a picture, sending a SHA-256 hash of the email address.
        </li>
        <li>
          <strong>LinkedIn.</strong> Find on LinkedIn opens LinkedIn in a Motiv window at a search for the
          contact&apos;s name and company. You sign in to LinkedIn yourself; the profile you pick is stored on your
          computer.
        </li>
        <li>
          <strong>Email.</strong> &quot;Send by email&quot; opens your own email app with the summary; nothing is sent
          until you send it.
        </li>
        <li>
          <strong>Crash reports.</strong> After Motiv quits unexpectedly or hits an error, it asks whether to send a
          crash report, and shows what will be sent. Only if you choose Send, the report goes to emruz.com and is
          filed in Emruz&apos;s private issue tracker on GitHub, where only Emruz can see it. It is used only to fix
          Motiv. It contains the Motiv version,
          operating system version and computer model, the error and the program code locations involved, and the
          note you write, if any. Your home folder, user name and email addresses are removed. It never contains
          recordings, transcripts, summaries, meeting details, account details or a computer ID. If you choose
          Don&apos;t send, the report is deleted from your computer.
        </li>
        <li>
          <strong>Problems and feature suggestions.</strong> If you use Report a problem or Suggest a feature, what you
          write is sent to emruz.com with the Motiv version and operating system version, and filed in the same private
          issue tracker. Your home folder and user name are removed. Nothing else is sent.
        </li>
      </ul>

      <h3>Motiv Pro check-in</h3>
      <p>
        With Pro, Motiv contacts emruz.com when you register a computer and about once a day afterwards, to keep
        Pro on. It sends only your subscription ID, a random ID created for the computer (not derived from its
        hardware), the Motiv version and the operating system family (macOS, Windows or Linux), plus the computer&apos;s name
        only if you choose to share it. It never sends recordings, transcripts, summaries, meeting details or how you
        use Motiv. Without Pro, Motiv contacts emruz.com only for updates (described above) and to send a crash report, problem report or feature suggestion you chose to send.
        The <Link href={legalHref('security', 'motiv')}>security and data page</Link> lists every connection in one table.
      </p>

      <p>emruz.com keeps:</p>
      <ul>
        <li>your subscription ID;</li>
        <li>a random ID Motiv creates for the computer (not derived from its hardware);</li>
        <li>the computer&apos;s name, only if you choose to share it in Motiv;</li>
        <li>the Motiv version and operating system family (macOS, Windows or Linux);</li>
        <li>when the computer was registered and last checked in.</li>
      </ul>

      <h3>Google user data</h3>
      <p>
        Motiv&apos;s use of information received from Google APIs adheres to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>,
        including the Limited Use requirements. Motiv requests read-only access to Google Calendar
        (<code>calendar.readonly</code>) and your email address, uses it only for the features described above,
        doesn&apos;t transfer it to anyone, doesn&apos;t use it for advertising, and doesn&apos;t allow humans to read
        it.
      </p>

      <h3>Deleting your data</h3>
      <ul>
        <li>Delete a meeting in Motiv to remove its transcript, summary, chat, speakers and calendar link.</li>
        <li>Settings &gt; Storage removes old recording audio automatically if you set a limit; you can also delete the recordings folder.</li>
        <li>
          Settings &gt; Contacts deletes a voiceprint sample, a voiceprint, or a contact with its voiceprint, and their
          voice clips with them.
        </li>
        <li>
          Settings &gt; Calendars &gt; Disconnect removes calendar sign-ins. To revoke access completely, also remove Motiv
          at <a href="https://myaccount.microsoft.com">myaccount.microsoft.com</a> or{' '}
          <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.
        </li>
        <li>
          Uninstalling Motiv and deleting its data folder (<code>~/Library/Application Support/com.pirooz.motiv</code> on
          macOS, <code>%APPDATA%\com.pirooz.motiv</code> on Windows, <code>~/.local/share/com.pirooz.motiv</code> on
          Linux) removes everything else.
        </li>
        <li>
          To remove your subscription and computers from emruz.com, see <a href="#rights">Your choices and rights</a>.
        </li>
      </ul>


      <h2 id="brain">Motiv Brain</h2>
      <p>
        Motiv Brain is in beta. This section covers the <code>brain</code> command-line tool given to beta testers
        (version 0.8). It runs on your computer. We don&apos;t receive your notes, your keys, your backups or anything
        about how you use Brain: there are no accounts, telemetry, analytics, crash reports or update checks.
      </p>

      <h3>What Brain stores, and where</h3>
      <p>All of it is on your computer or in places you choose:</p>
      <ul>
        <li><strong>Your vault</strong> (notes and attachments): the folder you choose, by default <code>~/.emruz/motiv/vault</code>.</li>
        <li><strong>Which folder is your vault</strong>: <code>~/.emruz/motiv/vault.toml</code>.</li>
        <li><strong>Backup state for each computer</strong>: <code>~/.emruz/motiv/state</code>.</li>
        <li><strong>The <code>brain</code> program</strong>: <code>~/Motiv/bin</code>.</li>
        <li>
          <strong>The computer&apos;s encryption and signing keys</strong>, and the backup token if you save one: your
          operating system&apos;s keychain (macOS Keychain, Windows Credential Manager or the Linux Secret Service), under{' '}
          <code>com.emruz.motiv.brain</code>.
        </li>
        <li><strong>Public device keys and device names</strong>: <code>.brain/keys</code> inside your vault.</li>
      </ul>
      <p>
        Your recovery key is shown once and never stored by Brain. Keep it somewhere safe; without it, a lost
        computer&apos;s backup can&apos;t be restored.
      </p>

      <h3>What leaves your computer</h3>
      <p>
        Only backups, and only when you run a backup, restore or trust command. Brain sends them over HTTPS to the git
        repository you set, on a host you choose (for example GitHub or GitLab), under your own agreement with that host.
        We have no access to it. Everything Brain writes there is encrypted to your devices and your recovery key, except
        the public key records, the restore instructions (<code>RESTORE.md</code> and its script), and what is needed to
        check a backup without decrypting it: the vault ID, device IDs and names, a sequence number, a time, hashes and
        signatures. Local-only notes (pages marked local-only and <code>_private</code> folders) are not backed up
        unless you turn on local-only backup and confirm it on the computer.
      </p>

      <h3>Deleting your data</h3>
      <p>
        Your vault is plain Markdown in a folder you own, so it is already exported. To remove Brain&apos;s data from a
        computer, delete the vault folder, <code>~/.emruz/motiv</code>, <code>~/Motiv/bin</code> and the keychain entries
        under <code>com.emruz.motiv.brain</code>. To remove a backup, delete the repository on your git host. If a future
        version sends anything to us, this section will say so before that version ships, and the feature will be off
        until you turn it on.
      </p>

      <h2 id="kits">Emruz kits</h2>
      <p>
        Kit purchases are paid through Stripe in the same way. We also keep which kits you have, and the answer you choose when
        asked what made you buy now. When you connect Claude or another app to the kits, we keep the apps you approve and an audit
        log of sign-ins and skills read. The <Link href={legalHref('security', 'kits')}>security and data page</Link> lists what is
        stored and for how long.
      </p>

      <h2 id="chat">{ASSISTANT_NAME} chat</h2>
      <p>
        If you use the {ASSISTANT_NAME} chat on emruz.com, we store each question, the answer it gave, whether you rated
        it helpful, and which links or suggested steps you followed, to answer you and improve our answers. When you
        are signed in we link these to your account, and if you leave your email in the chat, to that email. We link
        the questions you ask from the same browser with a random ID only if you allow improvement cookies;
        otherwise each question is stored on its own. If you leave your details or ask for a call in the chat, we
        email you a link to confirm, and only then send them to our sales or support team. Chat logs are kept for 13
        months, and you can get a copy or have them deleted like any other data.
      </p>

      <p>
        We also run the chat on other organizations&apos; websites. There, we keep the questions, answers, ratings and
        any details you leave on behalf of that organization, which decides how they are used: its people see them to
        improve its answers and follow up with you. We don&apos;t set cookies in that chat, link it to an Emruz account or
        use it for anything of our own. The same 13-month limit applies.
      </p>
      <p>A standalone {ASSISTANT_NAME} chat app is not released yet. When it is, this section will cover it.</p>

      <h2 id="workbench">Partner Workbench</h2>
      <p>Partner Workbench is not released yet. How it handles personal information will be added here when it is.</p>

      <h2 id="rights">Your choices and rights</h2>
      <p>
        You can see and manage your subscriptions, computers and sign-in methods on your{' '}
        <Link href="/account">account page</Link>, and change or cancel billing in the Stripe billing portal
        linked from there. You can see, delete and withdraw consent for your self-assessments on your{' '}
        <Link href="/assessments/self/history">assessments page</Link>. You can also ask us to:
      </p>
      <ul>
        <li>give you a copy of the personal information we hold about you;</li>
        <li>correct it;</li>
        <li>delete it, except what we must keep for legal, tax or fraud-prevention reasons;</li>
        <li>stop using it for a purpose, where the law gives you that right.</li>
      </ul>
      <h3>How to make a request</h3>
      <ul>
        <li>
          <strong>With an account:</strong> on <Link href="/profile#data">your profile</Link>, download a copy of your data
          straight away, or ask us to delete your account. Both ask you to sign in again if you haven&apos;t recently,
          and a deletion request is confirmed by an email link.
        </li>
        <li>
          <strong>Anyone:</strong> use the <Link href="/privacy/request">privacy request form</Link> to ask for a copy,
          a correction, deletion, or to opt out. We email you a link to confirm the request comes from you.
        </li>
        <li>
          Or email <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a> from the address you use with us.
        </li>
      </ul>
      <p>
        We review every request and respond within 30 days of confirming it (45 days for California residents), or sooner where the
        law requires, and we won&apos;t treat you differently for exercising these rights. To opt out of improvement
        cookies, use <Link href="/cookies">Cookie settings</Link> or turn on Global Privacy Control in your browser.
      </p>
      <p>
        <strong>California residents:</strong> we don&apos;t sell or share personal information as the California
        Consumer Privacy Act defines those terms, and we don&apos;t use sensitive personal information to infer
        characteristics about you.
      </p>
      <p>
        <strong>Visitors from the EU, UK and similar regions:</strong> we process personal information to perform our
        contract with you (your account and purchases), to meet legal obligations (tax records), and for our
        legitimate interests in running and securing the service. Our providers may process information in the
        United States. You may complain to your local data protection authority.
      </p>

      <h2>Security</h2>
      <p>
        We use encrypted connections, store sign-in tokens only in hashed form, keep secrets out of our code, and limit
        administrative access. No system is perfectly secure, so please tell us at{' '}
        <a href={`mailto:${SECURITY_CONTACT}`}>{SECURITY_CONTACT}</a> if you believe your account is at risk.
      </p>

      <h2>Children</h2>
      <p>emruz.com and Motiv are for business use and are not directed to children under 16. We don&apos;t knowingly collect their information.</p>

      <h2>Changes</h2>
      <p>
        We&apos;ll post changes here and update the date above. If a change materially affects how we use your
        information, we&apos;ll tell account holders by email before it takes effect.
      </p>

      <h2>Contact</h2>
      <p>
        {LEGAL_PARTY}, Santa Clara, California, USA.{' '}
        <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>
      </p>
      <p className="text-sm text-muted">© {COPYRIGHT_YEAR} {LEGAL_PARTY}. All rights reserved.</p>
    </LegalPage>
  );
}
