import { licensingRoute } from '@/lib/server/api';
import { rateLimit } from '@/lib/server/db';
import { normalizeLicenceKey } from '@/lib/server/launch/core';
import { checkIn, licenceFail } from '@/lib/server/launch/licences';

/**
 * Motiv Brain licence check-in (#114): { key, device_id, device_name?, platform? } returns a
 * signed BRAIN1 lease. The command-line beta calls it daily; a beta lease lasts 14 days and
 * never past the end of the beta.
 */
export const POST = licensingRoute('brain-checkin', async (b) => {
  const key = normalizeLicenceKey('motiv-brain', b.key);
  if (!key) return licenceFail('not_found');
  if (!(await rateLimit(`brain-checkin:${key}`, 60, 3600))) return { status: 429, body: { error: 'rate_limited', message: 'Too many requests. Try again shortly.' } };
  return checkIn('motiv-brain', key, b.device_id, { name: b.device_name, platform: b.platform });
});
