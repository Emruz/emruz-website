import Link from 'next/link';
import { Container, DetailHeader } from '@/components';

// Restore a Motiv Brain backup without Brain (#168). Unlisted on purpose (owner, 2026-12-10): not in the
// sitemap, not linked from public pages, noindex. People reach it from a chat or FAQ answer (emruz-kb
// brain-restore-without-brain). Summarizes motiv-brain 0.8.0 docs/restore-without-brain.md, which every
// backup carries as RESTORE.md with the script; the backup's own copy is the full, versioned recipe.

export const metadata = {
  title: 'Restore a Motiv Brain backup without Brain',
  description: 'How to check and decrypt a Motiv Brain backup with free, standard tools and your recovery key, with no Emruz service.',
  robots: { index: false, follow: false },
};

const code = 'break-words bg-surface px-1 font-mono text-sm text-heading';
const block = 'mt-3 overflow-x-auto rounded-lg border border-line bg-surface p-4 font-mono text-sm text-heading';

export default function BrainRestorePage() {
  return (
    <>
      <DetailHeader
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Motiv', href: '/motiv' }, { label: 'Motiv Brain', href: '/motiv/brain' }, { label: 'Restore without Brain' }]}
        title="Restore without Brain"
        summary="Your notes are plain Markdown files in your vault folder. This page is for the other case: you have only your encrypted backup and your recovery key, and Motiv Brain is not available."
      />
      <section className="py-10 md:py-12">
        <Container>
          <article className="legal max-w-3xl text-body leading-relaxed">
            <p>
              Everything here uses free, standard tools. No Emruz service is involved: the backup lives in your own git repository. Brain puts
              the full recipe (<code className={code}>RESTORE.md</code>) and the script <code className={code}>restore-without-brain.sh</code> in
              every backup, so they are always next to your notes, and we test them on every Brain change.
            </p>

            <h2>What you need</h2>
            <ul>
              <li>
                Your recovery key: the line that starts with <code className={code}>AGE-SECRET-KEY-1</code>, shown once when you set up Brain.
              </li>
              <li>The address of your backup repository and a login or token that can read it.</li>
              <li>
                <code className={code}>git</code>, <code className={code}>age</code> (from age-encryption.org, or <code className={code}>rage</code>)
                with <code className={code}>age-keygen</code>, <code className={code}>ssh-keygen</code> from OpenSSH 8.9 or later,{' '}
                <code className={code}>openssl</code> 3 and <code className={code}>bash</code>.
              </li>
            </ul>
            <p>
              On a Mac: <code className={code}>brew install age openssl@3</code>. The script finds Homebrew&apos;s OpenSSL 3, because the macOS{' '}
              <code className={code}>openssl</code> is LibreSSL. On Debian or Ubuntu:{' '}
              <code className={code}>sudo apt install git age openssh-client openssl</code>. On Windows: install Git for Windows (it includes bash,
              ssh-keygen and openssl) and age, then use Git Bash.
            </p>

            <h2>Run the script</h2>
            <p>
              Clone your backup repository (or download <code className={code}>restore-without-brain.sh</code> from it), then run the script with
              your backup address and a new folder for your notes:
            </p>
            <pre className={block}>bash restore-without-brain.sh https://github.com/you/your-backup.git ~/restored-vault</pre>
            <p>
              It asks for the recovery key without showing it, checks the whole backup and stops at the first check that fails. Then it shows the
              last backup it reached (its number, date and device) and asks you to confirm before it writes your notes into the new folder. To read
              the key from a file instead, add <code className={code}>--identity</code> and the file. Keep that file private and delete it afterwards.
            </p>

            <h2>What it checks</h2>
            <ul>
              <li>The restore anchor in the first backup matches your recovery key, before anything is decrypted. If it doesn&apos;t, the backup wasn&apos;t made with your key.</li>
              <li>Each backup follows the one before it, in order, with matching hashes.</li>
              <li>Each backup is signed by one of your devices.</li>
              <li>The decrypted notes are the ones the backup says it carries.</li>
            </ul>
            <p>
              <code className={code}>RESTORE.md</code> in your backup lists every step with the commands, if you&apos;d rather check by hand.
            </p>

            <h2>Limits</h2>
            <ul>
              <li>
                The script decrypts the first backup before it can check that backup&apos;s signature, because your devices&apos; keys are inside
                it. The anchor has already tied the backup to your recovery key by then, and nothing is written until every check passes and you
                confirm.
              </li>
              <li>Run it on a computer you trust: keys made from your recovery key briefly appear on the openssl command line (the recovery key itself never does).</li>
              <li>
                Nothing can prove a backup is the newest one. Someone who controls your backup repository could put back an older, genuine state,
                so check the date and device of the last backup before you confirm.
              </li>
              <li>Content you kept local-only was never in the backup, unless you turned on backing it up. Your computer&apos;s own backups hold it.</li>
            </ul>

            <p className="mt-8">
              <Link href="/motiv/brain#backup">Backup and restore with Brain</Link>
            </p>
          </article>
        </Container>
      </section>
    </>
  );
}
