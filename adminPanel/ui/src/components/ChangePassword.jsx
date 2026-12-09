import { useState } from 'react';
import { api } from '../api.js';
import { useAuth, useToast } from '../state.jsx';
import { Button, Modal, PasswordInput } from './kit.jsx';

const MIN = 12;

/** The signed-in admin changes their own password; their current one is required. */
export default function ChangePassword({ onClose }) {
  const { user, expire } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const tooShort = next.length > 0 && next.length < MIN;
  const mismatch = repeat.length > 0 && repeat !== next;

  const submit = async (e) => {
    e.preventDefault();
    if (next.length < MIN) return setError(`The new password must be at least ${MIN} characters.`);
    if (next !== repeat) return setError('The new passwords do not match.');
    if (next === current) return setError('The new password must be different from the current one.');
    setBusy(true);
    setError('');
    try {
      await api.changePassword(current, next);
      toast('Password changed. You have been signed out on your other devices.');
      onClose();
    } catch (err) {
      if (err.status === 401) return expire();
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Change password"
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <button className="btn btn-primary" type="submit" form="change-password" disabled={busy}>
            {busy ? 'Saving…' : 'Change password'}
          </button>
        </>
      }
    >
      <form id="change-password" className="form-grid" onSubmit={submit}>
        {/* Lets password managers save the new password for this account. */}
        <input type="text" name="username" autoComplete="username" value={user ?? ''} readOnly hidden />
        <PasswordInput label="Current password" autoComplete="current-password" value={current} onChange={setCurrent} wide required autoFocus />
        <PasswordInput
          label="New password"
          autoComplete="new-password"
          value={next}
          onChange={setNext}
          wide
          required
          hint={`At least ${MIN} characters.`}
          error={tooShort ? `${next.length} of ${MIN} characters` : ''}
        />
        <PasswordInput
          label="Repeat new password"
          autoComplete="new-password"
          value={repeat}
          onChange={setRepeat}
          wide
          required
          error={mismatch ? 'Does not match the new password.' : ''}
        />
        {error ? <p className="field-error field-wide" role="alert">{error}</p> : null}
      </form>
    </Modal>
  );
}
