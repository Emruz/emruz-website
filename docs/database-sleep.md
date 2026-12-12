# Letting Netlify Database sleep (#179)

Netlify Database suspends after a few idle minutes and bills compute while awake. Two things kept it awake: the launch job every 15 minutes and database reads on every public page view. Both now avoid the database when nothing has changed.

## Launch job

See `docs/launches.md` (Launch job): it reads an active launches flag in Netlify Blobs (store `launch`, key `active`) and queries Postgres only when a launch's charge time has come, plus once a day after midnight UTC.

## Public pages

What signed-out page views read comes from snapshots in Netlify Blobs (store `snapshots`), not Postgres (`src/lib/server/snapshot.ts`, `src/lib/server/public-data.ts`):

| Snapshot | Holds | Pages | Dropped by |
|---|---|---|---|
| `site-settings` | stored site settings | every page | a save on `/admin/settings` (and kits release date on `/admin/kits`) |
| `sales` | Motiv Pro and kits founder lifetimes sold | `/motiv`, `/kits` | every Stripe webhook, `/admin/motiv` and `/admin/kits` actions |
| `offers` | founder offers, product names, places taken | `/motiv/brain`, `/suite` | every Stripe webhook, `/admin/launch` actions, a founder cancelling, a launch job run that charged or released |
| `updates` | public product updates | `/motiv/brain` | `/admin/launch` actions |
| `insights` | published insights | `/insights`, `/insights/[slug]` | `/admin/insights` actions |

- Each server instance keeps a snapshot in memory for 1 minute, so a change shows on every instance within a minute (at once on the instance that made it).
- A missing, dropped or 6-hour-old snapshot is read from Postgres once and saved again. The save is conditional on the blob being unchanged since it was read, so a read that started before a change can't save its old answer over it.
- If Blobs can't be read, the page reads Postgres as before.
- Checkout, the Stripe webhook, reservations and admin pages read Postgres directly, so a place count shown up to a minute old never lets a sale past the places.
- Locally (no Netlify) snapshots are kept in memory only.
- A new public page that reads the database should read through a snapshot, and every code path that changes what it reads should drop it (`dropPublic` in `src/lib/server/public-names.ts`). `tests/public-data.test.mts` checks the pages and writers above.

## Netlify settings

Database autoscale maximum: 4 compute units (owner, in the Netlify dashboard). Check database compute in Netlify usage for 5 days after release: the target is under 14 unit-hours a day.
