import Link from 'next/link';
import LegalPage, { COPYRIGHT_YEAR, LEGAL_CONTACT, LEGAL_PARTY } from '@/components/LegalPage';

export const metadata = {
  title: 'Motiv privacy policy',
  description: 'What the Motiv desktop app keeps on your computer, what it sends, and only when you choose.',
};

export default function MotivPrivacyPage() {
  return (
    <LegalPage
      title="Motiv privacy policy"
      summary="What the Motiv app keeps on your computer, and what leaves it only when you choose."
      updated="10 December 2026"
      path="/motiv/privacy"
      parent={{ label: 'Motiv', href: '/motiv' }}
    >
      <p>
        Motiv is a desktop app published by {LEGAL_PARTY}. It runs on your computer and has no analytics. The
        publisher doesn&apos;t receive, store or have access to your recordings, transcripts or meeting data. Buying
        and managing Pro on emruz.com is covered by the <Link href="/privacy">emruz.com privacy policy</Link>.
      </p>

      <h2>What stays on your computer</h2>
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

      <h2>What leaves your computer, and only when you choose</h2>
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

      <h2>Motiv Pro check-in</h2>
      <p>
        With Pro, Motiv contacts emruz.com when you register a computer and about once a day afterwards, to keep
        Pro on. It sends only your subscription ID, a random ID created for the computer (not derived from its
        hardware), the Motiv version and the operating system family (macOS, Windows or Linux), plus the computer&apos;s name
        only if you choose to share it. It never sends recordings, transcripts, summaries, meeting details or how you
        use Motiv. Without Pro, Motiv contacts emruz.com only for updates (described above) and to send a crash report, problem report or feature suggestion you chose to send.
        The <Link href="/motiv/security">Motiv security and data sheet</Link> lists every connection in one table.
      </p>

      <h2>Google user data</h2>
      <p>
        Motiv&apos;s use of information received from Google APIs adheres to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>,
        including the Limited Use requirements. Motiv requests read-only access to Google Calendar
        (<code>calendar.readonly</code>) and your email address, uses it only for the features described above,
        doesn&apos;t transfer it to anyone, doesn&apos;t use it for advertising, and doesn&apos;t allow humans to read
        it.
      </p>

      <h2>Deleting your data</h2>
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
          To remove your subscription and computers from emruz.com, see the{' '}
          <Link href="/privacy">emruz.com privacy policy</Link>.
        </li>
      </ul>

      <h2>Contact</h2>
      <p>
        Questions about this policy: <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>.
      </p>
      <p className="text-sm text-muted">Motiv © {COPYRIGHT_YEAR} {LEGAL_PARTY}. All rights reserved.</p>
    </LegalPage>
  );
}
