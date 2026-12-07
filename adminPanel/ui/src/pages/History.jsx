import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useContent, useToast } from '../state.jsx';
import { Button, Confirm, PageHeader } from '../components/kit.jsx';

const LABELS = { photos: 'Before saving photos', focus: 'Before saving “Profiles in focus”', profiles: 'Before saving profiles', 'profiles-reset': 'Before switching profiles back to the code’s list', 'focus-setup': 'Before moving “Profiles in focus” to the admin panel', restore: 'Before restoring a version', reset: 'Before resetting to original photos', migration: 'Before an automatic update of the saved content', 'uploads-to-blob': 'Before moving uploaded photos to Vercel Blob' };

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
        intro="A copy is kept before every change to profiles or photos (the last 30). Restoring brings them all back as they were; the current version is kept here too, so a restore can itself be undone."
        actions={<Button tone="ghost-danger" onClick={() => setConfirm({ kind: 'reset' })}>Reset to original photos</Button>}
      />
      <p className="muted">Current version: #{version}{updatedAt ? ` · last published ${new Date(updatedAt).toLocaleString()}` : ''}</p>

      <ol className="rows">
        {items?.map((h) => (
          <li key={h._id} className="row">
            <span className="row-num">#{h.version}</span>
            <div className="row-main">
              <b>{LABELS[h.section] ?? 'Before saving'}</b>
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
          message={`Profiles (including the home page's “Profiles in focus”) and photos go back to how they were on ${confirm.when}. Your current version is saved to History first.`}
          confirmLabel="Restore"
          tone="primary"
          onCancel={() => setConfirm(null)}
          onConfirm={() => run(() => restore(confirm.id), 'Version restored and published.')}
        />
      ) : null}
      {confirm?.kind === 'reset' ? (
        <Confirm
          title="Reset all photos?"
          message="Every photo goes back to the one in the landing page code. Profiles (and their photos) are not changed. Your current photos are saved to History first, so this can be undone."
          confirmLabel="Reset"
          onCancel={() => setConfirm(null)}
          onConfirm={() => run(reset, 'Original photos restored.')}
        />
      ) : null}
    </>
  );
}
