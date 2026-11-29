import Link from 'next/link';
import { statusLabel, reportStatusLabel, flagInfo, type EngagementStatus, type ReportStatus, type Flag } from '@/content/workbench';

export const fmtDate = (d: Date | string | null | undefined) =>
  d ? new Date(typeof d === 'string' && d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium' }) : '';
export const fmtTime = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' }) : '';

const statusTone: Record<EngagementStatus, string> = {
  intake: 'bg-surface-strong text-body border-line',
  fieldwork: 'bg-surface-tint text-primary border-primary-soft',
  review: 'bg-warning-surface text-warning-strong border-warning-line',
  delivered: 'bg-success-surface text-success-strong border-success-line',
  closed: 'bg-surface-strong text-muted border-line',
};
const reportTone: Record<ReportStatus, string> = {
  draft: 'bg-surface-strong text-body border-line',
  in_review: 'bg-warning-surface text-warning-strong border-warning-line',
  changes_requested: 'bg-danger-surface text-danger-strong border-danger-line',
  approved: 'bg-success-surface text-success-strong border-success-line',
  sent: 'bg-surface-tint text-primary border-primary-soft',
};

const pill = 'inline-block text-xs font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap';

export const StatusBadge = ({ status }: { status: EngagementStatus }) => (
  <span className={`${pill} ${statusTone[status]}`}>{statusLabel[status]}</span>
);
export const ReportBadge = ({ status }: { status: ReportStatus }) => (
  <span className={`${pill} ${reportTone[status]}`}>{reportStatusLabel[status]}</span>
);
const flagTone = { red: 'bg-danger-surface text-danger-strong border-danger-line', amber: 'bg-warning-surface text-warning-strong border-warning-line', gray: 'bg-surface text-body border-line' };
export const FlagBadge = ({ flag }: { flag: Flag }) => <span className={`${pill} ${flagTone[flagInfo[flag].tone]}`}>{flagInfo[flag].label}</span>;

export const card = 'bg-page border border-line rounded-xl';
export const btn = 'inline-flex items-center justify-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-lg font-semibold hover:bg-primary-hover disabled:opacity-50';
export const btnGhost = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-semibold text-body border border-input hover:bg-surface';
export const input = 'w-full px-3 py-2 border border-input rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary-soft';
export const label = 'block text-sm font-semibold text-heading mb-1';

export function WorkbenchNav({ current, isAdmin }: { current: 'engagements' | 'self' | 'clients' | 'staff' | 'partners'; isAdmin: boolean }) {
  const items = [
    { key: 'engagements', label: 'Engagements', href: '/workbench' },
    { key: 'self', label: 'Self-assessments', href: '/workbench/self' },
    { key: 'clients', label: 'Clients', href: '/workbench/clients' },
    ...(isAdmin ? [{ key: 'staff', label: 'Staff', href: '/workbench/staff' }, { key: 'partners', label: 'Partners', href: '/workbench/partners' }] : []),
  ];
  return (
    <nav className="flex gap-1 border-b border-line mb-6" aria-label="Workbench">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={current === i.key ? 'page' : undefined}
          className={`px-4 py-2 -mb-px border-b-2 text-sm font-semibold ${current === i.key ? 'border-primary text-primary' : 'border-transparent text-body hover:text-heading'}`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Meter({ value, total, tone = 'bg-primary' }: { value: number; total: number; tone?: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="h-1.5 bg-surface-strong rounded-full overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
