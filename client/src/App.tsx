import { useEffect, useState } from 'react';
import { demoFeed, demoMornings } from './demo';
import type { Handover, HandoverItem, HandoverState, Priority } from './types';

const groups: Array<{ key: Priority; label: string; description: string }> = [
  { key: 'act', label: 'Act', description: 'Needs attention first' },
  { key: 'pending', label: 'Pending', description: 'Follow up on open work' },
  { key: 'fyi', label: 'FYI', description: 'Updates and context' }
];

const stateLabels: Record<HandoverState, string> = {
  still_open: 'Still open',
  newly_resolved: 'Newly resolved',
  new_tonight: 'New tonight',
  resolved_earlier: 'Resolved earlier'
};

type LoadState =
  | { status: 'loading'; date: string }
  | { status: 'error'; date: string }
  | { status: 'ready'; date: string; handover: Handover };

function formatMorning(date: string) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(date + 'T12:00:00Z'));
}

function Evidence({ item, sources }: { item: HandoverItem; sources: Handover['sources'] }) {
  return (
    <details className="evidence">
      <summary>View evidence <span className="evidence-count">{item.refs.length}</span></summary>
      <div className="source-list">
        {item.refs.map(ref => (
          <div className="source" key={ref}>
            <span className="source-id">{ref}</span>
            <p>{sources[ref]?.text ?? 'Source unavailable.'}</p>
          </div>
        ))}
      </div>
    </details>
  );
}

function HandoverSection({ priority, label, description, handover }: {
  priority: Priority; label: string; description: string; handover: Handover;
}) {
  const items = handover.items.filter(item => item.priority === priority);
  return (
    <section className={`priority-section ${priority}`} aria-labelledby={`heading-${priority}`}>
      <div className="section-heading">
        <span className="priority-dot" aria-hidden="true" />
        <div>
          <h2 id={`heading-${priority}`}>{label} <span className="section-count">{items.length}</span></h2>
          <p>{description}</p>
        </div>
      </div>
      {items.length === 0 ? <p className="empty-group">No items in this group.</p> : (
        <div className="item-list">
          {items.map((item, index) => (
            <article className="item" key={`${item.refs.join('|')}-${index}`}>
              <span className="state-label">{stateLabels[item.state]}</span>
              <p className="item-text">{item.text}</p>
              <Evidence item={item} sources={handover.sources} />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function App() {
  const [date, setDate] = useState(demoMornings[1]);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<LoadState>({ status: 'loading', date });

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ status: 'loading', date });
    async function requestHandover() {
      try {
        const response = await fetch('/handover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...demoFeed, morningDate: date }),
          signal: controller.signal
        });
        if (!response.ok) throw new Error('Handover request failed');
        const handover = await response.json() as Handover;
        if (!controller.signal.aborted) setLoad({ status: 'ready', date, handover });
      } catch {
        if (!controller.signal.aborted) setLoad({ status: 'error', date });
      }
    }
    void requestHandover();
    return () => controller.abort();
  }, [date, attempt]);

  const current = load.date === date ? load : { status: 'loading' as const, date };
  function retry() {
    setLoad({ status: 'loading', date });
    setAttempt(value => value + 1);
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><span className="brand-mark" aria-hidden="true">V</span> Vouch</div>
          <span className="topbar-divider" aria-hidden="true" />
          <span className="topbar-context">Front desk operations</span>
        </div>
      </header>
      <main className="dashboard">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Morning briefing</p>
            <h1>Night-shift handover</h1>
            <p className="subtitle">{demoFeed.hotel.name} <span aria-hidden="true">·</span> Hotel time {demoFeed.hotel.timezone}</p>
          </div>
          <div className="date-control">
            <label htmlFor="morning">Handover morning</label>
            <select id="morning" value={date} onChange={event => setDate(event.target.value)}>
              {demoMornings.map(morning => <option key={morning} value={morning}>{formatMorning(morning)}</option>)}
            </select>
          </div>
        </div>

        {current.status === 'loading' && <div className="notice" role="status">Generating handover…</div>}
        {current.status === 'error' && (
          <div className="notice error" role="alert">
            <strong>Unable to generate the handover.</strong>
            <p>Check the connection and try again.</p>
            <button type="button" onClick={retry}>Retry</button>
          </div>
        )}
        {current.status === 'ready' && (
          <>
            <div className="summary" aria-label="Handover priority counts">
              {groups.map(group => (
                <div className={`summary-card ${group.key}`} key={group.key}>
                  <span className="summary-label"><span className="priority-dot" />{group.label}</span>
                  <strong>{current.handover.items.filter(item => item.priority === group.key).length}</strong>
                </div>
              ))}
            </div>
            <div className="content-grid">
              <div className="sections">
                {groups.map(group => <HandoverSection key={group.key} priority={group.key}
                  label={group.label} description={group.description} handover={current.handover} />)}
              </div>
              <aside className="warnings" aria-labelledby="warnings-heading">
                <h2 id="warnings-heading">Feed warnings</h2>
                {current.handover.warnings.length ? (
                  <ul>{current.handover.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
                ) : <p>No warnings reported for this handover.</p>}
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}
