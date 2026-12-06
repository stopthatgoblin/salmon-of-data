import { Tracker } from '@/components/tracker';
import snapshot from '@/data/dashboard.json';
export const metadata = {
  title: 'El Niño Impact Tracker',
  description:
    'Follow Pacific temperatures and food prices against three illustrative scenarios.',
};
export default function ElNino() {
  return (
    <main className="wrap tracker-page">
      <div className="tracker-heading">
        <div>
          <a className="back-link" href="/#trackers">
            ← All trackers
          </a>
          <p className="eyebrow">Climate & the economy. Tracker 01</p>
          <h1>
            El Niño Impact Tracker<span>.</span>
          </h1>
          <p>
            Follow Pacific temperatures, international food prices and UK
            grocery prices.
          </p>
        </div>
      </div>
      <Tracker />
      <details id="methodology" className="data-details tracker-methodology">
        <summary>
          Sources and methodology <span>+</span>
        </summary>
        <div className="details-body">
          <p>
            Data updated{' '}
            {new Date(snapshot.asOf + 'T00:00:00Z').toLocaleDateString(
              'en-GB',
              {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                timeZone: 'UTC',
              },
            )}
            . Each chart shows the period of its latest observation.{' '}
            <a href={`/data/refresh-${snapshot.asOf}.json`} download>
              Update details ↓
            </a>
          </p>
          <p>
            The scenarios use starting values and assumptions recorded on 7
            September 2026. They illustrate different degrees of warming and
            price pressure. The temperature scenarios cover the period to
            mid-2027; the price scenarios run to August 2029.
          </p>
          <div className="method-links">
            <a href="/data/sources.json" download>
              Source files ↓
            </a>
            <a href="/data/scenarios-v1.json" download>
              Original assumptions and scenarios ↓
            </a>
            <a href="/data/dashboard.json" download>
              Full dashboard data ↓
            </a>
            <a
              href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/outlook/"
              target="_blank"
              rel="noreferrer"
            >
              Official NOAA outlook ↗
            </a>
          </div>
        </div>
      </details>
    </main>
  );
}
