'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { CONSENT_TEXT } from '@/content/self-assessment';
import { register, type RegisterState } from './actions';

const input =
  'w-full px-4 py-3 border border-input rounded-lg focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary-soft';

export default function RegisterForm({ defaultName, defaultCompany = '' }: { defaultName: string; defaultCompany?: string }) {
  const [state, action, pending] = useActionState<RegisterState, FormData>(register, {});
  return (
    <form action={action} className="space-y-4 max-w-lg">
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="full_name" className="block text-sm font-semibold text-heading mb-1">Full name</label>
          <input id="full_name" name="full_name" required defaultValue={defaultName} autoComplete="name" className={input} />
        </div>
        <div>
          <label htmlFor="company" className="block text-sm font-semibold text-heading mb-1">Company</label>
          <input id="company" name="company" required defaultValue={defaultCompany} autoComplete="organization" className={input} />
        </div>
        <div>
          <label htmlFor="job_title" className="block text-sm font-semibold text-heading mb-1">
            Job title <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="job_title" name="job_title" autoComplete="organization-title" className={input} />
        </div>
        <div>
          <label htmlFor="phone" className="block text-sm font-semibold text-heading mb-1">
            Phone <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="phone" name="phone" type="tel" autoComplete="tel" className={input} />
        </div>
      </div>

      <label className="flex gap-3 items-start rounded-lg border border-line bg-surface p-4 text-sm text-heading">
        <input type="checkbox" name="consent" value="yes" required className="mt-1 w-4 h-4 accent-primary" />
        <span>
          {CONSENT_TEXT} See our <Link href="/privacy" className="text-primary underline">privacy policy</Link>.
        </span>
      </label>

      {state.error && <p role="alert" className="text-danger-strong font-semibold">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="bg-primary text-on-primary px-6 py-3 rounded-lg font-semibold hover:bg-primary-hover disabled:opacity-50"
      >
        {pending ? 'Registering…' : 'Register and start'}
      </button>
    </form>
  );
}
