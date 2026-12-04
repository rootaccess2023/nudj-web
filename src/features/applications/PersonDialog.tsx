import { useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';

import { ApiError } from '@/api/client';
import { Dialog } from '@/components/Dialog';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import type { ApplicationContact } from '@/types/job-application';
import { getApplication, patchApplication, useRefresh } from './data';
import { TargetState, useDiscard, useTarget } from './dialog';
import type { Application } from './model';
import { showToast } from './toast';
import { SheetContext } from './ui';
import styles from './applications.module.css';

const clean = (p: ApplicationContact): ApplicationContact => ({
  name: p.name.trim(),
  role: p.role?.trim() || null,
  email: p.email?.trim() || null,
  linkedin_url: p.linkedin_url?.trim() || null,
});
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINK = /^https?:\/\/\S+\.\S+$/i;
const same = (a: ApplicationContact, b: ApplicationContact) =>
  a.name === b.name && a.role === b.role && a.email === b.email && a.linkedin_url === b.linkedin_url;
/** Where `person` is in `list` now: at `index` if still there, else the same person elsewhere. */
function findPerson(list: ApplicationContact[], person: ApplicationContact, index: number) {
  const target = clean(person);
  if (list[index] && same(clean(list[index]), target)) return index;
  return list.findIndex((p) => same(clean(p), target));
}

/** Add or edit a person on an application: name, role, email and LinkedIn. `?index=` edits that one, with Remove. */
export function PersonDialog() {
  const { query, close } = useTarget();
  const [params] = useSearchParams();
  const index = params.get('index') === null ? null : Number(params.get('index'));
  const editing = index !== null ? query.data?.job_application.contacts?.[index] : undefined;
  const [dirty, setDirty] = useState(false);
  const discard = useDiscard(dirty, close, 'Discard your changes?', 'They won’t be saved.');
  const title = editing ? `Edit ${editing.name}` : 'Add person';
  useTitle(title);
  return (
    <>
      <Dialog title={title} onClose={discard.requestClose}>
        <TargetState query={query} archivedMessage="Archived applications are read-only.">
          {(application) => <PersonForm application={application} index={editing ? index : null} onDirty={setDirty} close={close} onCancel={discard.requestClose} />}
        </TargetState>
      </Dialog>
      {discard.confirm}
    </>
  );
}

function PersonForm({ application, index, onDirty, close, onCancel }: {
  application: Application;
  index: number | null;
  onDirty: (dirty: boolean) => void;
  close: () => void;
  onCancel: () => void;
}) {
  const refresh = useRefresh();
  const editing = index !== null ? (application.contacts ?? [])[index] : null;
  const [initial] = useState<ApplicationContact>(() => editing ?? { name: '', role: '', email: '', linkedin_url: '' });
  const [person, setPerson] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof ApplicationContact, string>>>({});
  const cleaned = clean(person);
  const dirty = !same(cleaned, clean(initial));
  const set = (key: keyof ApplicationContact) => (e: { target: { value: string } }) => {
    const next = { ...person, [key]: e.target.value };
    setPerson(next);
    setErrors((current) => ({ ...current, [key]: undefined }));
    onDirty(!same(clean(next), clean(initial)));
  };

  /** Applies `change` to the latest list from the server, so a person added elsewhere meanwhile isn't lost. */
  async function save(change: (latest: ApplicationContact[]) => ApplicationContact[] | null, message: string, undo?: () => Promise<unknown>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFormError(null);
    try {
      const next = change((await getApplication(application.slug)).contacts ?? []);
      if (!next) {
        setFormError(`${editing?.name ?? 'This person'} was changed somewhere else. Close this and open them again`);
      } else {
        await patchApplication(application.slug, { contacts: next });
        refresh();
        close();
        showToast({
          message,
          action: undo && { label: 'Undo', onPress: () => undo().then(refresh, () => showToast({ message: 'Couldn’t undo. Please try again', tone: 'error' })) },
        });
        return;
      }
    } catch (e) {
      setFormError(e instanceof ApiError ? (e.fieldErrors.base?.[0] ?? e.message) : 'Something went wrong. Please try again');
    }
    inFlight.current = false;
    setSaving(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = {
      name: cleaned.name ? undefined : 'Add their name',
      email: !cleaned.email || EMAIL.test(cleaned.email) ? undefined : 'Enter an email address, like name@company.com',
      linkedin_url: !cleaned.linkedin_url || LINK.test(cleaned.linkedin_url) ? undefined : 'Enter a full link, starting with https://',
    };
    setErrors(next);
    if (next.name || next.email || next.linkedin_url) return focusFirstInvalid(formRef.current);
    if (!dirty) return close();
    if (!editing || index === null) return save((latest) => [...latest, cleaned], `Added ${cleaned.name}`);
    save((latest) => {
      const at = findPerson(latest, editing, index);
      return at < 0 ? null : latest.map((c, i) => (i === at ? cleaned : c));
    }, `Updated ${cleaned.name}`);
  }

  /** One tap, like Archive: the toast has Undo. */
  function remove() {
    if (!editing || index === null) return;
    let removedAt = index;
    save(
      (latest) => {
        const at = findPerson(latest, editing, index);
        removedAt = at;
        return at < 0 ? null : latest.filter((_, i) => i !== at);
      },
      `Removed ${editing.name}`,
      () =>
        getApplication(application.slug).then((a) => {
          const list = a.contacts ?? [];
          return patchApplication(application.slug, { contacts: [...list.slice(0, removedAt), editing, ...list.slice(removedAt)] });
        }),
    );
  }

  const field = (key: keyof ApplicationContact, label: string, props: Record<string, unknown> = {}) => (
    <div className="field">
      <label htmlFor={`person-${key}`}>{label}</label>
      <input id={`person-${key}`} className="input" value={person[key] ?? ''} onChange={set(key)} disabled={saving} maxLength={key === 'name' || key === 'role' ? 100 : undefined}
        aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `person-${key}-error` : undefined} {...props} />
      {errors[key] && <p className="field-error" id={`person-${key}-error`}>{errors[key]}</p>}
    </div>
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <SheetContext application={application} />
      {formError && <p className="form-error" style={{ margin: 0 }}>{formError}</p>}
      {field('name', 'Name', { placeholder: 'e.g. Priya Shah', autoComplete: 'off', autoFocus: true })}
      {field('role', 'Role', { placeholder: 'e.g. Recruiter' })}
      <h3 className="label" style={{ marginTop: 4 }}>Get in touch</h3>
      {field('email', 'Email', { placeholder: 'Add email', type: 'email' })}
      {field('linkedin_url', 'LinkedIn', { placeholder: 'Add profile link', type: 'url' })}
      <p className={styles.hint}>Used to email them or open their profile from the application.</p>
      {/* The same footer as the other forms: Remove on the left, Cancel and Save on the right. */}
      <div className={styles.formFoot}>
        {editing && index !== null && (
          <button type="button" className={`btn-link ${styles.danger}`} style={{ marginRight: 'auto', minHeight: 44 }} onClick={remove} disabled={saving}>
            Remove
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}
