'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { Container } from '@/components';
import {
  categories,
  functions,
  scale,
  NOT_SURE,
  profileQuestions,
  tierInfo,
  targetTier,
  inScope,
  notApplicable,
  profileDone,
  type Answers,
  type Profile,
  type Tier,
} from '@/content/self-assessment';
import { OBLIGATION_KEYS, obligationInfo } from '@/content/obligation-keys';
import { finish, saveProgress } from './actions';

/** One step per CSF Function */
const LAST = functions.length;


type SaveFn = (id: string, data: { step: unknown; profile: unknown; answers: unknown }) => Promise<{ ok: boolean }>;
type FinishFn = (id: string, data: { profile: unknown; answers: unknown }) => Promise<{ ok: boolean; error?: string } | void>;

interface Props {
  id: string;
  initial: { step: number; profile: Profile; answers: Answers };
  hasHistory: boolean;
  /** Guided mode (workbench): staff save and finish on the customer's behalf */
  save?: SaveFn;
  done?: FinishFn;
}

export default function SelfAssessment({ id, initial, hasHistory, save = saveProgress, done: finishAction = finish }: Props) {
  const [step, setStep] = useState(Math.min(initial.step, LAST));
  const [profile, setProfile] = useState<Profile>(initial.profile);
  const [answers, setAnswers] = useState<Answers>(initial.answers);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [error, setError] = useState<string | null>(null);
  const [finishing, startFinish] = useTransition();
  const top = useRef<HTMLElement>(null);
  const first = useRef(true);

  // Autosave a moment after each change
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      setSaveState('saving');
      save(id, { step, profile, answers })
        .then((r) => setSaveState(r.ok ? 'saved' : 'error'))
        .catch(() => setSaveState('error'));
    }, 600);
    return () => clearTimeout(t);
  }, [id, step, profile, answers, save]);

  const ig: Tier = targetTier(profile);
  const go = (n: number) => {
    setStep(n);
    top.current?.scrollIntoView({ block: 'start' });
  };

  const done = () =>
    startFinish(async () => {
      setError(null);
      const r = await finishAction(id, { profile, answers });
      if (r && !r.ok) setError(r.error ?? 'Could not save. Please try again.');
    });

  const answeredCount = categories.flatMap((c) => inScope(c, ig, profile)).filter((q) => q.id in answers).length;
  const totalInScope = categories.flatMap((c) => inScope(c, ig, profile)).length;

  // Steps (1-based) for Functions with at least one question that applies
  const steps = functions
    .map((f, i) => (f.categories.some((c) => inScope(c, ig, profile).length) ? i + 1 : 0))
    .filter(Boolean);
  const nextStep = steps.find((n) => n > step);
  const prevStep = [...steps].reverse().find((n) => n < step) ?? 0;

  return (
    <section className="py-8 md:py-10 bg-surface min-h-[60vh] scroll-mt-20" ref={top}>
      <Container>
        {step > 0 && (
          <Progress step={step} answered={answeredCount} total={totalInScope} onJump={go} answers={answers} ig={ig} profile={profile} saveState={saveState} />
        )}

        {step === 0 && (
          <Intro profile={profile} setProfile={setProfile} ig={ig} onStart={() => go(steps[0] ?? 1)} resumed={Object.keys(answers).length > 0} hasHistory={hasHistory} />
        )}

        {step > 0 && (
          <FunctionStep
            index={step - 1}
            ig={ig}
            answers={answers}
            setAnswer={(qid, v) => setAnswers((a) => ({ ...a, [qid]: v }))}
            profile={profile}
            last={!nextStep}
            onBack={() => go(prevStep)}
            onNext={() => (nextStep ? go(nextStep) : done())}
            busy={finishing}
          />
        )}
        {error && <p role="alert" className="mt-4 text-danger-strong font-semibold">{error}</p>}
      </Container>
    </section>
  );
}

/* ---------- Intro and profile ---------- */

function Intro({
  profile,
  setProfile,
  ig,
  onStart,
  resumed,
  hasHistory,
}: {
  profile: Profile;
  setProfile: (p: Profile) => void;
  ig: Tier;
  onStart: () => void;
  resumed: boolean;
  hasHistory: boolean;
}) {
  return (
    <div className="grid lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2 bg-page border border-line rounded-xl p-6 md:p-8">
        <h2 className="text-2xl font-bold text-heading mb-1">About your organization</h2>
        <p className="text-body mb-6">A few questions set the right bar for you.</p>

        <div className="space-y-6">
          {profileQuestions.map((q) => (
            <fieldset key={q.key}>
              <legend className="font-semibold text-heading mb-2">{q.text}</legend>
              <div className="flex flex-wrap gap-2">
                {q.options.map((o) => {
                  const on = profile[q.key] === o.value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setProfile({ ...profile, [q.key]: o.value })}
                      className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                        on ? 'bg-primary border-primary text-on-primary' : 'bg-page border-input text-body hover:border-primary-soft'
                      }`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}


          <fieldset>
            <legend className="font-semibold text-heading mb-1">Which obligations do you answer to?</legend>
            <p className="text-sm text-muted mb-2">Optional. Pick any. Your report adds a view for each one.</p>
            <div className="flex flex-wrap gap-2">
              {OBLIGATION_KEYS.map((k) => {
                const chosen = profile.obligations ?? [];
                const on = chosen.includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setProfile({ ...profile, obligations: on ? chosen.filter((x) => x !== k) : [...chosen, k] })
                    }
                    className={`px-4 py-2 rounded-lg border text-sm font-medium text-left transition-colors ${
                      on ? 'bg-primary border-primary text-on-primary' : 'bg-page border-input text-body hover:border-primary-soft'
                    }`}
                  >
                    {on && <Check className="w-4 h-4 inline -mt-0.5 mr-1" aria-hidden />}
                    {obligationInfo[k].scoping}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>

        {profileDone(profile) && (
          <div className="mt-6 rounded-lg bg-surface-tint border border-primary-soft p-4">
            <p className="text-sm text-primary-hover">
              <span className="font-semibold">Your target profile: {tierInfo[ig].name}.</span> {tierInfo[ig].description}{' '}
              <span className="text-primary-hover">Aligned to {tierInfo[ig].csfTier}.</span>
            </p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!profileDone(profile)}
            onClick={onStart}
            className="inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {resumed ? 'Continue' : 'Start'} <ArrowRight className="w-4 h-4" />
          </button>
          {hasHistory && (
            <Link href="/assessments/self/history" className="px-5 py-3 rounded-lg font-semibold text-primary hover:bg-surface-tint">
              Your past results
            </Link>
          )}
        </div>
      </div>

      <aside className="space-y-4">
        <div className="bg-page border border-line rounded-xl p-6">
          <h3 className="font-bold text-heading mb-3">How it works</h3>
          <ol className="space-y-3 text-sm text-body">
            <li><span className="font-semibold">1.</span> Answer one or two questions for each of the 22 Categories in the NIST Cybersecurity Framework 2.0, grouped by Govern, Identify, Protect, Detect, Respond and Recover.</li>
            <li><span className="font-semibold">2.</span> Rate each one from &ldquo;Not in place&rdquo; to &ldquo;Fully&rdquo;. Pick &ldquo;Not sure&rdquo; if you don&rsquo;t know.</li>
            <li><span className="font-semibold">3.</span> Get your score, your biggest gaps, what closes them and how you stand against HIPAA, NIST 800-171, ISO 27001, SOC 2 or your cyber insurer.</li>
          </ol>
        </div>
        <div className="bg-page border border-line rounded-xl p-6">
          <h3 className="font-bold text-heading mb-2 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" /> Private by design
          </h3>
          <p className="text-sm text-body">
            Answers save as you go, so you can stop and come back from any device. Only you and the Emruz team can see them.
          </p>
        </div>
      </aside>
    </div>
  );
}

/* ---------- Progress ---------- */

function Progress({
  step,
  answered,
  total,
  onJump,
  answers,
  ig,
  profile,
  saveState,
}: {
  profile: Profile;
  saveState: 'saved' | 'saving' | 'error';
  step: number;
  answered: number;
  total: number;
  onJump: (n: number) => void;
  answers: Answers;
  ig: Tier;
}) {
  const pct = total ? Math.round((answered / total) * 100) : 0;
  return (
    <div className="mb-6">
      <div className="flex items-center justify-between text-sm text-body mb-2">
        <span>
          Step {step} of {functions.length}: {functions[step - 1]?.title}
        </span>
        <span>
          {pct}% answered
          <span className={`ml-3 ${saveState === 'error' ? 'text-danger-strong font-semibold' : 'text-muted'}`}>
            {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : 'Saved'}
          </span>
        </span>
      </div>
      <div className="h-2 bg-line rounded-full overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      <nav aria-label="CSF Functions" className="mt-3 flex flex-wrap gap-1.5">
        {functions.map((c, i) => {
          const qs = c.categories.flatMap((cat) => inScope(cat, ig, profile));
          const done = qs.length > 0 && qs.every((q) => q.id in answers);
          const current = step === i + 1;
          return (
            <button
              key={c.id}
              type="button"
              disabled={qs.length === 0}
              onClick={() => onJump(i + 1)}
              title={qs.length === 0 ? `${c.title}: doesn't apply` : c.title}
              aria-current={current ? 'step' : undefined}
              className={`min-w-10 h-8 px-2 rounded-full text-xs font-semibold border ${
                current
                  ? 'bg-primary text-on-primary border-primary'
                  : done
                    ? 'bg-surface-tint text-primary border-primary-soft'
                    : qs.length === 0
                      ? 'bg-surface-strong text-muted border-line line-through cursor-not-allowed'
                      : 'bg-page text-body border-input hover:border-primary-soft'
              }`}
            >
              {c.id}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

/* ---------- One CSF Function ---------- */

function FunctionStep({
  index,
  ig,
  answers,
  setAnswer,
  onBack,
  onNext,
  busy,
  profile,
  last,
}: {
  profile: Profile;
  last: boolean;
  busy: boolean;
  index: number;
  ig: Tier;
  answers: Answers;
  setAnswer: (id: string, v: number) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const f = functions[index];
  const cats = f.categories;
  const qs = cats.flatMap((c) => inScope(c, ig, profile));
  const complete = qs.every((q) => q.id in answers);
  let n = 0;

  return (
    <div className="bg-page border border-line rounded-xl p-6 md:p-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary mb-1">NIST CSF 2.0 Function {f.id}</p>
      <h2 className="text-2xl font-bold text-heading">{f.title}</h2>
      <p className="text-body mt-1 mb-6">{f.text}</p>

      {qs.length === 0 ? (
        <p className="rounded-lg bg-surface border border-line p-4 text-body">
          {cats.some((c) => notApplicable(c, ig, profile))
            ? 'This function doesn’t apply based on your answers about your organization. You can skip it.'
            : `This function isn’t expected for the ${tierInfo[ig].name} profile. You can skip it.`}
        </p>
      ) : (
        <div className="space-y-8">
          {cats.map((c) => {
            const cq = inScope(c, ig, profile);
            if (!cq.length) return null;
            return (
              <div key={c.id} className="border-t border-line pt-6 first:border-0 first:pt-0">
                <p className="text-xs font-mono text-muted">{c.id}</p>
                <h3 className="text-lg font-bold text-heading">{c.title}</h3>
                <p className="text-sm text-body mt-0.5 mb-4">{c.summary}</p>
                <div className="space-y-5">
                  {cq.map((q) => (
                    <fieldset key={q.id}>
                      <legend className="font-medium text-heading mb-3">
                        <span className="text-muted mr-2">{++n}.</span>
                        {q.text}
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {[...scale, { value: NOT_SURE, label: 'Not sure' }].map((o) => {
                          const on = answers[q.id] === o.value;
                          return (
                            <button
                              key={o.value}
                              type="button"
                              aria-pressed={on}
                              onClick={() => setAnswer(q.id, o.value)}
                              className={`px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors ${
                                on
                                  ? o.value === NOT_SURE
                                    ? 'bg-dark border-dark-raised text-on-primary'
                                    : 'bg-primary border-primary text-on-primary'
                                  : 'bg-page border-input text-body hover:border-primary-soft'
                              } ${o.value === NOT_SURE ? 'sm:ml-2' : ''}`}
                            >
                              {o.label}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-8 flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-body hover:bg-surface-strong">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center gap-3">
          {!complete && <span className="hidden sm:inline text-sm text-muted">Answer each question to continue</span>}
          <button
            type="button"
            disabled={!complete || busy}
            onClick={onNext}
            className="inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-2.5 rounded-lg font-semibold hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {last ? (busy ? 'Scoring…' : 'See results') : 'Next'} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
