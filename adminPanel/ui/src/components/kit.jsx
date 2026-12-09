import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../api.js';
import { useToast } from '../state.jsx';

export function PageHeader({ title, intro, actions }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {intro ? <p>{intro}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function Field({ label, hint, error, children, wide }) {
  const id = useId();
  return (
    <div className={`field${wide ? ' field-wide' : ''}${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {typeof children === 'function' ? children(id) : children}
      {error ? <small className="field-error">{error}</small> : hint ? <small className="field-hint">{hint}</small> : null}
    </div>
  );
}

export function TextInput({ label, hint, error, value, onChange, wide, ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} wide={wide}>
      {(id) => <input id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />}
    </Field>
  );
}

const EyeIcon = ({ open }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    {open ? null : <path d="M4 4l16 16" />}
  </svg>
);

/** A password box with an eye button that shows or hides what was typed. Other props go to the <input>. */
export function PasswordBox({ value, onChange, ...rest }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="password-box">
      <input {...rest} type={shown ? 'text' : 'password'} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
      <button
        type="button"
        className="password-eye"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        aria-pressed={shown}
        title={shown ? 'Hide password' : 'Show password'}
      >
        <EyeIcon open={!shown} />
      </button>
    </div>
  );
}

export function PasswordInput({ label, hint, error, value, onChange, wide, ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} wide={wide}>
      {(id) => <PasswordBox id={id} value={value} onChange={onChange} {...rest} />}
    </Field>
  );
}

export function TextArea({ label, hint, error, value, onChange, rows = 4, wide = true, ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} wide={wide}>
      {(id) => <textarea id={id} rows={rows} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />}
    </Field>
  );
}

export function Select({ label, hint, error, value, onChange, options, wide }) {
  return (
    <Field label={label} hint={hint} error={error} wide={wide}>
      {(id) => (
        <select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden="true" />
      <span>
        <b>{label}</b>
        {hint ? <small>{hint}</small> : null}
      </span>
    </label>
  );
}

export function Button({ tone = 'default', children, ...rest }) {
  return (
    <button type="button" className={`btn btn-${tone}`} {...rest}>
      {children}
    </button>
  );
}

/** Hosting (Vercel) refuses request bodies over 4.5 MB, so bigger photos are shrunk in the browser first. */
const SEND_LIMIT = 4 * 1024 * 1024;
const MAX_EDGE = 2400; // the server's own limit (server/upload.js)

async function shrinkForUpload(file) {
  if (file.size <= SEND_LIMIT || typeof createImageBitmap !== 'function') return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  for (const quality of [0.92, 0.85, 0.75]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    if (blob && blob.size <= SEND_LIMIT) return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: blob.type });
  }
  throw new Error('This photo is too large to upload. Try a smaller one.');
}

/** Upload (click or drag & drop) or paste a URL. Shows a live preview. */
export function ImageField({ label = 'Image', hint, value, onChange, error, aspect = '4 / 5' }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [broken, setBroken] = useState(false);

  useEffect(() => setBroken(false), [value]);

  const upload = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast('That file is not an image.', 'error');
    setBusy(true);
    try {
      const r = await api.upload(await shrinkForUpload(file));
      onChange(r.url);
      toast(`Image uploaded (${r.width}×${r.height}, ${Math.round(r.bytes / 1024)} KB).`);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`field field-wide image-field${error ? ' has-error' : ''}`}>
      <span className="label">{label}</span>
      <div
        className={`image-drop${over ? ' is-over' : ''}`}
        style={{ aspectRatio: aspect }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          upload(e.dataTransfer.files?.[0]);
        }}
      >
        {value && !broken ? (
          <img src={value} alt="" onError={() => setBroken(true)} />
        ) : (
          <div className="image-empty">{broken ? 'This image could not be loaded' : 'Drop an image here'}</div>
        )}
        {busy ? <div className="image-busy">Uploading…</div> : null}
      </div>
      <div className="image-actions">
        <Button tone="primary" onClick={() => inputRef.current?.click()} disabled={busy}>
          {value ? 'Replace image' : 'Upload image'}
        </Button>
        <Button onClick={() => setShowUrl((s) => !s)}>{showUrl ? 'Hide link' : 'Use a link'}</Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          hidden
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {showUrl ? (
        <input className="image-url" placeholder="https://…" value={value ?? ''} onChange={(e) => onChange(e.target.value.trim())} />
      ) : null}
      {error ? <small className="field-error">{error}</small> : <small className="field-hint">{hint ?? 'JPG, PNG, WebP or AVIF up to 15 MB. Large photos are resized automatically.'}</small>}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, size = 'md' }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal modal-${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function Confirm({ title, message, confirmLabel = 'Delete', tone = 'danger', onConfirm, onCancel }) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      size="sm"
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button tone={tone} onClick={onConfirm} autoFocus>{confirmLabel}</Button>
        </>
      }
    >
      <p className="confirm-text">{message}</p>
    </Modal>
  );
}

export function ErrorList({ errors }) {
  if (!errors?.length) return null;
  return (
    <div className="error-list" role="alert">
      <b>Not saved — please fix:</b>
      <ul>
        {errors.map((e, i) => (
          <li key={i}>{e}</li>
        ))}
      </ul>
    </div>
  );
}

/** Sticky bar shown while a page has unsaved changes. */
export function SaveBar({ dirty, saving, onSave, onDiscard }) {
  if (!dirty && !saving) return null;
  return (
    <div className="save-bar" role="region" aria-label="Unsaved changes">
      <span>You have unsaved changes. They are not on the website yet.</span>
      <div>
        <Button onClick={onDiscard} disabled={saving}>Discard</Button>
        <Button tone="primary" onClick={onSave} disabled={saving}>{saving ? 'Publishing…' : 'Save & publish'}</Button>
      </div>
    </div>
  );
}

export function Thumb({ src, alt = '' }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  return src && !broken ? <img className="thumb" src={src} alt={alt} onError={() => setBroken(true)} loading="lazy" /> : <span className="thumb thumb-empty" />;
}

export const slugify = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

export const uniqueSlug = (base, taken) => {
  const root = base || 'item';
  let s = root;
  let n = 2;
  while (taken.has(s)) s = `${root}-${n++}`;
  return s;
};

/** Move an item inside an array (returns a new array). */
export const move = (list, from, to) => {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};
