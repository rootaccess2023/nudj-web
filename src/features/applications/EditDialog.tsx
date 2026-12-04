import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import { ApiError } from '@/api/client';
import { LoadError, Skeleton } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { focusFirstInvalid } from '@/components/forms';
import { ChevronIcon, PlusIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import type { WorkMode } from '@/types/job-application';
import { patchApplication, useArchiveActions, useRefresh } from './data';
import { fromInput, toDateInput, useDiscard, useTarget } from './dialog';
import { parseDate, WORK_MODE_LABELS, type Application } from './model';
import { showToast } from './toast';
import { AutoTextarea, ChoiceChips, DateWords } from './ui';
import styles from './applications.module.css';

const WEB_LINK = /^https?:\/\/[^\s/$.?#][^\s]*$/i;
const WORK_MODES: WorkMode[] = ['remote', 'hybrid', 'onsite'];
const FIELD_LABELS: Record<string, string> = { company_name: 'Company', job_title: 'Job title', salary: 'Salary', location: 'Location', source: 'Source', job_url: 'Job link', applied: 'Applied' };

/**
 * Edit details: the application's facts in the details page's order. Nothing
 * saves until Save; the stage and reminders change from the application
 * itself. Archived: read-only, with Restore to edit.
 */
export function EditDialog() {
  const { query, close, application } = useTarget();
  const { restore } = useArchiveActions();
  const [restoring, setRestoring] = useState(false);
  const title = application ? `Edit ${application.company_name}` : 'Edit';
  useTitle(title);

  if (application && !application.archived_at) return <EditForm key={application.slug} application={application} close={close} />;
  return (
    <Dialog title={title} onClose={close}>
      {query.isPending ? (
        <Skeleton height={240} />
      ) : query.error ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <div className="empty" style={{ padding: '16px 0' }}>
          <p style={{ margin: '0 0 4px', fontWeight: 700, color: 'var(--text)' }}>This application is archived</p>
          <p style={{ margin: '0 0 16px' }}>Archived applications are read-only, so they can’t be edited.</p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={restoring}
            onClick={async () => {
              setRestoring(true);
              await restore(application!);
              setRestoring(false);
            }}>
            {restoring ? 'Restoring…' : 'Restore to edit'}
          </button>
        </div>
      )}
    </Dialog>
  );
}

function valuesOf(a: Application) {
  return {
    company_name: a.company_name,
    job_title: a.job_title,
    salary: a.salary ?? '',
    location: a.location ?? '',
    work_mode: a.work_mode ?? null,
    job_summary: a.job_summary ?? '',
    notes: a.notes ?? '',
    applied: toDateInput(parseDate(a.applied_at)),
    source: a.source ?? '',
    job_url: a.job_url ?? '',
  };
}

function EditForm({ application, close }: { application: Application; close: () => void }) {
  const refresh = useRefresh();
  const [params] = useSearchParams();
  const [initial] = useState(() => valuesOf(application));
  const [values, setValues] = useState(initial);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  /** The fields to fix, listed at the top when there's more than one. */
  const [summary, setSummary] = useState<string[] | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const dirty = (Object.keys(initial) as (keyof typeof initial)[]).some((k) => initial[k] !== values[k]);
  const discard = useDiscard(dirty, close, 'Discard your changes?', 'They won’t be saved.');
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => {
    setValues({ ...values, [key]: e.target.value });
    setFieldErrors(({ [key]: _, ...rest }) => rest);
  };

  /** Checked on Save: the first problem gets focus, and its message replaces the field's hint. */
  function validate() {
    const errors: Record<string, string> = {};
    if (!values.company_name.trim()) errors.company_name = 'Add the company name';
    if (!values.job_title.trim()) errors.job_title = 'Add the job title';
    if (values.job_url.trim() && !WEB_LINK.test(values.job_url.trim())) errors.job_url = 'Enter a full link, starting with https://';
    return errors;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      // More than one: say so at the top, since the second may be out of view.
      setSummary(Object.keys(errors).length > 1 ? Object.keys(errors) : null);
      setFormError(null);
      focusFirstInvalid(formRef.current);
      return;
    }
    if (!dirty) return close();
    setSubmitting(true);
    setFormError(null);
    setSummary(null);
    setFieldErrors({});
    const or = (v: string) => v.trim() || null;
    try {
      await patchApplication(application.slug, {
        company_name: values.company_name.trim(),
        job_title: values.job_title.trim(),
        salary: or(values.salary),
        location: or(values.location),
        work_mode: values.work_mode,
        job_summary: or(values.job_summary),
        notes: or(values.notes),
        // Only a changed date: the date input drops the time it was saved with.
        ...(values.applied !== initial.applied && { applied_at: fromInput(values.applied)?.toISOString() ?? null }),
        source: or(values.source),
        job_url: or(values.job_url),
      });
      refresh();
      close();
      showToast({ message: `Updated ${values.company_name.trim()}` });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setFieldErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, `${FIELD_LABELS[k] ?? ''} ${v?.[0] ?? ''}`.trim()])));
        setFormError('Fix the highlighted fields');
        focusFirstInvalid(formRef.current);
      } else setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again');
      setSubmitting(false);
    }
  }

  const toFix = (summary ?? []).filter((key) => fieldErrors[key]);
  const input = (key: keyof typeof values, label: string, props: Record<string, unknown> = {}, after?: ReactNode) => {
    const error = fieldErrors[key];
    const describedBy = error ? `edit-${key}-error` : after ? `edit-${key}-after` : undefined;
    return (
      <div className="field">
        <label htmlFor={`edit-${key}`}>{label}</label>
        <input id={`edit-${key}`} className="input" value={values[key] as string} onChange={set(key)} disabled={submitting}
          aria-invalid={!!error} aria-describedby={describedBy} {...props} />
        {error ? <p className="field-error" id={`edit-${key}-error`}>{error}</p> : after}
      </div>
    );
  };
  const textarea = (key: 'job_summary' | 'notes', label: string, placeholder: string) => (
    <div className="field">
      <label htmlFor={`edit-${key}`}>{label}</label>
      <AutoTextarea id={`edit-${key}`} className={`input ${styles.autoText}`} value={values[key]} onChange={set(key)} placeholder={placeholder}
        maxLength={5000} disabled={submitting} autoFocus={key === 'notes' && params.get('focus') === 'notes'} />
    </div>
  );

  return (
    <>
      <Dialog
        title={`Edit ${application.company_name}`}
        onClose={discard.requestClose}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={discard.requestClose}>Cancel</button>
            <button type="submit" form="edit-form" className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving…' : 'Save'}</button>
          </>
        }>
        <form id="edit-form" ref={formRef} onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p className={styles.hint}>Change the stage and reminders from the application itself.</p>
          {formError && <p className="form-error" style={{ margin: 0 }}>{formError}</p>}
          {toFix.length > 1 && (
            <p className="form-error" style={{ margin: 0 }}>
              Check {toFix.length} fields:{' '}
              {toFix.map((key, i) => (
                <span key={key}>
                  {i > 0 && ', '}
                  <a href={`#edit-${key}`} onClick={(e) => { e.preventDefault(); document.getElementById(`edit-${key}`)?.focus(); }}>{FIELD_LABELS[key] ?? key}</a>
                </span>
              ))}
            </p>
          )}
          <h3 className="label">The role</h3>
          {input('company_name', 'Company', { autoComplete: 'organization' })}
          {input('job_title', 'Job title')}

          <h3 className="label">About the role</h3>
          {input('salary', 'Salary', { placeholder: 'e.g. £85–95k', maxLength: 100 })}
          {input('location', 'Location', { placeholder: 'e.g. London, Remote' })}
          <ChoiceChips label="How it’s worked" options={WORK_MODES} labels={WORK_MODE_LABELS} value={values.work_mode} onChange={(work_mode) => setValues({ ...values, work_mode })} disabled={submitting} />
          {textarea('job_summary', 'Summary', 'What the role is, from the job post')}
          {textarea('notes', 'Your notes', 'What to remember, questions to ask')}

          <h3 className="label">How you applied</h3>
          {input('applied', 'Applied', { type: 'date', lang: 'en-GB', max: toDateInput(new Date()) }, <DateWords id="edit-applied-after" value={values.applied} empty="No date" />)}
          {input('source', 'Source', { placeholder: 'e.g. LinkedIn' })}
          {input('job_url', 'Job link', { type: 'url', inputMode: 'url', placeholder: 'https://…' })}

          <h3 className="label">People</h3>
          <div className="card">
            {(application.contacts ?? []).map((person, i) => (
              <Link key={`${person.name}-${i}`} to={`/applications/${application.slug}/person?index=${i}`} className="row" style={{ minHeight: 52 }}>
                <span className="row-main">
                  <span className="row-title">{person.name}</span>
                  <span className="row-sub">{person.role?.trim() || 'Contact'}</span>
                </span>
                <ChevronIcon className="chev" />
              </Link>
            ))}
            <Link to={`/applications/${application.slug}/person`} className="row" style={{ minHeight: 52 }}>
              <PlusIcon size={18} />
              <span className="row-main">
                <span className="row-title" style={{ color: 'var(--primary-dark)' }}>Add person</span>
                <span className="row-sub">Recruiter, hiring manager…</span>
              </span>
            </Link>
          </div>
          <p className={styles.hint}>People save on their own.{dirty ? ' Save your other changes first.' : ''}</p>
        </form>
      </Dialog>
      {discard.confirm}
    </>
  );
}
