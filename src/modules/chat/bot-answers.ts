import 'server-only';
import { ask, faqByKey, featuredQuestions, type ChatReply, type RelatedQuestion } from './answers';
import { askDb, dbEntryByKey, dbFeatured, liveDbVersion } from './kb-db';
import { currentVersion } from './kb-store';
import type { Bot, BotKb } from './bots';
import { ANSWER_AT, type Audience } from './core';
import type { MatchMode } from './meaning-store';

/**
 * A bot's answer (#100): its knowledge bases are searched in order and the first that answers
 * wins. emruz-kb (source 'github') also searches the site's pages and keeps audiences and actions.
 */

export interface BotAsker {
  audiences: Audience[];
  signedIn: boolean;
  /** Words only, for evaluation outside production (#104). */
  mode?: MatchMode;
}

export interface BotReply extends ChatReply {
  /** The knowledge base and version that answered, or the first one tried. */
  kb: string | null;
  kbVersion: string | null;
}

const versionOf = (k: BotKb) => (k.source === 'github' ? currentVersion() : liveDbVersion(k.id));

async function askOne(q: string, k: BotKb, version: string | null, who: BotAsker): Promise<ChatReply> {
  return k.source === 'github' ? ask(q, { ...who, version }) : askDb(q, k.id, version, who.mode);
}

export async function askBot(q: string, bot: Bot, who: BotAsker, key: string | null = null): Promise<BotReply> {
  let first: BotReply | null = null;
  const related: RelatedQuestion[] = [];
  for (const k of bot.kbs) {
    const version = await versionOf(k);
    // A suggested question: the entry itself, from the first knowledge base that has it
    if (key) {
      const r = k.source === 'github' ? await faqByKey(key, { ...who, version }) : await dbEntryByKey(key, k.id, version);
      if (r) return { ...r, kb: k.id, kbVersion: version };
    }
    const r = await askOne(q, k, version, who);
    // Two entries here too close to call: ask "Did you mean" rather than look further and guess
    if (r.answer.kind === 'none' && r.answer.confidence >= ANSWER_AT) return { ...r, kb: k.id, kbVersion: version };
    if (r.answer.kind !== 'none') return { ...r, related: [...r.related, ...related].slice(0, 3), kb: k.id, kbVersion: version };
    first ??= { ...r, kb: k.id, kbVersion: version };
    for (const x of r.related) if (!related.some((y) => y.key === x.key)) related.push(x);
  }
  if (!first) return { answer: { kind: 'none', confidence: 0 }, related: [], kb: null, kbVersion: null };
  const best = Math.max(first.answer.confidence, 0);
  // Nothing close: offer what the bot can help with, rather than a dead end (#104)
  const offered = related.length ? related.slice(0, 3) : await botFeatured(bot, who.audiences, 3);
  return { ...first, answer: { kind: 'none', confidence: best }, related: offered };
}

/** Starting questions: featured entries of the bot's knowledge bases, in order. */
export async function botFeatured(bot: Bot, audiences: Audience[], limit = 4): Promise<RelatedQuestion[]> {
  const out: RelatedQuestion[] = [];
  for (const k of bot.kbs) {
    if (out.length >= limit) break;
    const version = await versionOf(k);
    const more = k.source === 'github' ? await featuredQuestions(audiences, version, limit) : await dbFeatured(k.id, version, limit);
    for (const x of more) if (out.length < limit && !out.some((y) => y.key === x.key)) out.push(x);
  }
  return out;
}
