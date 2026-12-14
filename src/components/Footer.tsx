import Link from 'next/link';
import { Mail } from 'lucide-react';
import Logo from './Logo';

/** Footer (#181): Products lists Emruz's own software; Services has three links (all services, assessments,
 *  managed security) in place of the consulting, managed security and individual services columns. */
export default function Footer() {
  const currentYear = new Date().getFullYear();

  const sections = {
    company: [
      { label: 'About', href: '/about' },
      { label: 'Insights', href: '/insights' },
      { label: 'Contact', href: '/contact' },
    ],
    products: [
      { label: 'Motiv', href: '/motiv' },
      { label: 'Kits', href: '/kits' },
      { label: 'Emruz Suite', href: '/suite' },
    ],
    services: [
      { label: 'All services', href: '/services' },
      { label: 'Assessments', href: '/assessments' },
      { label: 'Managed Security', href: '/services/managed-security/compare' },
    ],
    legal: [
      { label: 'Privacy', href: '/privacy' },
      { label: 'Cookie settings', href: '/cookies' },
      { label: 'Privacy requests', href: '/privacy/request' },
      { label: 'Terms', href: '/terms' },
      { label: 'Motiv EULA', href: '/motiv/eula' },
      { label: 'Motiv security', href: '/motiv/security' },
    ],
  };

  return (
    <footer className="bg-dark text-on-dark">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Footer Grid */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 mb-8">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <Logo className="inline-block mb-4 text-[2.8125rem] text-on-dark" />
            <p className="text-on-dark-muted text-sm">
              Strategy and execution. Technical clarity without the overhead.
            </p>
          </div>

          {/* Company */}
          <div>
            <h3 className="font-semibold mb-4">Company</h3>
            <ul className="space-y-2">
              {sections.company.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-on-dark-muted hover:text-on-dark transition-colors text-sm"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Products: Emruz's own software only; managed security is a service (#181) */}
          <div>
            <h3 className="font-semibold mb-4">Products</h3>
            <ul className="space-y-2">
              {sections.products.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-on-dark-muted hover:text-on-dark transition-colors text-sm"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services: consulting, assessments and managed security resold from WhiteDog Cyber (#181) */}
          <div>
            <h3 className="font-semibold mb-4">Services</h3>
            <ul className="space-y-2">
              {sections.services.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-on-dark-muted hover:text-on-dark transition-colors text-sm"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="font-semibold mb-4">Contact</h3>
            <ul className="space-y-2">
              <li>
                <a
                  href="mailto:info@emruz.com"
                  className="text-on-dark-muted hover:text-on-dark transition-colors text-sm flex items-center gap-2"
                >
                  <Mail className="w-4 h-4" />
                  Email
                </a>
              </li>
              <li>
                <a
                  href="https://www.linkedin.com/company/emruz"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-on-dark-muted hover:text-on-dark transition-colors text-sm"
                >
                  LinkedIn
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="border-t border-dark-raised pt-8 flex flex-col md:flex-row justify-between items-center">
          <div className="text-on-dark-muted text-sm mb-4 md:mb-0">
            &copy; {currentYear} Emruz. All rights reserved.
          </div>

          <div className="flex flex-wrap justify-center md:justify-end gap-x-6 gap-y-2">
            {sections.legal.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-on-dark-muted hover:text-on-dark transition-colors text-sm"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
