import Link from 'next/link';
import { ASSISTANT_NAME } from '@/lib/brand';
import { chooseCookies } from '@/app/cookies/actions';
import { currentConsent } from '@/lib/server/privacy';

/** First-visit cookie choice. Hidden once a choice is stored or the browser sends GPC.
 *  Both choices share one style and size (#181): refusing is as easy and as visible as allowing. */
const CHOICE = 'min-h-11 flex-1 rounded-lg border border-input px-4 py-2 text-sm font-semibold text-heading hover:bg-surface';

export default async function CookieBanner() {
  const consent = await currentConsent();
  if (!consent.showBanner) return null;
  return (
    <div role="region" aria-label="Cookie choice" className="fixed inset-x-0 bottom-0 z-50 p-3 sm:p-4">
      <form
        action={chooseCookies}
        className="mx-auto max-w-3xl rounded-xl border border-line bg-page p-4 shadow-lg sm:flex sm:items-center sm:gap-4"
      >
        <p className="text-sm text-body sm:flex-1">
          We use necessary cookies to keep you signed in and remember this choice. With your permission we&apos;d also
          use an improvement cookie to link the questions you ask in the {ASSISTANT_NAME} chat from this browser. No third
          parties.{' '}
          <Link href="/cookies" className="font-semibold text-primary hover:underline">Cookie settings</Link>
        </p>
        <div className="mt-3 flex gap-2 sm:mt-0 sm:shrink-0">
          <button
            name="improve"
            value="0"
            className={CHOICE}
          >
            Necessary only
          </button>
          <button
            name="improve"
            value="1"
            className={CHOICE}
          >
            Allow all
          </button>
        </div>
      </form>
    </div>
  );
}
