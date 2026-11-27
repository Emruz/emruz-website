'use server';

import { redirect } from 'next/navigation';
import { confirmLead } from '@/lib/server/chat/leads';

export async function confirmChatLead(form: FormData) {
  let done: { kind: 'lead' | 'call' } | null = null;
  try {
    done = await confirmLead(String(form.get('token') || ''));
  } catch (e) {
    console.error('chat lead confirm failed', e);
  }
  redirect(done ? `/chat/confirm?done=${done.kind}` : '/chat/confirm?error=1');
}
