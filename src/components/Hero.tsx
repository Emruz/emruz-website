import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

interface HeroProps {
  headline: string;
  subheadline: string;
  primaryCta?: {
    label: string;
    href: string;
  };
  secondaryCta?: {
    label: string;
    href: string;
  };
  backgroundClass?: string;
}

export default function Hero({
  headline,
  subheadline,
  primaryCta = { label: 'Schedule an assessment', href: '/contact?topic=Assessment' },
  secondaryCta = { label: 'Learn more', href: '#services' },
  backgroundClass = 'bg-gradient-to-br from-dark via-dark-accent to-dark',
}: HeroProps) {
  return (
    <section className={`${backgroundClass} py-14 md:py-20 relative overflow-hidden`}>
      {/* Decorative elements */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-accent rounded-full mix-blend-multiply filter blur-3xl opacity-20 animate-pulse"></div>
      <div className="absolute -bottom-8 left-20 w-72 h-72 bg-primary rounded-full mix-blend-multiply filter blur-3xl opacity-20"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="max-w-3xl">
          {/* Headline */}
          <h1 className="text-4xl md:text-5xl font-bold text-on-dark mb-5 leading-tight">
            {headline}
          </h1>

          {/* Subheadline */}
          <p className="text-lg md:text-xl text-on-dark mb-8 leading-relaxed">
            {subheadline}
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href={primaryCta.href}
              className="inline-flex items-center justify-center bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors shadow-lg"
            >
              {primaryCta.label}
              <ArrowRight className="w-5 h-5 ml-2" />
            </Link>

            <Link
              href={secondaryCta.href}
              className="inline-flex items-center justify-center bg-on-dark/10 backdrop-blur-sm text-on-dark px-6 py-3 rounded-lg font-semibold border-2 border-on-dark/30 hover:bg-on-dark/20 transition-all"
            >
              {secondaryCta.label}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
