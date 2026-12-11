import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Container, DetailHeader } from '@/components';
import { ipFromHeaders } from '@/lib/server/api';
import { rules } from '@/lib/server/kits/limits';
import { appLimitReached, checkAuthorize } from '@/lib/server/kits/oauth-core';
import { limited, serverConfig } from '@/lib/server/kits/server';
import { hostOf, oauthStore } from '@/lib/server/kits/store';
import { currentAccount } from '@/lib/server/session';
import Consent from './Consent';

export const metadata = { title: 'Connect an app', robots: { index: false } };

const PARAMS = ['client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state', 'scope', 'resource'] as const;

function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="max-w-xl p-4 rounded-lg border border-danger-line bg-danger-surface text-sm text-danger-strong">
      {text}
    </p>
  );
}

/** OAuth authorization endpoint (#67): sign in, then approve or deny an MCP client. */
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params: Record<string, string | undefined> = {};
  for (const k of PARAMS) if (typeof sp[k] === 'string') params[k] = sp[k] as string;

  const shell = (body: React.ReactNode) => (
    <>
      <DetailHeader breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Connect an app' }]} title="Connect an app" summary="Let an AI app read your Emruz kits." />
      <section className="py-10 bg-surface min-h-[50vh]">
        <Container>{body}</Container>
      </section>
    </>
  );

  if (await limited(rules.authorize(ipFromHeaders(await headers())))) return shell(<Problem text="Too many requests. Wait a few minutes and try again." />);

  const account = await currentAccount();
  if (!account) {
    const q = new URLSearchParams(params as Record<string, string>).toString();
    redirect(`/signin?next=${encodeURIComponent(`/oauth/authorize?${q}`)}`);
  }

  const check = await checkAuthorize(oauthStore, serverConfig, params);
  // Errors go back to the app only when the person clicks, so this page is never an open redirect
  if (check.kind === 'redirect') {
    return shell(
      <div className="max-w-xl space-y-4">
        <Problem text={new URL(check.url).searchParams.get('error_description') || 'The app sent a request Emruz cannot accept.'} />
        <a href={check.url} className="inline-block text-sm font-semibold text-primary hover:underline">Return to {hostOf(check.url)}</a>
      </div>,
    );
  }
  if (check.kind === 'fatal') return shell(<Problem text={check.message} />);
  if (account.impersonatedBy) return shell(<Problem text="You are viewing as another user. Switch back to your own account to connect an app." />);

  // One person per kits lifetime (#164): no new app past the cap until one is disconnected
  const limit = await oauthStore.appLimit?.(account.id);
  if (appLimitReached(limit)) {
    return shell(
      <div className="max-w-xl space-y-4">
        <Problem text={`Your kits lifetime is for one person, with up to ${limit.cap} connected ${limit.cap === 1 ? 'app' : 'apps'} at a time, and ${limit.active} ${limit.active === 1 ? 'is' : 'are'} connected. Disconnect one you no longer use, then connect again from your app.`} />
        <Link href="/motiv/account#kits" className="inline-block text-sm font-semibold text-primary hover:underline">See your connected apps</Link>
      </div>,
    );
  }

  const { client, redirectUri } = check.req;
  return shell(
    <Consent
      params={params}
      appName={client.clientName || 'An unnamed app'}
      scopes={check.req.scope.split(' ')}
      returnHost={hostOf(redirectUri)}
      email={account.email}
    />,
  );
}
