'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Desktop dropdown panels: never taller than the window below the sticky header
 * (8rem covers the header, the gap and the "Viewing as" banner), scroll inside,
 * and don't hand the scroll on to the page behind.
 */
export const menuScroll = 'max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain';

/**
 * A dropdown panel that scrolls inside when it is taller than the window. While
 * items are hidden below, a "More below" bar sits on its bottom edge; clicking
 * it scrolls down. Keyboard users reach every item with Tab, so the bar is
 * mouse-only.
 */
export default function MenuPanel({ className = '', children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener('scroll', check, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', check);
    };
  }, []);

  const scrollMore = () => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ top: el.clientHeight * 0.8, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <div ref={ref} className={`${className} ${menuScroll}`}>
      {children}
      <div className="sticky -bottom-2 h-0 -mx-2" aria-hidden>
        {more && (
          <button
            type="button"
            tabIndex={-1}
            onClick={scrollMore}
            className="absolute bottom-0 inset-x-0 flex items-center justify-center gap-1 py-1.5 rounded-b-xl border-t border-line bg-page text-xs font-medium text-muted hover:text-primary"
          >
            More below <ChevronDown className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
