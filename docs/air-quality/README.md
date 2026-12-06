# Air Quality operations

The dashboard is `/dashboards/air-quality/`. It uses official NI Air and EPA/EEA
observations for seven NI and thirteen ROI stations, with history from 2013 where
measurements exist. The reviewed map, coordinates, source links and station IDs
are retained in `public/data/air-quality/baseline.json`.

## Collection and publication

`air_quality.collect` fetches the NI Air station graph feeds and the EEA's current
Irish hourly Parquet files. DuckDB processing runs in GitHub Actions. The existing
Cloudflare timer dispatches `air-quality.yml` on its :02 tick once per UTC hour;
no extra cron trigger or credential is introduced. This runs with the Mac off.

The workflow uses the existing electricity account/namespace variables and
`CLOUDFLARE_API_TOKEN`. Air quality keys have an exclusive `air-quality/` prefix
in the same storage namespace. Preview uses the existing isolated preview
namespace. Publication never touches electricity or gas keys.

A complete snapshot is written first, then a small current pointer commits it.
There are at most two writes per scheduled hour (48 per UTC day); unchanged
observations require only the pointer check. Three published versions are
retained. Old-version deletion has its own free allowance. All station updates
are batched together, never one write per station. The 20 MiB per-value ceiling
is conservative against Cloudflare's 25 MiB limit. The static baseline also
provides a fallback if the live API cannot be reached.

The last successful complete snapshot supplies prior history. The hourly feed
refreshes recent dates, recalculates qualifying daily means, retains older daily
records and keeps 36 days of hourly observations for replay and four-week
comparisons. Missing readings remain missing. A failed source leaves its accepted
observations intact; a complete failure cannot replace the accepted version.
Failed hourly attempts are guarded until the next hour, avoiding retry storms.

NI graph times are hour-ending Unix milliseconds. EEA reporting time is fixed
UTC+01, converted to UTC and displayed in Europe/Dublin. Daily means require 75%
of the actual local day's hours, including clock-change days. Partial current
periods and coverage rules are described in About the Data. WHO short-term
references are 15/45/25 µg/m³ for 24-hour PM2.5/PM10/NO2. Ozone uses the highest
8-hour mean in the rolling 24 hours against its 100 µg/m³ guideline.

Manual verification:

```sh
pip install -r air_quality/requirements.txt
python -m unittest discover -s air_quality -p 'test_*.py'
python -m air_quality.collect --local-dir outputs/air-quality-local
```

Manual hosted collection: dispatch **Air quality data** in GitHub Actions, choose
preview or production, and leave the hourly guard on for normal operation. Only
`main` can publish production. The existing private timer credential is reused.

The public API only exposes `/api/air-quality/manifest.json` and versioned
`/api/air-quality/snapshot.json?v=...`. Responses use edge caching and stream the
stored snapshot, so the Worker does not parse several megabytes per visit.
The page checks for a new version every five minutes without resetting filters.

## Account capacity

Read-only Cloudflare metrics checked on 6 December 2026 showed 420–526 KV writes
per recent complete UTC day, approximately 127 MiB stored and fewer than 2,000
Worker requests so far that day. These are observations, not a guaranteed future
usage level. Workers Free allows 1,000 KV writes and 100,000 reads per day, 1 GB
KV storage, 100,000 Worker requests daily and five cron triggers per account.

A conservative scheduled write budget retains 15-minute NI/ROI collection:

- NI and ROI overviews: 576 writes/day.
- Successful daily NI/ROI history: 6 writes/day.
- History failed-attempt catch-ups: allow 12 writes/day.
- Replay archive: at most 24 writes across all automatic daily runs, including
  reservations before staging. Further changed editions defer to the next day.
- Gas: at most 16 timer runs, each up to nine changed days, one dispatch status,
  one start marker when needed, and two final status/manifest writes: 208/day.
- Air quality: at most 48/day, including its daily-history updates.

This conservative normal-schedule budget is 874 writes, leaving 126 for other
work or manual checks. It is not a global quota lock; forced/manual jobs and
seeding use the same account allowance. Electricity now deduplicates failed
attempts within a quarter-hour as well as successes. Gas reuses a recent dispatch
attempt for the same gas day instead of writing it again when the job starts.
Routine code pushes no longer trigger a large replay seed; initial backfills
require the explicit `seed_replay` workflow option. No paid service or plan upgrade is required by this launch. Check account usage
before large backfills, forced retries or expanding the station network.

## Site theme and navigation

One shared control in `app/layout.tsx` applies the existing energy palette across
the website. `salmon-site-theme` is persistent; the former electricity/air-quality
preferences migrate automatically. Light remains the default without a saved
preference. Initialization runs before rendering; route navigation does not reset
the theme. Maps, native inputs, plots, tracker cards and tooltips are covered.
All four environment/energy dashboards link to each of the other three.

Sources:
- https://developers.cloudflare.com/kv/platform/limits/
- https://developers.cloudflare.com/workers/platform/limits/
- https://www.who.int/publications/i/item/9789240034228
