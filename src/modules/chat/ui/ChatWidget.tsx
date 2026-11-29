'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { MessageCircle, Send, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import ChatLeadForm from './ChatLeadForm';
import { ChatLink as Link, chatHeaders, openFromEmbed, useEmbed, type ChatEmbed } from './embed';

/**
 * Site chat bot (#93): answers from the FAQs and page text the visitor may see. No AI model.
 * The launcher tucks away while someone is in a form or when it would sit over a form's
 * buttons, and sits above the cookie banner while that shows.
 */

interface Related {
  key: string;
  question: string;
}
interface Action {
  id: string;
  prompt: string;
  label: string;
  href: string;
  form?: 'call';
}
type Answer =
  | { kind: 'faq'; key: string; question: string; html: string; href: string | null; actions: Action[]; confidence: number }
  | { kind: 'page'; path: string; title: string; snippet: string; confidence: number }
  | { kind: 'none'; confidence: number };
/** The bot answering on this page (#100). */
interface BotView {
  key: string;
  name: string;
  greeting: string | null;
  color: string | null;
  /** The words on the chat button (#103). */
  launcher: string | null;
}
interface Reply {
  answer: Answer;
  related: Related[];
  bot?: BotView;
  /** Log row for ratings and clicks (#94); null if the log write failed. */
  log: string | null;
}

/** Ratings, clicks and accepted actions (#94). Fire and forget; keepalive lets it finish during navigation. */
function sendEvent(embed: ChatEmbed | null, body: { log: string; kind: 'rate'; rating: 1 | -1 } | { log: string; kind: 'click' | 'action_accepted'; target: string }) {
  void fetch('/api/chat/event', {
    method: 'POST',
    headers: chatHeaders(embed, { 'content-type': 'application/json' }),
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}
type Message =
  | { id: number; from: 'you'; text: string }
  | { id: number; from: 'bot'; reply: Reply }
  | { id: number; from: 'bot'; error: string }
  | { id: number; from: 'bot'; note: string };
type LeadKind = 'lead' | 'call';

const MAX = 300;

export default function ChatWidget() {
  const embed = useEmbed();
  const [open, setOpenState] = useState(false);
  const setOpen = useCallback(
    (v: boolean) => {
      setOpenState(v);
      embed?.onOpenChange(v);
    },
    [embed],
  );
  const [tucked, setTucked] = useState(false);
  const [lift, setLift] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState<Related[] | null>(null);
  const [bot, setBot] = useState<BotView | null>(null);
  // A customer's own privacy page (#103)
  const [privacy, setPrivacy] = useState<string | null>(null);
  const botKey = useRef<string | null>(null);
  const loadedFor = useRef<string | null>(null);
  // The page the visitor is on picks the bot: this site's path, or the framing page's when embedded
  const pathname = usePathname();
  const page = embed ? embed.path : pathname;
  const forced = embed?.bot ?? null;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [leadForm, setLeadForm] = useState<{ kind: LeadKind; log: string | null } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const panelId = useId();

  // Tuck the launcher away while someone is in a form, or when it would sit over a form's buttons
  useEffect(() => {
    let frame = 0;
    const overlapsFormButton = () => {
      const l = launcher.current?.getBoundingClientRect();
      if (!l?.width) return false;
      for (const b of document.querySelectorAll('form button, form input[type="submit"], form [role="button"]')) {
        if (root.current?.contains(b)) continue;
        const r = b.getBoundingClientRect();
        if (r.width && r.height && r.left < l.right + 8 && r.right > l.left - 8 && r.top < l.bottom + 8 && r.bottom > l.top - 8) return true;
      }
      return false;
    };
    const update = () => {
      frame = 0;
      const el = document.activeElement;
      const inForm = el instanceof HTMLElement && !root.current?.contains(el) && !!el.closest('form') && !el.closest('[aria-label="Cookie choice"]');
      // Sit above the cookie banner while it shows
      const banner = document.querySelector('[aria-label="Cookie choice"]');
      setLift(banner ? Math.ceil(banner.getBoundingClientRect().height) : 0);
      setTucked(inForm || overlapsFormButton());
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', schedule);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      mo.disconnect();
    };
  }, []);

  // A new bot can take over as the visitor moves around the site (#100)
  const takeBot = useCallback((b: BotView | null | undefined) => {
    if (!b) return;
    if (botKey.current && botKey.current !== b.key) {
      setMessages((m) => (m.length ? [...m, { id: nextId.current++, from: 'bot', note: `You're now asking ${b.name}.` }] : m));
    }
    botKey.current = b.key;
    setBot(b);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  // Embedded and closed, the frame is sized to the button, which changes with its text (#103)
  useEffect(() => {
    if (!embed || open || !launcher.current) return;
    const r = launcher.current.getBoundingClientRect();
    embed.onSize(Math.ceil(r.width), Math.ceil(r.height));
  }, [embed, open, bot]);

  useEffect(() => {
    const want = `${page ?? ''}|${forced ?? ''}`;
    // Embedded, the bot is loaded straight away: its button text and color show before the chat opens (#103)
    if ((!open && !embed) || loadedFor.current === want) return;
    loadedFor.current = want;
    const qs = new URLSearchParams({ ...(page ? { path: page } : {}), ...(forced ? { bot: forced } : {}) });
    fetch(`/api/chat?${qs}`, { headers: chatHeaders(embed, { accept: 'application/json' }) })
      .then((r) => (r.ok ? r.json() : { suggestions: [] }))
      .then((d: { suggestions?: Related[]; bot?: BotView | null; privacy?: string | null }) => {
        setSuggestions(d.suggestions ?? []);
        setPrivacy(typeof d.privacy === 'string' && d.privacy.startsWith('https:') ? d.privacy : null);
        takeBot(d.bot);
      })
      .catch(() => setSuggestions([]));
  }, [open, page, forced, embed, takeBot]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages, busy, leadForm]);

  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => launcher.current?.focus(), 0);
  }, [setOpen]);

  const send = useCallback(
    async (q: string, key?: string) => {
      const question = q.trim().slice(0, MAX);
      if (!question || busy) return;
      setMessages((m) => [...m, { id: nextId.current++, from: 'you', text: question }]);
      setText('');
      setBusy(true);
      let msg: Message;
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: chatHeaders(embed, { 'content-type': 'application/json' }),
          body: JSON.stringify({ q: question, ...(key ? { key } : {}), ...(page ? { path: page } : {}), ...(forced ? { bot: forced } : {}) }),
        });
        if (res.status === 429) msg = { id: nextId.current++, from: 'bot', error: 'That was a lot of questions at once. Try again in a minute.' };
        else if (!res.ok) msg = { id: nextId.current++, from: 'bot', error: 'Something went wrong. Try again, or use the contact page.' };
        else {
          const reply = (await res.json()) as Reply;
          takeBot(reply.bot);
          msg = { id: nextId.current++, from: 'bot', reply };
        }
      } catch {
        msg = { id: nextId.current++, from: 'bot', error: 'Could not reach the site. Check your connection and try again.' };
      }
      setMessages((m) => [...m, msg]);
      setBusy(false);
    },
    [busy, embed, page, forced, takeBot],
  );

  // Log the click, and on small screens close the chat when a link in it is followed
  const followed = (log: string | null, target: string) => {
    if (log) sendEvent(embed, { log, kind: 'click', target });
    if (!embed && window.innerWidth < 640) setOpen(false);
  };

  return (
    <div ref={root} data-chat-widget className="print:hidden">
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Questions"
          onKeyDown={(e) => e.key === 'Escape' && close()}
          className={
            embed
              ? 'fixed inset-0 z-50 flex flex-col overflow-hidden rounded-xl border border-line bg-page'
              : 'fixed inset-x-2 bottom-2 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-xl border border-line bg-page shadow-2xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-96 sm:max-h-[70vh]'
          }
        >
          <div
            style={bot?.color ? { backgroundColor: bot.color } : undefined}
            className="flex items-center justify-between border-b border-line bg-primary px-4 py-3 text-on-primary"
          >
            <p className="font-semibold">{bot?.name ?? 'Questions'}</p>
            <button type="button" onClick={close} aria-label="Close questions" className="rounded-lg p-1 hover:bg-primary-hover">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div ref={list} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
            <p className="text-body">
              {bot?.greeting ?? (embed ? 'Ask a question. Answers link to the page they come from.' : 'Ask about our services, Motiv, kits or assessments. Answers link to the page they come from.')}
            </p>
            <p className="text-xs text-muted">
              Chats are saved to improve answers.{' '}
              {embed ? (
                // The chat host keeps the chats, so its notice applies, in a new tab
                <a href={privacy ?? `${embed.origin}/privacy`} target="_blank" rel="noopener noreferrer" className="underline">
                  Privacy
                </a>
              ) : (
                <Link href="/privacy" className="underline">
                  Privacy
                </Link>
              )}
            </p>
            {!messages.length && suggestions && suggestions.length > 0 && (
              <ul className="space-y-2" aria-label="Common questions">
                {suggestions.map((s) => (
                  <li key={s.key}>
                    <button
                      type="button"
                      onClick={() => send(s.question, s.key)}
                      className="w-full rounded-lg border border-primary-soft px-3 py-2 text-left text-primary-hover hover:bg-surface-tint"
                    >
                      {s.question}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {messages.map((m) =>
              m.from === 'you' ? (
                <p key={m.id} className="ml-8 rounded-lg bg-surface-tint px-3 py-2 text-heading">
                  <span className="sr-only">You: </span>
                  {m.text}
                </p>
              ) : 'error' in m ? (
                <p key={m.id} role="alert" className="mr-8 rounded-lg bg-warning-surface px-3 py-2 text-warning-strong">{m.error}</p>
              ) : 'note' in m ? (
                <p key={m.id} role="status" className="mr-8 rounded-lg bg-success-surface px-3 py-2 text-success-strong">{m.note}</p>
              ) : (
                <BotReply key={m.id} reply={m.reply} onAsk={send} onFollow={followed} onForm={(kind, log) => setLeadForm({ kind, log })} />
              ),
            )}
            {leadForm && (
              <ChatLeadForm
                key={`${leadForm.kind}-${leadForm.log}`}
                kind={leadForm.kind}
                log={leadForm.log}
                page={page}
                bot={forced}
                onCancel={() => setLeadForm(null)}
                onDone={(note) => {
                  setLeadForm(null);
                  setMessages((ms) => [...ms, { id: nextId.current++, from: 'bot', note }]);
                }}
              />
            )}
            {busy && <p className="mr-8 text-muted">Looking that up...</p>}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
            className="flex gap-2 border-t border-line p-3"
          >
            <label htmlFor={`${panelId}-q`} className="sr-only">Your question</label>
            <input
              ref={input}
              id={`${panelId}-q`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX}
              autoComplete="off"
              placeholder="Type a question"
              className="min-w-0 flex-1 rounded-lg border border-input px-3 py-2 text-base sm:text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-soft"
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              aria-label="Ask"
              className="rounded-lg bg-primary px-3 py-2 text-on-primary hover:bg-primary-hover disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      ) : (
        <button
          ref={launcher}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          aria-hidden={tucked || undefined}
          tabIndex={tucked ? -1 : undefined}
          style={lift || bot?.color ? { ...(lift ? { bottom: lift + 8 } : {}), ...(bot?.color ? { backgroundColor: bot.color } : {}) } : undefined}
          className={`fixed ${embed ? 'bottom-2 right-2' : 'bottom-4 right-4'} z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-on-primary shadow-lg transition-opacity hover:bg-primary-hover focus:outline-none focus:ring-4 focus:ring-primary-soft ${tucked ? 'pointer-events-none opacity-0' : ''}`}
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          {embed ? (
            // Embedded, the frame is only as wide as the button, so the text always shows
            <span>{bot?.launcher ?? 'Questions?'}</span>
          ) : (
            <>
              <span className="hidden sm:inline">{bot?.launcher ?? 'Questions?'}</span>
              <span className="sr-only sm:hidden">{bot?.launcher ?? 'Questions'}</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}

function BotReply({
  reply,
  onAsk,
  onFollow: follow,
  onForm,
}: {
  reply: Reply;
  onAsk: (q: string, key?: string) => void;
  onFollow: (log: string | null, target: string) => void;
  onForm: (kind: LeadKind, log: string | null) => void;
}) {
  const a = reply.answer;
  const router = useRouter();
  const embed = useEmbed();
  const [rated, setRated] = useState<1 | -1 | null>(null);
  const [actionsDone, setActionsDone] = useState(false);
  // Actions run only after the visitor says yes (#95)
  const accept = (x: Action) => {
    setActionsDone(true);
    if (reply.log) sendEvent(embed, { log: reply.log, kind: 'action_accepted', target: x.id });
    if (x.form) return onForm(x.form, reply.log);
    follow(null, x.href);
    if (embed) openFromEmbed(embed, x.href);
    else router.push(x.href);
  };
  const rate = (rating: 1 | -1) => {
    if (!reply.log || rated) return;
    setRated(rating);
    sendEvent(embed, { log: reply.log, kind: 'rate', rating });
  };
  return (
    <div className="mr-8 space-y-2 rounded-lg bg-surface px-3 py-2 text-heading">
      {a.kind === 'faq' && (
        <>
          <p className="font-semibold text-heading">{a.question}</p>
          {/* Sanitized on the server by renderMarkdown */}
          <div
            onClick={(e) => {
              const href = (e.target as HTMLElement).closest('a')?.getAttribute('href');
              if (!href?.startsWith('/') || href.startsWith('//')) return;
              follow(reply.log, href);
              // Embedded: site links open on the embedding site, in the same tab
              if (embed) {
                e.preventDefault();
                openFromEmbed(embed, href);
              }
            }}
            className="chat-answer space-y-2 [&_a]:text-primary [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5" dangerouslySetInnerHTML={{ __html: a.html }} />
          {a.href && (
            <Link href={a.href} onClick={() => follow(reply.log, a.href!)} className="inline-block font-semibold text-primary hover:underline">
              Read more
            </Link>
          )}
        </>
      )}
      {a.kind === 'page' && (
        <>
          <p>This page covers it:</p>
          <Link href={a.path} onClick={() => follow(reply.log, a.path)} className="font-semibold text-primary hover:underline">{a.title}</Link>
          {a.snippet && <p className="text-body">&ldquo;{a.snippet}&rdquo;</p>}
        </>
      )}
      {a.kind === 'none' && (
        <>
          <p>I don&apos;t have an answer for that yet. Leave your details and we&apos;ll reply, or ask for a call.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onForm('lead', reply.log)} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-on-primary hover:bg-primary-hover">
              Leave your details
            </button>
            <button type="button" onClick={() => onForm('call', reply.log)} className="rounded-lg border border-primary px-3 py-1.5 text-sm font-semibold text-primary hover:bg-surface-tint">
              Request a call
            </button>
          </div>
          {!embed && (
            <p className="text-xs">
              Or use the <Link href="/contact" onClick={() => follow(reply.log, '/contact')} className="text-primary underline">contact page</Link>.
            </p>
          )}
        </>
      )}
      {a.kind === 'faq' && a.actions.length > 0 && !actionsDone && (
        <div className="space-y-2 border-t border-line pt-2">
          {a.actions.map((x) => (
            <div key={x.id}>
              <p>{x.prompt}</p>
              <button
                type="button"
                onClick={() => accept(x)}
                className="mt-1 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
              >
                {x.label}
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setActionsDone(true)} className="text-xs text-muted underline">
            No thanks
          </button>
        </div>
      )}
      {reply.log && a.kind !== 'none' && (
        <div className="flex items-center gap-2 text-xs text-muted">
          {rated ? (
            <span role="status">Thanks for the feedback.</span>
          ) : (
            <>
              <span>Helpful?</span>
              <button type="button" onClick={() => rate(1)} aria-label="Yes, helpful" className="rounded-lg p-1 hover:bg-line">
                <ThumbsUp className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => rate(-1)} aria-label="No, not helpful" className="rounded-lg p-1 hover:bg-line">
                <ThumbsDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      )}
      {reply.related.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{a.kind === 'none' ? 'Did you mean' : 'Related'}</p>
          <ul className="mt-1 space-y-1">
            {reply.related.map((r) => (
              <li key={r.key}>
                <button type="button" onClick={() => onAsk(r.question, r.key)} className="text-left text-primary hover:underline">
                  {r.question}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
