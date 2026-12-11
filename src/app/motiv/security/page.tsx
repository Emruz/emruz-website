import Link from 'next/link';
import LegalPage, { SECURITY_CONTACT } from '@/components/LegalPage';
import { siteSettings } from '@/lib/server/settings';

// Data-flow sheet for security reviewers (#133). Every connection below was checked against the
// Motiv code (Emruz/motiv main); the lease length comes from the site setting that issues leases.
// Keep it in step with /motiv/privacy.

export const metadata = {
  title: 'Motiv security and data sheet',
  description: 'Every connection the Motiv desktop app makes, what it sends, what it stores where, and how to turn each one off. For security reviewers.',
};

interface Connection {
  to: string;
  when: string;
  sends: string;
  off: string;
}

function connections(leaseDays: number): Connection[] {
  return [
    {
      to: 'emruz.com (Pro check-in)',
      when: 'Pro only: when you register a computer, at launch and about once a day.',
      sends: `Subscription ID, a random device ID (not from the hardware), lease ID, Motiv version and OS family. The computer's name only at registration and only if you choose to share it. Monthly and annual Pro keep working offline for up to ${leaseDays} days; lifetime keeps working offline.`,
      off: 'Use Motiv Free, or remove the computer in Settings > License.',
    },
    {
      to: 'emruz.com (reports)',
      when: 'Only when you choose Send on a crash report, Report a problem or Suggest a feature.',
      sends: 'Motiv version, OS, the error and code locations for a crash, and what you write. Home folder and user name are removed.',
      off: "Choose Don't send. Nothing is sent on its own.",
    },
    {
      to: 'emruz.com (update check)',
      when: 'At launch, every 24 hours while running, and when you click Check for Updates.',
      sends: 'The Motiv version, OS family (macOS, Windows or Linux) and processor type, in the request address. No subscription, device or user ID. emruz.com keeps only a daily count per version and platform, and no IP address.',
      off: 'About Motiv > Check for updates automatically.',
    },
    {
      to: 'emruz.com (upgrade result)',
      when: 'After Motiv installs an update, or the update fails.',
      sends: 'The previous and new Motiv version, OS family, processor type, success or failure, and Free or Pro. No subscription, device or user ID. Kept only as daily totals.',
      off: "Don't install updates in Motiv.",
    },
    {
      to: 'github.com, api.github.com',
      when: 'When you install an update, and for the update check only if emruz.com can’t be reached.',
      sends: 'A download request for the update from the Emruz/motiv-releases release; Motiv checks its signature before installing. The fallback check asks for the latest release. No subscription, device or user ID.',
      off: 'About Motiv > Check for updates automatically.',
    },
    {
      to: 'huggingface.co, github.com',
      when: 'When you download a transcription or built-in summary model, and when speaker identification first needs its model.',
      sends: 'A download request. No personal data. The speaker model is checked against its SHA-256 hash.',
      off: 'Download each model once; after that it is used offline.',
    },
    {
      to: 'Microsoft (login.microsoftonline.com, graph.microsoft.com)',
      when: 'Only if you connect a Microsoft account.',
      sends: 'Read-only sign-in (User.Read, Calendars.Read). Motiv reads your name and email, calendar list and events: title, times, organizer, attendees and responses, meeting link, location and description. Teams attendance reports only if you turn them on.',
      off: 'Settings > Calendars > Disconnect, then remove Motiv at myaccount.microsoft.com.',
    },
    {
      to: 'Google (accounts.google.com, oauth2.googleapis.com, www.googleapis.com)',
      when: 'Only if you connect a Google account.',
      sends: 'Read-only sign-in (calendar.readonly and email). Motiv reads your email address, calendar list and events.',
      off: 'Settings > Calendars > Disconnect, then remove Motiv at myaccount.google.com/permissions.',
    },
    {
      to: 'gravatar.com',
      when: 'Only when you click Find details or Enrich for a contact with an email address and no photo.',
      sends: 'A SHA-256 hash of the email address.',
      off: "Don't use Find details or Enrich.",
    },
    {
      to: 'linkedin.com',
      when: 'Only when you click Find on LinkedIn for a contact.',
      sends: 'Opens LinkedIn in a Motiv window at a search for the contact’s name and company. You sign in to LinkedIn yourself. The profile you pick comes back to Motiv and is stored on your computer.',
      off: "Don't use Find on LinkedIn.",
    },
    {
      to: 'The cloud AI provider you pick (OpenAI, Anthropic, Groq, OpenRouter, your own endpoint, or Ollama on another computer)',
      when: 'Only if you choose a cloud provider, for summaries, titles, action items, Assistant answers and Enrich.',
      sends: 'Transcript text with speaker names; participant names with title, company, side and role; the event title; with Pro, your notes, the invitation text and summaries of earlier meetings with the same people; your Assistant questions; for Enrich, the contact’s details and LinkedIn profile. Never audio. Your API key also lists the provider’s models.',
      off: 'Use the built-in engine or Ollama on this computer. Turn off Settings > Summaries & assistant > Include earlier meetings with the same people.',
    },
  ];
}

export default async function MotivSecurityPage() {
  const { motivLeaseDays } = await siteSettings();
  const rows = connections(motivLeaseDays);
  return (
    <LegalPage
      title="Motiv security and data sheet"
      summary="Every connection the Motiv app makes, what it stores and how to turn each one off. For security and procurement reviews."
      updated="10 December 2026"
      path="/motiv/security"
      parent={{ label: 'Motiv', href: '/motiv' }}
    >
      <div className="print-sheet">
        <h2>For security reviewers</h2>
        <ul>
          <li>Recording, transcription and speaker identification run on the computer. No audio is sent anywhere.</li>
          <li>No analytics or usage tracking. Emruz doesn&apos;t receive recordings, transcripts or meeting data.</li>
          <li>
            A local-only setup (built-in or Ollama summaries, no calendars connected) sends only the Pro check-in to emruz.com, if
            you have Pro, and the update check to emruz.com (GitHub only if emruz.com can&apos;t be reached), which you can turn off,
            plus the upgrade result after an update installs.
          </li>
          <li>Motiv doesn&apos;t encrypt its own files. Use full-disk encryption (FileVault, BitLocker or LUKS).</li>
        </ul>

        <h2>Every outbound connection</h2>
        {/* Phones get one block per connection; wider screens and print get the table. */}
        <div className="md:hidden print:hidden">
          {rows.map((r) => (
            <div key={r.to} className="border-b border-line py-3">
              <h3>{r.to}</h3>
              <p className="text-sm text-muted">{r.when}</p>
              <p>{r.sends}</p>
              <p className="text-sm">
                <strong>To turn it off:</strong> {r.off}
              </p>
            </div>
          ))}
        </div>
        <div className="hidden md:block print:block">
          <table>
            <thead>
              <tr>
                <th scope="col">Connection and when</th>
                <th scope="col">What is sent</th>
                <th scope="col">To turn it off</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.to}>
                  <td>
                    <span className="font-semibold text-heading">{r.to}</span>
                    <span className="mt-1 block text-sm text-muted">{r.when}</span>
                  </td>
                  <td>{r.sends}</td>
                  <td>{r.off}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          On the computer only, with nothing sent: Apple Calendar (through macOS), the browser tab check that notices a Google Meet call
          (macOS), .vtt and .srt imports, Ollama at its default local address, and Send by email, which opens your own email app. Links
          you click, such as the release notes, open in your browser.
        </p>

        <h2>What is stored where</h2>
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th scope="col">What</th>
                <th scope="col">Where</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Transcripts, summaries, chats, action items, notes, contacts, speakers and voiceprints</td>
                <td>The SQLite database in the data folder. Not encrypted by Motiv.</td>
              </tr>
              <tr>
                <td>Cloud AI provider API keys</td>
                <td>The same database. Not encrypted by Motiv and not in the system keychain.</td>
              </tr>
              <tr>
                <td>Audio recordings</td>
                <td>
                  The recordings folder: <code>~/Movies/motiv-recordings</code> (macOS), <code>Music\motiv-recordings</code> (Windows),{' '}
                  <code>~/Documents/motiv-recordings</code> (Linux), or the folder you choose. Not encrypted by Motiv.
                </td>
              </tr>
              <tr>
                <td>Calendar sign-ins, subscription ID and lease</td>
                <td>
                  macOS Keychain, Windows Credential Manager, or the Linux Secret Service (a file only your user can read if there is none).
                </td>
              </tr>
              <tr>
                <td>Models, settings, device ID, logs and unsent crash reports</td>
                <td>The data folder.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Data folder: <code>~/Library/Application Support/com.pirooz.motiv</code> on macOS, <code>%APPDATA%\com.pirooz.motiv</code> on
          Windows, <code>~/.local/share/com.pirooz.motiv</code> and <code>~/.config/com.pirooz.motiv</code> on Linux.
        </p>

        <h2>Deleting data</h2>
        <ul>
          <li>Delete a meeting in Motiv to remove its transcript, summary, chat, speakers and calendar link.</li>
          <li>Settings &gt; Storage deletes old recordings when you set a limit. Settings &gt; Contacts deletes contacts and voiceprints.</li>
          <li>Settings &gt; Calendars &gt; Disconnect removes calendar sign-ins. Settings &gt; License removes the subscription from the computer.</li>
          <li>Uninstall Motiv and delete the data and recordings folders to remove everything else.</li>
        </ul>

        <p>
          The <Link href="/motiv/privacy">Motiv privacy policy</Link> covers the same ground in full. For a security questionnaire or to
          report a vulnerability, email <a href={`mailto:${SECURITY_CONTACT}`}>{SECURITY_CONTACT}</a>.
        </p>
      </div>
    </LegalPage>
  );
}
