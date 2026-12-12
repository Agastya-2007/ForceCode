import { useState } from 'react';
import { Database, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from './ui/Button';

export function LocalDataMigrationModal() {
  const {
    authenticated,
    session,
    migrationModalOpen,
    localDraftsCount,
    confirmMigration,
    dismissMigrationPrompt,
    closeMigrationModal,
  } = useAuth();
  const [migrating, setMigrating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!migrationModalOpen || !authenticated || !session?.account) {
    return null;
  }

  const summary = session.local_migration_summary;
  const totalItems = (summary?.total_items ?? 0) + localDraftsCount;
  if (totalItems === 0) {
    return null;
  }

  const handleMigrate = async () => {
    setMigrating(true);
    setError(null);
    try {
      await confirmMigration();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to migrate local workspace data.');
    } finally {
      setMigrating(false);
    }
  };

  const handleDismiss = async () => {
    setMigrating(true);
    setError(null);
    try {
      await dismissMigrationPrompt();
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="migration-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-[18px] border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--fc-bg-panel)',
          borderColor: 'var(--fc-border-strong)',
          boxShadow: '0 24px 70px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border"
              style={{
                backgroundColor: 'var(--fc-accent-soft)',
                borderColor: 'var(--fc-border-accent)',
                color: 'var(--fc-accent)',
              }}
            >
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="migration-modal-title"
                className="font-heading text-[16px] font-semibold"
                style={{ color: 'var(--fc-text-primary)' }}
              >
                Migrate Local Workspace Data?
              </h2>
              <p className="text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                Verified account{' '}
                <span className="font-mono font-medium" style={{ color: 'var(--fc-accent-light)' }}>
                  @{session.account.handle}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeMigrationModal}
            aria-label="Close migration dialog"
            className="rounded-lg p-1.5 transition hover:bg-white/5"
            style={{ color: 'var(--fc-text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-[13px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
          ForceCode found existing anonymous local practice data created before you signed in.
          Confirm below to transfer it under your verified Codeforces identity.
        </p>

        <div
          className="mt-3.5 grid grid-cols-2 gap-2 rounded-[12px] border p-3 text-[12px] sm:grid-cols-3"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div>
            <span style={{ color: 'var(--fc-text-muted)' }}>Code Drafts:</span>{' '}
            <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
              {localDraftsCount}
            </span>
          </div>
          <div>
            <span style={{ color: 'var(--fc-text-muted)' }}>Notes:</span>{' '}
            <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
              {summary?.notes_count ?? 0}
            </span>
          </div>
          <div>
            <span style={{ color: 'var(--fc-text-muted)' }}>Bookmarks:</span>{' '}
            <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
              {summary?.bookmarks_count ?? 0}
            </span>
          </div>
          <div>
            <span style={{ color: 'var(--fc-text-muted)' }}>Custom Lists:</span>{' '}
            <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
              {summary?.lists_count ?? 0}
            </span>
          </div>
          <div>
            <span style={{ color: 'var(--fc-text-muted)' }}>Revisions:</span>{' '}
            <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
              {summary?.revisions_count ?? 0}
            </span>
          </div>
          <div>
            <span style={{ color: 'var(--fc-text-muted)' }}>Run History:</span>{' '}
            <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
              {summary?.run_history_count ?? 0}
            </span>
          </div>
        </div>

        <div
          className="mt-3 flex items-start gap-2 rounded-[10px] border px-3 py-2 text-[11.5px]"
          style={{
            backgroundColor: 'rgba(62, 207, 142, 0.06)',
            borderColor: 'rgba(62, 207, 142, 0.22)',
            color: 'var(--fc-text-secondary)',
          }}
        >
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3ecf8e]" />
          <span>
            Conflict-safe migration: any notes, bookmarks, revisions, or code drafts already saved
            in <strong style={{ color: 'var(--fc-text-primary)' }}>@{session.account.handle}</strong>{' '}
            will never be overwritten or deleted.
          </span>
        </div>

        {error && (
          <div
            className="mt-3 rounded-[10px] border px-3 py-2 text-[12px]"
            style={{
              backgroundColor: 'rgba(255, 107, 107, 0.08)',
              borderColor: 'rgba(255, 107, 107, 0.25)',
              color: '#ff9696',
            }}
          >
            {error}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={handleDismiss} disabled={migrating}>
            Keep Separate
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleMigrate}
            disabled={migrating}
          >
            {migrating ? 'Migrating…' : `Migrate to @${session.account.handle}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
