import Link from 'next/link';
import { LucideIcon } from 'lucide-react';
import Card from './Card';

interface ServiceCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  benefits: string[];
  href: string;
  ctaLabel?: string;
  color?: 'blue' | 'teal' | 'purple' | 'slate';
  /** A text link instead of a button, like the add-on tiles */
  ctaStyle?: 'button' | 'link';
  /** Small print under the button */
  note?: string;
}

const colorMap = {
  blue: { bg: 'bg-gradient-to-br from-primary to-primary-hover', text: 'text-on-primary' },
  teal: { bg: 'bg-gradient-to-br from-primary to-primary-hover', text: 'text-on-primary' },
  purple: { bg: 'bg-gradient-to-br from-accent to-accent', text: 'text-on-primary' },
  slate: { bg: 'bg-dark', text: 'text-on-dark' },
};

export default function ServiceCard({
  icon: Icon,
  title,
  description,
  benefits,
  href,
  ctaLabel = 'Learn More',
  color = 'blue',
  note,
  ctaStyle = 'button',
}: ServiceCardProps) {
  return (
    <Card hoverable className="flex flex-col relative overflow-hidden">
      {/* Gradient background accent */}
      <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-surface-tint to-accent-surface rounded-full -mr-12 -mt-12 opacity-30"></div>

      {/* Icon */}
      <div className={`${colorMap[color].bg} ${colorMap[color].text} w-14 h-14 rounded-xl flex items-center justify-center mb-4 relative z-10 shadow-lg`}>
        <Icon className="w-7 h-7" />
      </div>

      {/* Title */}
      <h3 className="text-xl font-bold text-heading mb-2">{title}</h3>

      {/* Description */}
      <p className="text-body mb-4 flex-grow">{description}</p>

      {/* Benefits */}
      {benefits.length > 0 && (
        <ul className="space-y-2 mb-6">
          {benefits.map((benefit, i) => (
            <li key={i} className="flex items-start">
              <span className="text-primary mr-2">✓</span>
              <span className="text-sm text-body">{benefit}</span>
            </li>
          ))}
        </ul>
      )}

      {/* CTA */}
      <Link
        href={href}
        className={
          ctaStyle === 'link'
            ? 'inline-flex items-center font-semibold text-heading hover:text-primary transition-colors mt-auto'
            : 'inline-flex items-center bg-primary text-on-primary px-4 py-2 rounded-lg font-semibold hover:bg-primary-hover transition-colors mt-auto'
        }
      >
        {ctaLabel} →
      </Link>
      {note && <span className="block mt-3 text-[11px] text-muted">{note}</span>}
    </Card>
  );
}
