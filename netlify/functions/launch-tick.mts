/**
 * Every 15 minutes (#114): ask the site to run due launch work (charge founder's reservations
 * on release day, release unpaid places after their hold, beta testers' launch offer and
 * reminder). The work lives in the site (src/lib/server/launch/offer.ts); this only calls it.
 * With no launch due the site answers from a flag in Netlify Blobs without querying the database,
 * so the database can sleep (#179).
 * Standalone (no Next.js imports) because Netlify bundles functions separately.
 */
const launchTick = async () => {
  const secret = process.env.LAUNCH_TICK_SECRET;
  const site = process.env.URL;
  if (!secret || !site) return new Response('LAUNCH_TICK_SECRET or URL not set', { status: 500 });
  const res = await fetch(`${site}/api/launch/tick`, { method: 'POST', headers: { authorization: `Bearer ${secret}` } });
  const text = await res.text();
  console.log(`launch-tick: ${res.status} ${text.slice(0, 300)}`);
  return new Response(text, { status: res.status });
};

export default launchTick;

export const config = { schedule: '*/15 * * * *' };
