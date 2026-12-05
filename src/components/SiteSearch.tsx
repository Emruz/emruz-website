'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { findPages, type NavLink } from '@/content/navigation';

/** Find a page on the site by name, for the not-found and error pages (#116). */
export default function SiteSearch({ pages }: { pages: NavLink[] }) {
  const id = useId();
  const [q, setQ] = useState('');
  const found = findPages(pages, q).slice(0, 8);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-heading">Search the site</label>
      <div className="relative mt-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id={id}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="For example: Motiv download, kits, vCISO"
          autoComplete="off"
          className="w-full min-h-11 rounded-lg border border-input pl-10 pr-4 focus:border-primary focus:ring-2 focus:ring-primary-soft"
        />
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {q.trim() ? `${found.length} ${found.length === 1 ? 'page' : 'pages'} found` : ''}
      </p>
      {q.trim() && (
        found.length ? (
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
            {found.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="flex min-h-11 flex-col justify-center px-4 py-2 hover:bg-surface">
                  <span className="font-semibold text-primary">{p.label}</span>
                  {p.description && <span className="text-sm text-muted">{p.description}</span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-body">
            No page matches that. Try a shorter word, or <Link href="/contact" className="font-semibold text-primary underline">ask us</Link>.
          </p>
        )
      )}
    </div>
  );
}
