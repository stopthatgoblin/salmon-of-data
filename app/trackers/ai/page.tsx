import { AITracker } from '@/components/ai-tracker';
export const metadata = {
  title: 'AI Job Displacement Tracker',
  description:
    'Follow recruitment, employment and pay in the US and Canada against three illustrative scenarios.',
};
export default function AIPage() {
  return (
    <main className="wrap tracker-page">
      <div className="tracker-heading">
        <div>
          <a className="back-link" href="/#trackers">
            ← All trackers
          </a>
          <p className="eyebrow">Technology & work · Tracker 02</p>
          <h1>
            AI Displacement Tracker<span>.</span>
          </h1>
          <p>Follow recruitment, employment and pay in the US and Canada.</p>
        </div>
      </div>
      <AITracker />
    </main>
  );
}
