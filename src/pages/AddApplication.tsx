import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

import { api, ApiError } from '@/api/client';
import { useApplications, useCreateApplication } from '@/api/queries';
import { Dialog } from '@/components/Dialog';
import { showToast } from '@/components/Toast';
import { focusFirstInvalid } from '@/components/forms';
import { useTitle } from '@/components/useTitle';
import { useArchiveActions, useEntitlements } from '@/features/applications/data';
import { isClosedStage } from '@/features/applications/model';
import { DateWords } from '@/features/applications/ui';
import f from '@/features/applications/applications.module.css';
import { STAGE_LABELS } from '@/lib/format';
import type { JobApplicationStage } from '@/types/job-application';
import type { JobImport, JobImportResponse } from '@/types/job-import';

const STAGES: JobApplicationStage[] = ['applied', 'draft', 'assessment', 'interview', 'offer'];
const WEB_LINK = /^https?:\/\/[^\s/$.?#][^\s]*$/i;
const pad = (n: number) => String(n).padStart(2, '0');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
};

type Form = { link: string; company: string; title: string; location: string; stage: JobApplicationStage; applied: string };
type Field = 'link' | 'company' | 'title';
type LinkField = 'company' | 'title' | 'location';
type Reading = { state: 'idle' } | { state: 'reading' } | { state: 'filled'; host: string | null; missing: string[]; values: Partial<Record<LinkField, string>> } | { state: 'failed' };

/**
 * Add application, as a dialog over the page it was opened from. A pasted job
 * link is read by the API (POST /job-imports) to fill in the company, role and location.
 */
export function AddApplication() {
  const navigate = useNavigate();
  const location = useLocation();
  const create = useCreateApplication();
  const [params] = useSearchParams();
  // Opened from Today (Get started): saving stays on Today, with a toast to open the new one.
  const state = location.state as { returnTo?: string; background?: { pathname?: string } } | null;
  const returnTo = state?.returnTo ?? (params.get('from') === 'today' || state?.background?.pathname === '/' ? '/' : null);
  const { atLimit } = useEntitlements();
  const { archive } = useArchiveActions();
  useTitle('Add application');
  // From a search with no match ("Add “Acme” as an application"), or a link pasted into the empty list.
  const [form, setForm] = useState<Form>({
    link: params.get('link') ?? '', company: params.get('company') ?? '', title: '', location: '', stage: 'applied', applied: today(),
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [reading, setReading] = useState<Reading>({ state: 'idle' });
  // What the link filled in: replaced by a later link only while the person hasn't changed it.
  const filled = useRef<Partial<Record<'company' | 'title' | 'location', string>>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const close = () => navigate(-1);
  const set = (key: keyof Form) => (e: { target: { value: string } }) => {
    setForm((current) => ({ ...current, [key]: e.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  /** Empties what an earlier link filled in and the person hasn't changed, so a new link never leaves another job's details. */
  const withoutFilled = (current: Form, was: typeof filled.current) => {
    const next = { ...current };
    for (const key of ['company', 'title', 'location'] as const) if (was[key] !== undefined && current[key] === was[key]) next[key] = '';
    return next;
  };
  const clearFilled = () => {
    const was = filled.current;
    filled.current = {};
    setForm((current) => withoutFilled(current, was));
  };

  // Read the job post 400 ms after a full link is pasted or typed.
  useEffect(() => {
    const url = form.link.trim();
    if (!WEB_LINK.test(url)) {
      // Resets the link status as the link is cleared or edited; the effect also schedules the read.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReading({ state: 'idle' });
      if (!url) clearFilled();
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setReading({ state: 'reading' });
      api<JobImportResponse>('/api/v1/job-imports', { method: 'POST', body: { job_import: { url } } })
        .then(({ job_import: found }) => {
          if (cancelled) return;
          const values: Record<'company' | 'title' | 'location', JobImport['company']> = { company: found.company, title: found.title, location: found.location };
          const was = filled.current;
          const now: typeof filled.current = {};
          filled.current = now;
          setForm((current) => {
            const next = withoutFilled(current, was);
            for (const key of ['company', 'title', 'location'] as const) {
              const value = values[key]?.trim();
              if (value && !next[key].trim()) {
                next[key] = value;
                now[key] = value;
              }
            }
            return next;
          });
          if (found.company || found.title) setErrors((current) => ({ ...current, company: found.company ? undefined : current.company, title: found.title ? undefined : current.title }));
          // What the tags mark as from the link (the updater above may not have run yet, so not `now`).
          const shown = Object.fromEntries((['company', 'title', 'location'] as const).map((key) => [key, values[key]?.trim()]));
          const missing = [!found.company && 'company', !found.title && 'role'].filter((m): m is string => !!m);
          setReading(found.company || found.title || found.location ? { state: 'filled', host: hostOf(found.url || url), missing, values: shown } : { state: 'failed' });
        })
        .catch(() => {
          if (cancelled) return;
          clearFilled();
          setReading({ state: 'failed' });
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.link]);

  const serverErrors = create.error instanceof ApiError ? create.error.fieldErrors : {};
  const errorFor = (field: Field) => errors[field] ?? (field === 'company' ? serverErrors.company_name?.[0] && `Company ${serverErrors.company_name[0]}` : field === 'title' ? serverErrors.job_title?.[0] && `Role ${serverErrors.job_title[0]}` : serverErrors.job_url?.[0] && `Link ${serverErrors.job_url[0]}`);

  // Free plan full (or the API says so): the limit, and the ways on.
  const limitReached = atLimit || (create.error instanceof ApiError && create.error.status === 403);
  if (limitReached) return <LimitDialog onClose={close} />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const link = form.link.trim();
    const next: Partial<Record<Field, string>> = {
      link: link && !WEB_LINK.test(link) ? 'Enter a full link, starting with https://' : undefined,
      company: form.company.trim() ? undefined : 'Add the company',
      title: form.title.trim() ? undefined : 'Add the role',
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const app = await create
      .mutateAsync({
        company_name: form.company.trim(),
        job_title: form.title.trim(),
        stage: form.stage,
        job_url: link || null,
        applied_at: form.stage === 'draft' ? null : new Date(`${form.applied}T12:00:00`).toISOString(),
        location: form.location.trim() || null,
        source: null,
        next_action: null,
        next_action_at: null,
        notes: null,
      })
      .catch(() => null);
    if (!app) return focusFirstInvalid(formRef.current);
    navigate(returnTo ?? `/applications/${app.slug}`, { replace: true });
    // From Today: View opens it. Here: Undo takes it out again (to the archive, where nothing is lost).
    showToast({
      message: `Added ${app.company_name}`,
      action: returnTo ? { label: 'View', onClick: () => navigate(`/applications/${app.slug}`) } : { label: 'Undo', onClick: () => void archive(app) },
    });
  }

  /** Filled in from the link, and not changed since. */
  const fromLink = (key: LinkField) => reading.state === 'filled' && !!reading.values[key] && form[key] === reading.values[key];
  const tag = (key: 'company' | 'title' | 'location') => fromLink(key) && <span className={`${f.tag} ${f.fromLink}`}>FROM LINK</span>;
  const field = (key: Field, label: string, props: Record<string, unknown> = {}) => {
    const error = errorFor(key);
    return (
      <div className="field">
        <label htmlFor={`add-${key}`}>{label}{key !== 'link' && tag(key)}</label>
        <input id={`add-${key}`} className="input" value={form[key]} onChange={set(key)} aria-invalid={!!error}
          aria-busy={key !== 'link' && reading.state === 'reading' ? true : undefined}
          aria-describedby={error ? `add-${key}-error` : undefined} {...props} />
        {error && <p className="field-error" id={`add-${key}-error`}>{error}</p>}
      </div>
    );
  };
  const linkError = errorFor('link');

  return (
    <Dialog
      title="Add application"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={close}>Cancel</button>
          <button type="submit" form="add-form" className="btn btn-primary" disabled={create.isPending}>
            {create.isPending ? 'Adding…' : 'Add application'}
          </button>
        </>
      }>
      <form id="add-form" ref={formRef} onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {create.error && !Object.keys(serverErrors).length && <p className="form-error" style={{ margin: 0 }}>{create.error.message}</p>}
        <div className="field">
          <label htmlFor="add-link">Job post link (optional)</label>
          <input id="add-link" className="input" type="url" inputMode="url" value={form.link} onChange={set('link')} placeholder="https://…"
            aria-invalid={!!linkError} aria-describedby={linkError ? 'add-link-error' : 'add-link-status'} />
          {linkError ? (
            <p className="field-error" id="add-link-error">{linkError}</p>
          ) : (
            <p id="add-link-status" className={f.hint} aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {reading.state === 'reading' ? (
                <><span className={f.spinner} aria-hidden="true" style={{ color: 'var(--primary)' }} /> Reading the job post…</>
              ) : reading.state === 'filled' ? (
                <>
                  {reading.host ? `Filled from ${reading.host}.` : 'Filled from the job post.'}{' '}
                  {reading.missing.length ? `Add the ${reading.missing.join(' and ')} below.` : 'Check the details below.'}
                </>
              ) : reading.state === 'failed' ? (
                'We couldn’t read that page. Add the details below.'
              ) : (
                'Paste a link and Nudj fills in the rest.'
              )}
            </p>
          )}
        </div>
        {field('company', 'Company', { autoFocus: !form.link && !form.company, autoComplete: 'organization' })}
        {field('title', 'Role', { autoFocus: !!form.company && !form.link })}
        <div className="field">
          <label htmlFor="add-location">Location (optional){tag('location')}</label>
          <input id="add-location" className="input" value={form.location} onChange={set('location')} placeholder="e.g. London, Remote" />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
          <div className="field" style={{ flex: '1 1 180px' }}>
            <label htmlFor="add-stage">Stage</label>
            <select id="add-stage" className="input" value={form.stage} onChange={set('stage')}>
              {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
            </select>
          </div>
          {form.stage !== 'draft' && (
            <div className="field" style={{ flex: '1 1 180px' }}>
              <label htmlFor="add-applied">Applied on</label>
              <input id="add-applied" className="input" type="date" lang="en-GB" value={form.applied} max={today()} onChange={set('applied')} aria-describedby="add-applied-words" />
              <DateWords id="add-applied-words" value={form.applied} />
            </div>
          )}
        </div>
      </form>
    </Dialog>
  );
}

/** The free plan is full: what counts (in numbers that match the list), what Pro adds, and the two ways on. */
function LimitDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { limit, used } = useEntitlements();
  const { data } = useApplications();
  const counts = useMemo(() => {
    if (!data) return null;
    const closed = data.filter((a) => isClosedStage(a.stage)).length;
    return { active: data.length - closed, closed };
  }, [data]);
  const max = limit ?? used;
  const over = used > max;
  const toArchive = over ? used - max + 1 : 1;
  return (
    <Dialog
      title={over ? 'Your free plan is over its limit' : `You’ve used all ${max} free applications`}
      onClose={onClose}
      footer={
        <>
          {/* Buttons, so focus starts on the first one (the dialog never focuses its X). */}
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/applications/closed?for=limit', { replace: true })}>
            {toArchive === 1 ? 'Archive one' : `Archive ${toArchive}`}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/upgrade', { replace: true })}>See Nudj Pro</button>
        </>
      }>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className={f.limitMeter}>
          <div className={f.limitTrack}><div style={{ width: '100%' }} /></div>
          <p style={{ margin: 0 }}>
            <strong>{used} of {max} used</strong>
            {counts && counts.active + counts.closed === used && (
              <span className="muted"> · {counts.active} active, {counts.closed} closed</span>
            )}
          </p>
        </div>
        <p style={{ margin: 0 }} className="muted">
          {over
            ? `Closed applications count too. Archive ${toArchive} to get back under the limit and add a new one: nothing is deleted, and archived ones don’t count.`
            : 'Closed applications count too. Archive one you’re done with to free a slot: nothing is deleted, and archived ones don’t count.'}
        </p>
        <div className={f.proBox}>
          <span className={f.proBadge}>PRO</span>
          <span>
            <strong>Unlimited applications and messages.</strong>{' '}
            <span className="muted">$5.99 a month, or $14.99 for 3 months.</span>
          </span>
        </div>
      </div>
    </Dialog>
  );
}
