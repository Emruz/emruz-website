// Motiv Brain page copy (#114). Every claim traces to the Brain roadmap and design in
// Emruz/motiv-brain (docs/roadmap.md, docs/design.md, 2026-11-29) or the approved requirement
// (product/pm/requirements/brain-page.md). Features are planned, never described as available.

export const brainWhat = [
  {
    title: 'Remembers what you know',
    text: 'Your notes, projects, decisions and the people you work with, kept as memory your AI tools can use. Answers will cite their sources and dates, so you can trust and age what it tells you.',
  },
  {
    title: 'Flags what it isn’t sure of',
    text: 'Planned to point out gaps, pages that have gone stale and things that contradict each other, instead of guessing.',
  },
  {
    title: 'A second you',
    text: 'Draft, review and think through decisions with a twin that knows how you work, so you can hand off tasks to a second self.',
  },
  {
    title: 'Connects to your AI tools',
    text: 'Planned to connect to AI tools that support MCP, such as Claude, so a new session already knows your project. Tools without MCP support won’t see it.',
  },
];

export const brainPrivacy = [
  { title: 'Your files, on your computer', text: 'Memory lives in a vault of plain Markdown files in git that you own. You can open it in any editor, and it works with Obsidian.' },
  { title: 'A local model, always', text: 'A local AI model is always installed. Content you mark local-only is only ever read by it.' },
  { title: 'Cloud models are optional', text: 'You can add a frontier model for heavier work. It never sees local-only content.' },
  { title: 'Encrypted backup', text: 'Backups are encrypted on your computer before they leave it, with a recovery key only you hold.' },
];

export const brainTogether = [
  { name: 'Motiv', text: 'Meetings you record in Motiv feed Motiv Brain, so what was agreed becomes memory.' },
  { name: 'Emruz kits', text: 'The kits already write project context in the Brain vault layout, and Motiv Brain gives them that context back.' },
  { name: 'Each one alone', text: 'Each product works on its own. Removing one leaves the other working.' },
];

export const brainFaq = [
  {
    q: 'When is Motiv Brain available?',
    a: 'It isn’t available yet and we don’t give dates. Join the waiting list and we’ll email you when it’s ready.',
  },
  {
    q: 'What comes first?',
    a: 'Motiv Brain launches with a desktop app. Before that, a small group tests the command-line version. Tick the beta box on the form to apply.',
  },
  {
    q: 'What will it cost?',
    a: 'After launch, the same as Motiv Pro. Founders reserve a lifetime licence at a lower price now and pay nothing until release.',
  },
  {
    q: 'How does the founder’s reservation work?',
    a: 'You save a card with Stripe; nothing is charged. When Motiv Brain is ready we email you, and your card is charged seven days later, on release day. Cancel at no cost any time before the charge. Places are limited because one person supports the first release.',
  },
  {
    q: 'What computer do I need?',
    a: 'At least 8 GB of memory and 5 GB of free disk; 16 GB and 15 GB are recommended. The same machine can run Motiv too, sharing one local model.',
  },
  {
    q: 'Do I need Motiv or the kits?',
    a: 'No. Motiv Brain works on its own, with notes, files and other sources. It’s worth more alongside Motiv and the kits.',
  },
  {
    q: 'Does my data go to Emruz?',
    a: 'Your memory doesn’t. Your vault stays on your computer and in backups encrypted with your keys. Emruz receives only the licence check, and a support question if you choose to send one with Ask Emruz, where you see exactly what is sent first.',
  },
];
