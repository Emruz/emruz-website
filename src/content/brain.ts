// Motiv Brain page copy (#114). Every claim traces to the Brain roadmap and design in
// Emruz/motiv-brain (docs/roadmap.md, docs/design.md, 2026-11-29) or the approved requirement
// (product/pm/requirements/brain-page.md). Features are planned, never described as available, except
// encrypted backup and restore, which ship in motiv-brain 0.8.0 (#168; wording from its CHANGELOG, README
// and docs/restore-without-brain.md).
import { NOTICE_DAYS } from '@/lib/server/launch/core';

export const brainWhat = [
  {
    title: 'Remembers what you know',
    text: 'In development: your notes, projects, decisions and the people you work with, kept as memory your AI tools can use. Answers will cite their source and date, so you can check how current they are.',
  },
  {
    title: 'Flags what it isn’t sure of',
    text: 'It will point out gaps, pages that have gone stale and things that contradict each other, instead of guessing.',
  },
  {
    title: 'Help with your work',
    text: 'Planned: help drafting and reviewing your work, using what your vault knows.',
  },
  {
    title: 'Connects to your AI tools',
    text: 'In development: a connection to AI tools such as Claude through MCP (the standard AI tools use to connect to other apps), so a new session already knows your project. Tools without MCP won’t see it.',
  },
];

export const brainPrivacy = [
  { title: 'Your files, on your computer', text: 'Memory will live in a vault of plain Markdown files in git that you own. You’ll be able to open it in any editor, including Obsidian. Separate workspaces will keep each company or role apart.' },
  { title: 'A local model, always', text: 'Motiv Brain will always install a local AI model. Content you mark local-only will be read only by that model.' },
  { title: 'Cloud models are optional', text: 'You’ll be able to add a cloud model you pick for heavier work. It won’t see local-only content.' },
  { title: 'Encrypted backup', text: 'Backups leave your computer only encrypted and signed, in a git repository you choose. Your keys stay in your computer’s keychain, and the recovery key is shown once and checked when you set it up. The index will be encrypted too.' },
];

/** Backup and restore (#168), as shipped in motiv-brain 0.8.0. The emruz-kb entries with source /motiv/brain#backup say the same. */
export const brainBackup = [
  {
    title: 'Your first backup asks for your recovery key once',
    text: 'Brain uses it to make a restore anchor that only the key holder can create. Brain checks the key against your vault, uses it for the anchor and does not save it. Later backups and your other computers don’t ask for it. Keep the key on paper.',
  },
  {
    title: 'Restore on a new computer',
    text: 'Install Brain, run `brain backup restore --remote <your backup address>` and paste your recovery key. Brain checks the anchor and every backup, then shows the last one it reached: its number, date and device. Confirm only if that matches the last backup you made; nothing is written until you do. Then run `brain keys device add` on the new computer and approve it from one you already use.',
  },
  {
    title: 'Why a restore is refused',
    text: 'Brain refuses a backup it can’t verify: the restore anchor is missing or doesn’t match, the recovery key is wrong, the address points at another backup, or a backup was changed after it was made. Nothing is written. Check that you pasted the whole key (it starts with `AGE-SECRET-KEY-1`) and that the address is your own backup repository. If it still refuses, stop using that repository and contact us: someone else may have written to it.',
  },
  {
    title: 'Restore without Brain',
    text: 'Your notes are plain Markdown files, and the backup lives in your own git repository, so no Emruz service is needed. Every backup carries a restore recipe, `RESTORE.md`, and a script that check and decrypt it with git, age, ssh-keygen and OpenSSL 3. We test them on every Brain change.',
  },
];

export const brainTogether = [
  { name: 'Motiv', text: 'Planned: send meetings from Motiv to Motiv Brain.' },
  { name: 'Emruz kits', text: 'Planned: the kits will read and write project context in your Motiv Brain vault.' },
  { name: 'Each one alone', text: 'Motiv Brain will work on its own or with Motiv, sharing one model download. Removing one leaves the others working.' },
];

export const brainFaq = [
  {
    q: 'When is Motiv Brain available?',
    a: 'It isn’t available yet and we don’t give dates. Join the waiting list and we’ll email you when it’s ready.',
  },
  {
    q: 'What comes first?',
    a: 'Motiv Brain is planned to launch as a desktop app. Before that, a small group will test the command-line version. Check the beta box on the form to apply.',
  },
  {
    q: 'What will it cost?',
    a: 'After launch, the same monthly and yearly prices as Motiv Pro. A lifetime license is a founder offer only: limited places, reserved now and paid at release, until the closing date shown on this page.',
  },
  {
    q: 'How does the founder’s reservation work?',
    a: `You save a card with Stripe; nothing is charged. When Motiv Brain is ready we email you, and your card is charged ${NOTICE_DAYS} days later, on release day. Cancel at no cost any time before the charge. Places are limited because one person supports the first release.`,
  },
  {
    q: 'What computer do I need?',
    a: 'Motiv Brain will need at least 8 GB of memory and 5 GB of free disk; 16 GB and 15 GB will be recommended. The same computer will be able to run Motiv too, with one shared model download.',
  },
  {
    q: 'Do I need Motiv or the kits?',
    a: 'No. Motiv Brain will work on its own, with notes, files and other sources. Connecting it to Motiv meetings and the kits is planned.',
  },
  {
    q: 'Does my data go to Emruz?',
    a: 'Your memory won’t. Your vault will stay on your computer and in backups encrypted with your keys. Support answers will come from a local copy of the help content. Emruz will receive only the license check, and a support question if you choose to send one with Ask Emruz, where you’ll see exactly what is sent first.',
  },
];
