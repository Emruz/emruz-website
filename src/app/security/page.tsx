import Link from 'next/link';
import LegalPage, { SECURITY_CONTACT } from '@/components/LegalPage';
import { ASSISTANT_NAME } from '@/lib/brand';
import { legalHref } from '@/content/legal';
import { siteSettings } from '@/lib/server/settings';
import { SITE_URL } from '@/lib/server/config';
import { LIMITS } from '@/lib/server/kits/limits';
import { ACCESS_TTL_SECONDS, CODE_TTL_SECONDS, REFRESH_TTL_SECONDS, SCOPE } from '@/lib/server/kits/oauth-core';

// One security and data page for every Emruz product (#184), for security and procurement reviews.
// Motiv (#133): every connection was checked against the Motiv code (Emruz/motiv main); the lease length comes
// from the site setting that issues leases. Keep it in step with /privacy#motiv.
// Kits (#71): token lifetimes, scope and rate limits are read from the code that enforces them.
// Motiv Brain: from motiv-brain docs/privacy.md and the backup design shipped in 0.8 (#168).

export const metadata = {
  title: 'Security and data',
  description: 'For security reviewers: every connection Motiv makes, how Motiv Brain encrypts backups, how the Emruz kits server signs apps in, and what each product stores.',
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

const minutes = (s: number) => `${s / 60} minutes`;
const days = (s: number) => `${s / 86_400} days`;
const per = (w: number) => (w === 3600 ? 'hour' : minutes(w));

const limitRows: { what: string; rule: { limit: number; windowSeconds: number } }[] = [
  { what: 'App registration, per IP address', rule: LIMITS.registerPerIp },
  { what: 'App registration, all apps', rule: LIMITS.registerTotal },
  { what: 'Sign-in page, per IP address', rule: LIMITS.authorizePerIp },
  { what: 'Token requests, per app', rule: LIMITS.tokenPerClient },
  { what: 'Token requests, per IP address', rule: LIMITS.tokenPerIp },
  { what: 'Kits server without a valid token, per IP address', rule: LIMITS.mcpAnonPerIp },
  { what: 'Kits server, per account', rule: LIMITS.mcpPerAccount },
  { what: 'Kits server, per app', rule: LIMITS.mcpPerClient },
  { what: 'Kits server, all accounts', rule: LIMITS.mcpTotal },
];

export default async function SecurityPage() {
  const { motivLeaseDays } = await siteSettings();
  const rows = connections(motivLeaseDays);
  return (
    <LegalPage
      title="Security and data"
      summary="What each Emruz product connects to, what it stores and how to turn things off. For security and procurement reviews."
      updated="13 December 2026"
      path="/security"
      sections
    >
      <div className="print-sheet">
        <p>
          Each Emruz product has its own section below; <a href="#report">questions and reports</a> for all of them are at the end.
          What we collect on emruz.com, and your rights, are in the <Link href="/privacy">privacy policy</Link>.
        </p>

        <h2 id="motiv">Motiv</h2>
        <h3>For security reviewers</h3>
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

        <h3>Every outbound connection</h3>
        {/* Phones get one block per connection; wider screens and print get the table. */}
        <div className="md:hidden print:hidden">
          {rows.map((r) => (
            <div key={r.to} className="border-b border-line py-3">
              <h4 className="font-semibold text-heading">{r.to}</h4>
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

        <h3>What is stored where</h3>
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

        <h3>Deleting data</h3>
        <ul>
          <li>Delete a meeting in Motiv to remove its transcript, summary, chat, speakers and calendar link.</li>
          <li>Settings &gt; Storage deletes old recordings when you set a limit. Settings &gt; Contacts deletes contacts and voiceprints.</li>
          <li>Settings &gt; Calendars &gt; Disconnect removes calendar sign-ins. Settings &gt; License removes the subscription from the computer.</li>
          <li>Uninstall Motiv and delete the data and recordings folders to remove everything else.</li>
        </ul>

        <p>
          The <Link href={legalHref('privacy', 'motiv')}>Motiv section of the privacy policy</Link> covers the same ground in full.
        </p>

        <h2 id="brain">Motiv Brain</h2>
        <p>
          Motiv Brain is in beta; this covers the <code>brain</code> command-line tool given to beta testers (version 0.8).
        </p>
        <h3>For security reviewers</h3>
        <ul>
          <li>Brain runs on the computer. No accounts, telemetry, analytics, crash reports or update checks. Emruz receives nothing.</li>
          <li>
            The only connection is to the git repository you choose for backups, over HTTPS, and only when you run a backup,
            restore or trust command.
          </li>
          <li>
            Backups are encrypted to your devices and your recovery key, and signed. In the clear: public key records, the restore
            instructions (<code>RESTORE.md</code> and its script), and what is needed to check a backup without decrypting it (vault
            ID, device IDs and names, a sequence number, a time, hashes and signatures).
          </li>
          <li>
            Each computer&apos;s encryption and signing keys are in the system keychain. The recovery key is shown once, checked
            against the vault when you set it up, and never stored.
          </li>
          <li>
            A restore is refused, and nothing is written, if the restore anchor is missing or doesn&apos;t match, the recovery key is
            wrong, the address points at another backup, or a backup was changed after it was made.
          </li>
          <li>
            No Emruz service is needed to restore: every backup carries a recipe and a script that check and decrypt it with git, age,
            ssh-keygen and OpenSSL 3.
          </li>
          <li>Brain doesn&apos;t encrypt the vault on the computer. Use full-disk encryption (FileVault, BitLocker or LUKS).</li>
        </ul>
        <h3>What is stored where</h3>
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th scope="col">What</th>
                <th scope="col">Where</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Your vault (notes and attachments)</td><td>The folder you choose, by default <code>~/.emruz/motiv/vault</code>.</td></tr>
              <tr><td>Which folder is your vault, and backup state for each computer</td><td><code>~/.emruz/motiv</code></td></tr>
              <tr><td>The <code>brain</code> program</td><td><code>~/Motiv/bin</code></td></tr>
              <tr>
                <td>Encryption and signing keys, and the backup token if you save one</td>
                <td>macOS Keychain, Windows Credential Manager or the Linux Secret Service, under <code>com.emruz.motiv.brain</code>.</td>
              </tr>
              <tr><td>Public device keys and device names</td><td><code>.brain/keys</code> inside the vault</td></tr>
              <tr><td>Backups</td><td>The git repository you set, on the host you choose. Emruz has no access to it.</td></tr>
            </tbody>
          </table>
        </div>
        <h3>Deleting data</h3>
        <ul>
          <li>Delete the vault folder, <code>~/.emruz/motiv</code>, <code>~/Motiv/bin</code> and the keychain entries under <code>com.emruz.motiv.brain</code>.</li>
          <li>Delete the backup repository on your git host.</li>
        </ul>

        <h2 id="kits">Emruz kits</h2>
        <p>
          The Emruz kits are served to Claude and other MCP apps from <code>{SITE_URL}/api/mcp</code>. This section covers that server
          and its sign-in. Buying kits is covered by the <Link href="/terms#kits">terms of service</Link>.
        </p>
        <h3>Sign-in</h3>
        <ul>
          <li>emruz.com is the OAuth 2.1 authorization server. Apps sign in with an Emruz account; there are no API keys or shared passwords.</li>
          <li>Apps are public clients registered by dynamic client registration. They have no client secret, and PKCE with S256 is required on every sign-in.</li>
          <li>Redirect addresses must be https, http on the same computer (loopback), or an app&apos;s own reverse-domain scheme. The redirect must match the one registered.</li>
          <li>Each app needs your approval on a consent page that names the app and where you return to. Staff viewing as a customer cannot approve apps.</li>
        </ul>

        <h3>What a connected app can do</h3>
        <ul>
          <li>One scope, <code>{SCOPE}</code>: list, search and read the kit skills your account has. All tools are read-only.</li>
          <li>An app cannot change anything, and cannot see your profile, billing, payment details or other Emruz data.</li>
          <li>Access is checked on every call, so a new purchase, an ended subscription or a revoked kit takes effect on the next request.</li>
        </ul>

        <h3>Tokens</h3>
        <ul>
          <li>Authorization codes last {minutes(CODE_TTL_SECONDS)}, work once, and are rejected after one failed attempt.</li>
          <li>Access tokens are signed (EdDSA) and last {minutes(ACCESS_TTL_SECONDS)}. They are only accepted by the kits server.</li>
          <li>
            Refresh tokens last {days(REFRESH_TTL_SECONDS)} and work once; each use issues a new one. If a used refresh token is presented
            again, the whole connection is revoked and Emruz staff are alerted.
          </li>
          <li>Codes and refresh tokens are stored only as SHA-256 hashes. Access tokens are not stored.</li>
          <li>
            Disconnect an app any time on <Link href="/profile#apps">your profile</Link>. Apps can also revoke their own tokens
            (RFC 7009); revoking either token ends the connection.
          </li>
          <li>
            An account with the founder lifetime, which is for one person, can have a limited number of apps connected at once (set by
            Emruz, shown on the account page). Past that, a new connection is refused until one is disconnected; connections unused for{' '}
            {days(REFRESH_TTL_SECONDS)} don&apos;t count.
          </li>
        </ul>

        <h3>What is stored</h3>
        <ul>
          <li>Your Emruz account: email address and sign-in details.</li>
          <li>Registered apps: the name the app gives itself, its redirect addresses and the IP address that registered it.</li>
          <li>Connections you approve: which app, when, when last used, and when revoked.</li>
          <li>Kits you have: which kit, which release, and for purchases the Stripe IDs and your answer to what made you buy. Card details stay with Stripe.</li>
          <li>
            Not stored: your prompts, conversations, code or files, and what you search for. The server only receives requests to list,
            search and read skills.
          </li>
        </ul>

        <h3>Audit log</h3>
        <p>
          The server records app registration, consent, token issue and refresh, refused codes, refresh token reuse, revocations, purchases and
          changes to kits, and each skill read or refused, with the account, app, IP address and time. Audit entries are deleted after 365
          days, revoked connections a year after revocation, and expired codes and refresh tokens daily.
        </p>

        <h3>Rate limits</h3>
        <p>Over a limit, the server answers 429 with Retry-After. Limits apply before tokens are checked against the database.</p>
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th scope="col">What</th>
                <th scope="col">Limit</th>
              </tr>
            </thead>
            <tbody>
              {limitRows.map((r) => (
                <tr key={r.what}>
                  <td>{r.what}</td>
                  <td className="whitespace-nowrap">
                    {r.rule.limit.toLocaleString('en-US')} per {per(r.rule.windowSeconds)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>Kit content</h3>
        <ul>
        <li>
          Kit content comes from published releases of a private GitHub repository, read with a read-only token. Each release is checked
          against its SHA-256 checksums before it is served; if a release fails, the last good one keeps being served.
        </li>
        </ul>

        <h2 id="chat">{ASSISTANT_NAME} chat</h2>
        <p>The {ASSISTANT_NAME} chat apps are not released yet. Their security and data details will be added here when they are.</p>

        <h2 id="workbench">Partner Workbench</h2>
        <p>Partner Workbench is not released yet. Its security and data details will be added here when it is.</p>

        <h2 id="hosting">Hosting for emruz.com</h2>
        <ul>
          <li>emruz.com runs on Netlify: serverless functions, a Netlify Database (Postgres) and Netlify Blobs. All traffic is over HTTPS.</li>
          <li>Payments are handled by Stripe.</li>
        </ul>

        <h2 id="report">Questions and reports</h2>
        <p>
          For a security questionnaire, a question about this page, or to report a vulnerability, email 
          <a href={`mailto:${SECURITY_CONTACT}`}>{SECURITY_CONTACT}</a>.
        </p>
      </div>
    </LegalPage>
  );
}
