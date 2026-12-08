import Link from 'next/link';
import Container from './Container';
import { KITS_NAME } from '@/content/kits';

type Product = 'motiv' | 'brain' | 'kits';

const products: { key: Product; name: string; href: string; text: string; soon?: boolean }[] = [
  { key: 'motiv', name: 'Motiv', href: '/motiv', text: 'Records your meetings and transcribes them on your own computer.' },
  { key: 'brain', name: 'Motiv Brain', href: '/motiv/brain', text: 'Coming soon: a private memory for your AI tools. Giving the kits your project context is planned.', soon: true },
  { key: 'kits', name: KITS_NAME, href: '/kits', text: 'Claude skills that test, secure and check your work before it ships.' },
];

/** The other Emruz products, on /kits and /motiv (#115). One Emruz account signs in to all of them. */
export default function WorksWith({ current }: { current: Exclude<Product, 'brain'> }) {
  const others = products.filter((p) => p.key !== current);
  const title = `Works with ${others.map((p) => (p.key === 'kits' ? 'the kits' : p.name)).join(' and ')}`;
  return (
    <section aria-labelledby="works-with" className="border-y border-line bg-surface py-10 md:py-12">
      <Container>
        <h2 id="works-with" className="text-2xl font-bold text-heading">{title}</h2>
        <p className="mt-2 text-body">One Emruz account signs you in to Motiv, Motiv Brain and the kits.</p>
        <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {others.map((p) => (
            <li key={p.key} className="rounded-xl border border-line bg-page p-5">
              <p className="font-semibold text-heading">
                {p.name}
                {p.soon && <span className="ml-2 rounded-full bg-surface-tint px-2 py-0.5 text-xs font-semibold text-primary">Coming soon</span>}
              </p>
              <p className="mt-1 text-sm text-body">{p.text}</p>
              <Link href={p.href} className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-hover">
                Learn about {p.key === 'kits' ? 'the kits' : p.name} →
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
