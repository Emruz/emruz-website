'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Tabs({ id, counts }: { id: string; counts: { flags: number; requests: number; obligations?: boolean } }) {
  const path = usePathname();
  const base = `/workbench/e/${id}`;
  const tabs = [
    { href: base, label: 'Overview', exact: true },
    { href: `${base}/intake`, label: 'Intake' },
    { href: `${base}/assess`, label: 'Assess', badge: counts.flags },
    { href: `${base}/evidence`, label: 'Evidence', badge: counts.requests },
    ...(counts.obligations ? [{ href: `${base}/obligations`, label: 'Obligations' }] : []),
    { href: `${base}/report`, label: 'Report' },
  ];
  return (
    <nav className="flex gap-1 border-b border-line mb-6 overflow-x-auto" aria-label="Engagement">
      {tabs.map((t) => {
        const on = t.exact ? path === t.href : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center px-4 -mb-px border-b-2 text-sm font-semibold whitespace-nowrap ${on ? 'border-primary text-primary' : 'border-transparent text-body hover:text-heading'}`}
          >
            {t.label}
            {!!t.badge && <span className="ml-1.5 text-xs bg-danger-surface text-danger-strong rounded-full px-1.5 py-0.5">{t.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
