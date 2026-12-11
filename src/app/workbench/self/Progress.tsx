import type { Answers, Profile, Tier } from '@/content/self-assessment';
import { progressOf } from '@/content/self-assessment';

function Answer({ value }: { value: string | null }) {
  return value ? (
    <span className="shrink-0 self-start rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-semibold text-heading">{value}</span>
  ) : (
    <span className="shrink-0 self-start text-xs italic text-muted">Not answered yet</span>
  );
}

const row = 'flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4';

/** Read-only answers so far on an unfinished self-assessment (#156). No score. */
export default function Progress({ answers, profile, tier }: { answers: Answers; profile: Profile; tier: Tier }) {
  const p = progressOf(answers, profile, tier);
  return (
    <div className="mt-6 space-y-6">
      <div>
        <h2 className="font-bold text-heading">Profile</h2>
        <ul className="mt-1 divide-y divide-line text-sm">
          {p.profile.map((q) => (
            <li key={q.key} className={row}>
              <span className="text-body">{q.text}</span>
              <Answer value={q.answer} />
            </li>
          ))}
        </ul>
      </div>
      {p.functions.map((f) => (
        <div key={f.id}>
          <h2 className="font-bold text-heading">{f.title}</h2>
          {f.categories.map((c) => (
            <div key={c.id} className="mt-2">
              <h3 className="text-sm font-semibold text-muted">{c.title}</h3>
              <ul className="divide-y divide-line text-sm">
                {c.questions.map((q) => (
                  <li key={q.id} className={row}>
                    <span className="text-body">{q.text}</span>
                    <Answer value={q.answer} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
