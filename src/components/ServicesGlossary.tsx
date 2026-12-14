import Link from 'next/link';
import { addOnLines, managedSecurityHref } from '@/content/packages';

/** Glossary entries for the individual services, each linking to its page. */
export default function ServicesGlossary() {
  return (
    <>
      <h3 className="text-xl font-bold text-heading mt-12 mb-1">Individual services</h3>
      <p className="text-body mb-6">Available on their own or with any EDR, MDR, XDR or ΔDR edition.</p>
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
        {addOnLines.map((l) => (
          <div key={l.slug} className="flex gap-4">
            <dt className="w-20 flex-shrink-0">
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-surface-tint text-primary-hover border-primary-soft">
                {l.label}
              </span>
            </dt>
            <dd>
              <Link href={managedSecurityHref(l.path)} className="font-semibold text-heading hover:text-primary">
                {l.name} →
              </Link>
              <p className="text-sm text-body">{l.brief}</p>
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
