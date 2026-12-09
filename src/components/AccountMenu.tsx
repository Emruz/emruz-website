'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signInHref } from '@/lib/signin-next';
import { ChevronDown, LogIn } from 'lucide-react';
import { initials } from '@/lib/initials';

export { initials };

/**
 * Desktop dropdown panels: never taller than the window below the sticky header
 * (8rem covers the header, the gap and the "Viewing as" banner), scroll inside,
 * and don't hand the scroll on to the page behind.
 */
export const menuScroll = 'max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain';

export interface Me {
  account: { email: string; name: string | null; avatar?: string | null } | null;
  isAdmin?: boolean;
  isStaff?: boolean;
  isPartner?: boolean;
  isChatMember?: boolean;
  isClient?: boolean;
  impersonatedBy?: string | null;
}

/**
 * Signed-in user, loaded after the page so pages can stay static. Re-checked on
 * every navigation, since signing in, out or switching user can happen in-app.
 */
export function useMe(): Me | null {
  const [me, setMe] = useState<Me | null>(null);
  const pathname = usePathname();
  const [bump, setBump] = useState(0);
  useEffect(() => {
    // The profile page asks for a refresh after a change
    const onChange = () => setBump((n) => n + 1);
    window.addEventListener('emruz:me', onChange);
    return () => window.removeEventListener('emruz:me', onChange);
  }, []);
  useEffect(() => {
    let alive = true;
    fetch('/api/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: Me) => alive && setMe(d))
      .catch(() => alive && setMe({ account: null }));
    return () => {
      alive = false;
    };
  }, [pathname, bump]);
  return me;
}

export function Avatar({ me, size = 'md' }: { me: NonNullable<Me['account']>; size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  if (me.avatar) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={me.avatar} alt="" aria-hidden className={`${box} rounded-full object-cover`} />;
  }
  return (
    <span
      aria-hidden
      className={`inline-flex items-center justify-center rounded-full bg-primary text-on-primary font-semibold ${
        size === 'lg' ? 'w-10 h-10 text-sm' : 'w-8 h-8 text-xs'
      }`}
    >
      {initials(me)}
    </span>
  );
}

export function accountLinks(me: Me) {
  const links = [
    { label: 'Your profile', href: '/account' },
    { label: 'Your account', href: '/motiv/account' },
    { label: 'Subscriptions', href: '/motiv/account#subscriptions' },
    { label: 'Register a computer', href: '/activate' },
    { label: 'Sign-in methods', href: '/motiv/account#signin' },
    { label: 'Self-assessments', href: '/assessments/self/history' },
    ...(me.isClient ? [{ label: 'Client portal', href: '/portal' }] : []),
    // Assessors and leads; admins reach it from the Admin menu
    ...(me.isStaff && !me.isAdmin ? [{ label: 'My workbench', href: '/workbench' }] : []),
    ...(me.isPartner ? [{ label: 'Partner workbench', href: '/partner' }] : []),
    ...(me.isChatMember ? [{ label: 'Chat admin', href: '/chat-admin' }] : []),
  ];
  return { links };
}

export interface AdminLink {
  label: string;
  href: string;
  description: string;
  divider?: boolean;
}

/** The Admin menu, for site admins only. */
export function adminLinks(me: Me | null): AdminLink[] {
  if (!me?.account || !me.isAdmin) return [];
  return [
    { label: 'Workbench', href: '/workbench', description: 'Assessments, engagements and reports' },
    { label: 'Clients', href: '/workbench/clients', description: 'Client organizations and portal contacts' },
    { label: 'Staff', href: '/workbench/staff', description: 'Who can use the Workbench and who is an admin' },
    { label: 'Partners', href: '/workbench/partners', description: 'Partner organizations and their teams' },
    { label: 'Motiv', href: '/admin/motiv', description: 'Subscriptions, seats and computers', divider: true },
    { label: 'Emruz kits', href: '/admin/kits', description: 'Kit grants and connected apps' },
    { label: 'Launches', href: '/admin/launch', description: "Waiting lists, founder's offers, beta testers and updates" },
    { label: 'Insights', href: '/admin/insights', description: 'Write and publish articles' },
    { label: 'Messages', href: '/admin/messages', description: 'Contact form submissions' },
    { label: 'Email', href: '/admin/email', description: 'Emails sent per day by kind, and the daily budget' },
    { label: 'Knowledge base', href: '/admin/faq', description: 'What the chat and the apps answer, and what people asked' },
    { label: 'Chat leads', href: '/admin/leads', description: 'Details and call requests from the Questions chat' },
    { label: 'Chat customers', href: '/admin/chat', description: 'Organizations that run the chat, their usage, and suspend' },
    { label: 'Ask Emruz', href: '/admin/ask', description: 'Support questions sent from the apps' },
    { label: 'Privacy', href: '/admin/privacy', description: 'Data requests and deletions' },
    { label: 'Site settings', href: '/admin/settings', description: 'Sales switches, leases and email addresses' },
    { label: 'Switch user', href: '/admin/users', description: 'View the site as another user' },
  ];
}

/** Sign out, or switch back when an admin is viewing as someone else. */
export function SessionButtons({ me, className = '' }: { me: Me; className?: string }) {
  return (
    <>
      {me.impersonatedBy && (
        <form action="/auth/switch-back" method="post">
          <button className={`${className} text-warning-strong font-semibold`}>Switch back to {me.impersonatedBy}</button>
        </form>
      )}
      <form action="/auth/signout" method="post">
        <button className={`${className} text-body`}>Sign out</button>
      </form>
    </>
  );
}

/** Desktop: "Sign in" when signed out, an avatar with a menu when signed in. */
export default function AccountMenu({ me }: { me: Me | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!me) return <span className="w-8 h-8" aria-hidden />; // reserve space while loading
  if (!me.account) {
    return (
      <Link
        href={signInHref(pathname)}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-medium text-body hover:text-primary"
      >
        <LogIn className="w-4 h-4" /> Sign in
      </Link>
    );
  }

  const { links } = accountLinks(me);
  const item = 'block w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-surface';
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Account menu for ${me.account.email}`}
        className={`flex items-center gap-1 rounded-full p-0.5 ${me.impersonatedBy ? 'ring-2 ring-warning-line' : ''}`}
      >
        <Avatar me={me.account} />
        <ChevronDown className={`w-4 h-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className={`absolute right-0 top-full mt-2 w-72 bg-page rounded-xl border border-line shadow-xl p-2 z-50 ${menuScroll}`}>
          <div className="flex items-center gap-3 px-3 py-2 border-b border-line mb-1">
            <Avatar me={me.account} size="lg" />
            <div className="min-w-0">
              {me.account.name && <p className="font-semibold text-heading truncate">{me.account.name}</p>}
              <p className="text-sm text-muted truncate">{me.account.email}</p>
            </div>
          </div>
          {me.impersonatedBy && (
            <p className="mx-1 mb-1 px-2 py-1.5 rounded-full bg-warning-surface text-xs text-warning-strong">
              You are viewing as this user.
            </p>
          )}
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={`${item} text-heading`}>
              {l.label}
            </Link>
          ))}
          <div className="border-t border-line mt-1 pt-1">
            <SessionButtons me={me} className={item} />
          </div>
        </div>
      )}
    </div>
  );
}
