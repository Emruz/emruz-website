import { KB_PUBLIC_KEYS } from '@/lib/server/kb/core';
import { kbJson, preflightKb } from '@/lib/server/kb/api';

// Public keys that sign knowledge base bundles (#98). Apps pin these in their builds; this is for checking.
export function GET() {
  return kbJson(
    { keys: Object.entries(KB_PUBLIC_KEYS).map(([kid, key]) => ({ kid, alg: 'Ed25519', public_key: key, encoding: 'base64url raw 32 bytes' })) },
    200,
    { 'cache-control': 'public, max-age=3600' },
  );
}

export const OPTIONS = preflightKb;
