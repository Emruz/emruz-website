'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Check, ShieldCheck } from 'lucide-react';
import {
  packages,
  capabilities,
  families,
  familyBySlug,
  displayCode,
  alphabetical,
  includedCapabilities,
  newInEdition,
  packageHref,
  POWERED_BY,
  SOC_LINE,
  type FamilySlug,
} from '@/content/packages';

const familyStyle: Record<FamilySlug, string> = {
  EDR: 'bg-surface-strong text-body',
  MDR: 'bg-surface-tint text-primary',
  XDR: 'bg-surface-tint text-primary',
  DDR: 'bg-accent-surface text-accent',
};

interface Props {
  /** Compact preview: no filters or expansion; cards link to their family page */
  preview?: boolean;
  /** Show only one family (its family page) */
  family?: FamilySlug;
  /** Family filter buttons (full comparison only) */
  filters?: boolean;
}

export default function PackagePortfolio({ preview = false, family, filters = false }: Props) {
  const [filter, setFilter] = useState<FamilySlug | 'All'>('All');
  const [open, setOpen] = useState<string | null>(null);

  // Open the package named in the URL hash (e.g. /services/managed-security/xdr#XDR-ES)
  useEffect(() => {
    if (preview) return;
    const openFromHash = () => {
      const fromHash = decodeURIComponent(window.location.hash.slice(1));
      if (packages.some((p) => p.code === fromHash)) {
        setFilter('All');
        setOpen(fromHash);
        requestAnimationFrame(() =>
          document.getElementById(`pkg-${fromHash}`)?.scrollIntoView({ block: 'start' }),
        );
      }
    };
    const frame = requestAnimationFrame(openFromHash);
    window.addEventListener('hashchange', openFromHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', openFromHash);
    };
  }, [preview]);

  const active = family ?? (filter === 'All' ? null : filter);
  const shown = active ? packages.filter((p) => p.family === active) : packages;

  return (
    <div>
      {filters && !family && !preview && (
        <div role="group" aria-label="Filter by service" className="flex flex-wrap gap-2 mb-6">
          {(['All', ...families.map((f) => f.slug)] as const).map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
                filter === f ? 'bg-dark text-on-dark border-dark' : 'bg-page text-body border-input hover:bg-surface'
              }`}
            >
              {f === 'All' ? 'All editions' : familyBySlug(f).label}
            </button>
          ))}
        </div>
      )}

      {/* Every card the same height; while one is expanded, only its row grows */}
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 ${open ? '' : 'auto-rows-fr'}`}>
        {shown.map((pkg) => {
          const siblings = packages.filter((p) => p.family === pkg.family);
          const edition = siblings.indexOf(pkg);
          const prev = siblings[edition - 1];
          const included = includedCapabilities(pkg.code);
          const added = newInEdition(pkg.code);
          const isOpen = open === pkg.code;
          return (
            <article
              key={pkg.code}
              id={`pkg-${pkg.code}`}
              className={`scroll-mt-24 h-full flex flex-col bg-page rounded-xl border p-5 transition-shadow ${
                isOpen ? 'border-primary-soft shadow-lg' : 'border-line hover:shadow-md'
              }`}
            >
              <div className="flex-grow">
              <div className="flex items-center justify-between mb-3">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${familyStyle[pkg.family]}`}>
                  {familyBySlug(pkg.family).label}
                </span>
                {siblings.length > 1 && (
                  <span className="text-xs text-muted">
                    Edition {edition + 1} of {siblings.length}
                  </span>
                )}
              </div>
              <h3 className="text-2xl font-bold text-heading">{displayCode(pkg.code)}</h3>
              <p className="text-sm text-muted">{pkg.name}</p>
              <p className="mt-3 font-semibold text-heading">{pkg.tagline}</p>
              <p className="mt-1 text-sm text-body">{pkg.summary}</p>

              <p className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-body">
                <ShieldCheck className="w-4 h-4 text-primary" aria-hidden /> {SOC_LINE}
              </p>
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Included capabilities">
                {included.map((c) => {
                  const isNew = added.includes(c);
                  return (
                    <li
                      key={c}
                      title={capabilities[c].name}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        isNew ? 'bg-primary text-on-primary border-primary' : 'bg-surface text-body border-line'
                      }`}
                    >
                      {c}
                    </li>
                  );
                })}
              </ul>
              {prev && added.length > 0 && (
                <p className="mt-2 text-xs text-muted">
                  Highlighted: new compared with {displayCode(prev.code)}.
                </p>
              )}

              </div>

              <div className="mt-4 flex items-end justify-between gap-3">
                {preview ? (
                  <Link href={packageHref(pkg)} className="text-sm font-semibold text-primary hover:text-primary-hover">
                    View details →
                  </Link>
                ) : (
                  <button
                    onClick={() => setOpen(isOpen ? null : pkg.code)}
                    aria-expanded={isOpen}
                    aria-controls={`pkg-detail-${pkg.code}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary-hover"
                  >
                    {isOpen ? 'Hide details' : 'View details'}
                    <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                )}
                <span className="text-[11px] text-muted">{POWERED_BY}</span>
              </div>

              {!preview && isOpen && (
                <div id={`pkg-detail-${pkg.code}`} className="mt-4 pt-4 border-t border-line space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-1">Best for</h4>
                    <p className="text-sm text-body">{pkg.bestFor}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-1">Outcomes</h4>
                    <ul className="space-y-1">
                      {pkg.outcomes.map((o) => (
                        <li key={o} className="flex gap-2 text-sm text-body">
                          <Check className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                          {o}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-1">What&apos;s included</h4>
                    <dl className="space-y-2">
                      {alphabetical(included).map((c) => (
                        <div key={c} className="text-sm">
                          <dt className="font-semibold text-heading">
                            {capabilities[c].name} <span className="text-muted font-normal">({c})</span>
                          </dt>
                          <dd className="text-body">{capabilities[c].description}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                  <Link
                    href={`/contact?topic=${encodeURIComponent(displayCode(pkg.code))}`}
                    className="inline-block bg-primary text-on-primary text-sm px-4 py-2 rounded-lg font-semibold hover:bg-primary-hover transition-colors"
                  >
                    Discuss {displayCode(pkg.code)}
                  </Link>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
