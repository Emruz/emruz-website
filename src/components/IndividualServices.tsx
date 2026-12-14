import Link from 'next/link';
import { ArrowRight, CloudUpload, Fingerprint, GraduationCap, Lock, Network, Radar } from 'lucide-react';
import { addOnLines, managedSecurityHref, POWERED_BY } from '@/content/packages';

const ICONS: Record<string, typeof Radar> = {
  SPM: Radar,
  ZTI: Fingerprint,
  ZTNA: Network,
  PSA: GraduationCap,
  DRM: Lock,
};

/** Managed security services sold on their own or alongside any EDR, MDR, XDR or ΔDR edition. */
export default function IndividualServices() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {addOnLines.map((l) => {
        const Icon = ICONS[l.slug] ?? CloudUpload;
        return (
          <Link
            key={l.slug}
            href={managedSecurityHref(l.path)}
            className="group flex flex-col bg-page rounded-xl border border-line p-6 hover:shadow-lg transition-shadow"
          >
            <div className="flex items-center gap-3 mb-3">
              <span className="w-12 h-12 flex-shrink-0 rounded-xl bg-dark text-on-dark flex items-center justify-center">
                <Icon className="w-6 h-6" aria-hidden />
              </span>
              <div>
                <h3 className="text-xl font-bold text-heading">{l.label}</h3>
                <p className="text-sm text-muted">{l.name}</p>
              </div>
            </div>
            <p className="font-semibold text-heading">{l.tagline}</p>
            <p className="mt-2 text-body text-sm flex-1">{l.summary}</p>
            <span className="mt-4 inline-flex items-center gap-1 font-semibold text-primary group-hover:gap-2 transition-all">
              Learn more <ArrowRight className="w-4 h-4" />
            </span>
            <span className="block mt-3 text-[11px] text-muted">{POWERED_BY}</span>
          </Link>
        );
      })}
    </div>
  );
}
