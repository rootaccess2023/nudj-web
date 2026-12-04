import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { ApiError } from '@/api/client';
import { LoadError, Skeleton } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { BackIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { deleteJobPost, errorMessage, fetchJobPost, saveJobPost, useJobPost, useRefresh, type JobPost } from './data';
import { useTarget } from './dialog';
import { formatShortDay, safeWebUrl, savedLine, WORK_MODE_LABELS, type Application } from './model';
import { showToast } from './toast';
import { ConfirmDialog, CopyIcon, EditIcon, ExternalIcon, Menu, MoreIcon, TrashIcon, type MenuItem } from './ui';
import styles from './applications.module.css';

/**
 * The job post kept with an application (Keep the whole job post): the
 * description as it was saved, and a menu to copy, replace, open the original
 * or remove it. Without one, ways to save it: from the job link, or pasted.
 */
export function JobPostPage() {
  const { slug, query, application } = useTarget();
  const post = useJobPost(slug, !!application?.has_job_post);
  useTitle(application ? `Job post · ${application.company_name}` : 'Job post');
  return (
    <div className={`page ${styles.narrow}`}>
      <Link to={`/applications/${slug}`} className={styles.pageBack}>
        <BackIcon size={18} /> {application?.company_name ?? 'Application'}
      </Link>
      {query.isPending || (application?.has_job_post && post.isPending) ? (
        <Skeleton height={300} />
      ) : query.error ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <JobPostView application={application!} post={application!.has_job_post ? (post.data ?? null) : null} />
      )}
    </div>
  );
}

function JobPostView({ application, post }: { application: Application; post: JobPost | null }) {
  const refresh = useRefresh();
  const [pasting, setPasting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [fetching, setFetching] = useState(false);
  const archived = !!application.archived_at;
  const original = safeWebUrl(post?.source_url ?? application.job_url);
  const jobUrl = safeWebUrl(application.job_url);

  async function readFromLink() {
    setFetching(true);
    try {
      await fetchJobPost(application.slug);
      showToast({ message: 'Job post saved', action: { label: 'Undo', onPress: () => deleteJobPost(application.slug).then(refresh, undoFailed) } });
      refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422 && jobUrl) setUnreadable(true);
      else showToast({ message: errorMessage(e), tone: 'error' });
    }
    setFetching(false);
  }

  async function remove() {
    setRemoving(false);
    const saved = post;
    try {
      await deleteJobPost(application.slug);
      showToast({
        message: 'Job post removed',
        action: saved
          ? {
              label: 'Undo',
              onPress: () =>
                saveJobPost(application.slug, saved).then(refresh, undoFailed),
            }
          : undefined,
      });
      refresh();
    } catch (e) {
      showToast({ message: errorMessage(e), tone: 'error' });
    }
  }

  const copy = () => post && navigator.clipboard?.writeText(post.description ?? '').then(() => showToast({ message: 'Job post copied' }), () => {});
  const openOriginal = () => original && window.open(original, '_blank', 'noopener');
  const menu: MenuItem[] = post
    ? [
        { label: 'Copy', icon: <CopyIcon size={18} />, onSelect: copy },
        ...(original ? [{ label: 'Open the original', icon: <ExternalIcon size={18} />, onSelect: openOriginal }] : []),
        ...(!archived
          ? [
              { label: 'Replace with a paste', icon: <EditIcon size={18} />, onSelect: () => setPasting(true) },
              { label: 'Remove', icon: <TrashIcon size={18} />, destructive: true, divider: true, onSelect: () => setRemoving(true) },
            ]
          : []),
      ]
    : [];
  const extras = post
    ? [post.salary, post.work_mode ? WORK_MODE_LABELS[post.work_mode] : null, post.employment_type, post.closes_at ? `Closes ${formatShortDay(new Date(post.closes_at))}` : null].filter(Boolean)
    : [];

  return (
    <>
      <header className="page-head" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Job post</h1>
          <p className="page-sub" style={{ margin: 0 }}>{application.company_name} · {application.job_title}</p>
        </div>
        {post && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {/* Wide screens show the everyday two as buttons too. */}
            <button type="button" className={`btn btn-secondary ${styles.wideOnly}`} onClick={copy}><CopyIcon size={18} /> Copy</button>
            {original && <button type="button" className={`btn btn-secondary ${styles.wideOnly}`} onClick={openOriginal}><ExternalIcon size={18} /> Open the original</button>}
            <Menu label="More" items={menu}><MoreIcon /></Menu>
          </div>
        )}
      </header>

      {post ? (
        <article className="card" style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="muted" style={{ fontSize: 14 }}>
            {[savedLine(post.captured_at, post.source_url), post.captured_from === 'pasted' ? 'pasted' : null].filter(Boolean).join(' · ')}
          </span>
          {extras.length > 0 && <strong>{extras.join(' · ')}</strong>}
          <PostBody text={post.description ?? ''} />
        </article>
      ) : archived ? (
        <p className="muted">No job post was saved with this application.</p>
      ) : (
        <div className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0 }}>
            Keep the job post with the application, so you can read it again before an interview, even after the company takes it down.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {jobUrl && (
              <button type="button" className="btn btn-primary" onClick={readFromLink} disabled={fetching} aria-busy={fetching}>
                {fetching && <span className={styles.spinner} aria-hidden="true" />}
                {fetching ? 'Reading the post…' : 'Save it from the link'}
              </button>
            )}
            <button type="button" className={`btn ${jobUrl ? 'btn-secondary' : 'btn-primary'}`} onClick={() => setPasting(true)} disabled={fetching}>Paste it</button>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            What’s kept: the title, salary and work mode, then each section as written (about the role, what you’ll do, who they’re looking for).
          </p>
        </div>
      )}
      {!post && !archived && <PostPreview />}

      {pasting && (
        <PasteDialog
          initial={post?.captured_from === 'pasted' ? (post.description ?? '') : ''}
          onClose={() => setPasting(false)}
          onSave={async (text) => {
            const before = post;
            await saveJobPost(application.slug, { description: text, captured_from: 'pasted', source_url: application.job_url });
            showToast({
              message: before ? 'Job post replaced' : 'Job post saved',
              action: { label: 'Undo', onPress: () => (before ? saveJobPost(application.slug, before) : deleteJobPost(application.slug)).then(refresh, undoFailed) },
            });
            refresh();
          }}
        />
      )}
      {removing && (
        <ConfirmDialog title="Remove the job post?" message="The copy saved with this application is deleted. The job link stays." confirm="Remove" onConfirm={remove} onCancel={() => setRemoving(false)} />
      )}
      {unreadable && jobUrl && (
        <Dialog
          title="Couldn’t read it from the link"
          onClose={() => setUnreadable(false)}
          footer={
            <>
              <a href={jobUrl} target="_blank" rel="noreferrer" className="btn btn-secondary" onClick={() => setUnreadable(false)}>Open the page</a>
              <button type="button" className="btn btn-primary" onClick={() => { setUnreadable(false); setPasting(true); }}>Paste it</button>
            </>
          }>
          <p style={{ margin: 0 }} className="muted">Open the job page to copy it, or paste the post yourself.</p>
        </Dialog>
      )}
    </>
  );
}

function PasteDialog({ initial, onSave, onClose }: { initial: string; onSave: (text: string) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  // Save stays on: an empty paste gets an error on the field, as every form does.
  async function save() {
    if (saving) return;
    if (!text.trim()) {
      setEmpty(true);
      field.current?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(text.trim());
      onClose();
    } catch (e) {
      setError(e instanceof ApiError && e.fieldErrors.description?.[0] ? `Job post ${e.fieldErrors.description[0]}` : errorMessage(e));
      setSaving(false);
    }
  }
  return (
    <Dialog
      title="Paste the job post"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save job post'}</button>
        </>
      }>
      <label htmlFor="paste-post" className={styles.hint}>Copy the whole post from the job page and paste it here.</label>
      <textarea ref={field} id="paste-post" className={`input ${styles.textarea}`} style={{ minHeight: 260 }} value={text} autoFocus
        aria-invalid={empty} aria-describedby={empty ? 'paste-post-error' : undefined}
        onChange={(e) => { setText(e.target.value); setEmpty(false); }}
        placeholder="Paste the full post: the title, about the role, what you’ll do, requirements…" />
      {empty && <p className="field-error" id="paste-post-error">Paste the job post first</p>}
      {error && <p className="form-error" style={{ margin: 0 }}>{error}</p>}
    </Dialog>
  );
}

const undoFailed = () => showToast({ message: 'Couldn’t undo. Please try again', tone: 'error' });

const BULLET = /^\s*[•\-*–]\s+/;

/**
 * The post as written: "• " lines become a list, and a short line with no end punctuation
 * that leads into a list or paragraph ("What you'll do") becomes a heading.
 */
function PostBody({ text }: { text: string }) {
  const lines = text.split('\n').map((l) => l.trim());
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length}>{list.map((item, i) => <li key={i}>{item}</li>)}</ul>);
    list = [];
  };
  lines.forEach((line, i) => {
    if (!line) return flush();
    if (BULLET.test(line)) return void list.push(line.replace(BULLET, ''));
    flush();
    const next = lines.slice(i + 1).find(Boolean);
    const heading = line.length <= 60 && !/[.!?,;:)]$/.test(line) && !!next;
    blocks.push(heading ? <h3 key={blocks.length}>{line}</h3> : <p key={blocks.length}>{line}</p>);
  });
  flush();
  return <div className={styles.postBody}>{blocks}</div>;
}

/** A faint outline of a saved post, so the empty page shows what it will hold. */
function PostPreview() {
  const lines = (widths: number[]) => widths.map((w, i) => <span key={i} className={styles.previewLine} style={{ width: `${w}%` }} />);
  return (
    <div className={`card ${styles.preview}`} aria-hidden="true">
      <span className={styles.previewTitle} />
      <span className={styles.previewFacts}>£ salary · work mode · closing date</span>
      {['About the role', 'What you’ll do', 'Who they’re looking for'].map((heading, i) => (
        <div key={heading} className={styles.previewSection}>
          <strong>{heading}</strong>
          {lines(i === 1 ? [92, 85, 60] : [96, 70])}
        </div>
      ))}
    </div>
  );
}
