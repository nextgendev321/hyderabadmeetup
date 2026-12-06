import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useContent, useToast } from '../state.jsx';
import { Button, Confirm, PageHeader } from '../components/kit.jsx';

const LABELS = { events: 'Events', areas: 'Locations', site: 'Site settings', home: 'Home page', pages: 'Pages', null: 'Whole site' };

export default function HistoryPage() {
  const { restore, reset, version, updatedAt } = useContent();
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const load = () => api.history().then(setItems).catch((e) => toast(e.message, 'error'));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const run = async (fn, message) => {
    setConfirm(null);
    try {
      await fn();
      toast(message);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="History"
        intro="A copy of the site is kept before every save (the last 30). Restoring brings back the whole site as it was before that save; the current version is kept here too, so a restore can itself be undone."
        actions={<Button tone="ghost-danger" onClick={() => setConfirm({ kind: 'reset' })}>Reset to original content</Button>}
      />
      <p className="muted">Current version: #{version}{updatedAt ? ` · last published ${new Date(updatedAt).toLocaleString()}` : ''}</p>

      <ol className="rows">
        {items?.map((h) => (
          <li key={h._id} className="row">
            <span className="row-num">#{h.version}</span>
            <div className="row-main">
              <b>Before saving {LABELS[h.section] ?? h.section ?? 'whole site'}</b>
              <span>{new Date(h.createdAt).toLocaleString()} · by {h.savedBy ?? 'admin'}</span>
            </div>
            <div className="row-actions">
              <Button onClick={() => setConfirm({ kind: 'restore', id: h._id, when: new Date(h.createdAt).toLocaleString() })}>Restore</Button>
            </div>
          </li>
        ))}
        {items && !items.length ? <li className="empty">No earlier versions yet. They appear here after your first save.</li> : null}
        {!items ? <li className="empty">Loading…</li> : null}
      </ol>

      {confirm?.kind === 'restore' ? (
        <Confirm
          title="Restore this version?"
          message={`The whole website goes back to how it was on ${confirm.when}. Your current version is saved to History first.`}
          confirmLabel="Restore"
          tone="primary"
          onCancel={() => setConfirm(null)}
          onConfirm={() => run(() => restore(confirm.id), 'Version restored and published.')}
        />
      ) : null}
      {confirm?.kind === 'reset' ? (
        <Confirm
          title="Reset everything?"
          message="All events, locations, images and text go back to the original content. Your current version is saved to History first, so this can be undone."
          confirmLabel="Reset"
          onCancel={() => setConfirm(null)}
          onConfirm={() => run(reset, 'Original content restored and published.')}
        />
      ) : null}
    </>
  );
}
