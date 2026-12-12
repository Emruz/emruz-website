// Snapshot helpers (#179). Pure; tests load this file directly.

/** JSON turns dates into strings: turn *_at and *_on fields back into dates. */
export function reviveDates<T>(v: T): T {
  if (Array.isArray(v)) return v.map(reviveDates) as T;
  if (!v || typeof v !== 'object' || v instanceof Date) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    out[k] = typeof x === 'string' && /_(at|on)$/.test(k) && /^\d{4}-\d{2}-\d{2}T/.test(x) ? new Date(x) : reviveDates(x);
  }
  return out as T;
}
