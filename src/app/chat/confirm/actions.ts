'use server';

import { redirect } from 'next/navigation';
import { confirmChatLeadToken } from '@/modules/chat';

export async function confirmChatLead(form: FormData) {
  const done = await confirmChatLeadToken(String(form.get('token') || ''));
  redirect(done ? `/chat/confirm?done=${done.kind}` : '/chat/confirm?error=1');
}
