// Product launches (#114): values shared by the waiting-list form (client) and the server.
// No server or Node imports here.

export const AI_TOOLS = { coding: 'AI coding tools', chat: 'AI chat assistants', both: 'Both' } as const;
export type AiTools = keyof typeof AI_TOOLS;
export const isAiTools = (v: unknown): v is AiTools => typeof v === 'string' && Object.hasOwn(AI_TOOLS, v);

/** What the person agrees to when joining a waiting list; stored with the sign-up. */
export const consentText = (name: string) =>
  `Email me launch news and occasional updates about ${name}. I can leave the list at any time with one click.`;
