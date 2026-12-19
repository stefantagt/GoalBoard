import { CalendarDays, Flag, FolderKanban, LayoutDashboard, LogOut } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useBoard } from '../data/BoardProvider'
import { deniedAccessCopy, unauthenticatedAccessCopy } from '../lib/accessMessages'
import { Button, FullScreenMessage } from './ui'

const links = [
  { to: '/', label: 'Översikt', icon: LayoutDashboard, end: true },
  { to: '/mal', label: 'Mål', icon: Flag, end: false },
  { to: '/projekt', label: 'Projekt', icon: FolderKanban, end: false },
  { to: '/vecka', label: 'Vecka', icon: CalendarDays, end: false },
]

export function AppShell() {
  const auth = useAuth()
  const board = useBoard()
  const access = board.snapshot?.access
  const sessionActions = useSessionActions()

  if (board.loading && !board.snapshot) {
    return <FullScreenMessage title="Hämtar din tavla" body="Ett ögonblick medan målen laddas." />
  }

  if (!board.snapshot && board.error) {
    return (
      <FullScreenMessage
        title="Kunde inte läsa data"
        body={board.error}
        action={
          <SessionActionButtons
            busy={sessionActions.busy}
            actionError={sessionActions.actionError}
            onRetry={() => void sessionActions.retry()}
            onSignInAgain={() => void sessionActions.signInAgain()}
            retryLabel="Försök igen"
          />
        }
      />
    )
  }

  if (access?.kind === 'unmigrated') {
    return (
      <FullScreenMessage
        title="Databasen är inte klar"
        body={access.message}
        action={
          <Button
            variant="secondary"
            disabled={sessionActions.busy !== null}
            onClick={() => void sessionActions.signInAgain()}
          >
            {sessionActions.busy === 'signOut' ? 'Loggar ut…' : 'Logga ut'}
          </Button>
        }
      />
    )
  }

  if (access?.kind === 'unauthenticated') {
    const copy = unauthenticatedAccessCopy()
    return (
      <FullScreenMessage
        title={copy.title}
        body={copy.body}
        action={
          <SessionActionButtons
            busy={sessionActions.busy}
            actionError={sessionActions.actionError}
            onRetry={() => void sessionActions.retry()}
            onSignInAgain={() => void sessionActions.signInAgain()}
          />
        }
      />
    )
  }

  if (access?.kind === 'denied') {
    const copy = deniedAccessCopy(access.userId)
    return (
      <FullScreenMessage
        title={copy.title}
        body={copy.body}
        action={
          <div className="space-y-4">
            {copy.sql ? (
              <code className="block overflow-x-auto rounded-2xl bg-card px-4 py-3 text-left text-xs leading-5 text-ink">{copy.sql}</code>
            ) : null}
            <Button
              variant="secondary"
              disabled={sessionActions.busy !== null}
              onClick={() => void sessionActions.signInAgain()}
            >
              {sessionActions.busy === 'signOut' ? 'Loggar ut…' : 'Logga ut'}
            </Button>
            {sessionActions.actionError ? <p className="text-sm text-rose">{sessionActions.actionError}</p> : null}
          </div>
        }
      />
    )
  }

  return (
    <div className="min-h-dvh bg-paper">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-card px-4 py-6 md:flex">
        <Brand />
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Huvudmeny">
          {links.map((link) => (
            <SideLink key={link.to} {...link} />
          ))}
        </nav>
        <Account />
        <div className="mt-3 px-2 text-center text-xs text-muted/60">
          GoalBoard v{__APP_VERSION__}
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-paper/90 px-4 py-3 backdrop-blur md:hidden" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <Brand compact />
        <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-muted" onClick={() => void auth.signOut()} aria-label="Logga ut">
          <LogOut size={18} />
        </button>
      </header>

      <main className="px-4 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:py-8 md:pr-8 md:pl-72">
        <div className="mx-auto max-w-5xl rise">
          {board.sessionIssue ? (
            <div className="mb-4 rounded-2xl bg-amber-soft px-4 py-3 text-sm text-amber" role="status">
              <p className="font-medium">Sessionen kunde inte verifieras</p>
              <p className="mt-1 text-amber/90">Försök igen, eller logga in på nytt om problemet kvarstår.</p>
              <div className="mt-3">
                <SessionActionButtons
                  busy={sessionActions.busy}
                  actionError={sessionActions.actionError}
                  onRetry={() => void sessionActions.retry()}
                  onSignInAgain={() => void sessionActions.signInAgain()}
                />
              </div>
            </div>
          ) : board.error ? (
            <p className="mb-4 rounded-2xl bg-amber-soft px-4 py-3 text-sm text-amber">{board.error}</p>
          ) : null}
          <Outlet />
        </div>
        <div className="mx-auto mt-8 max-w-5xl text-center text-xs text-muted/60 md:hidden">
          GoalBoard v{__APP_VERSION__}
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 backdrop-blur md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-label="Huvudmeny">
        <ul className="grid grid-cols-4">
          {links.map((link) => (
            <li key={link.to}>
              <NavLink
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-sage-deep' : 'text-muted'}`
                }
              >
                <link.icon size={18} />
                {link.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

function useSessionActions() {
  const auth = useAuth()
  const board = useBoard()
  const [busy, setBusy] = useState<'retry' | 'signOut' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  async function retry() {
    setBusy('retry')
    setActionError(null)
    try {
      // Hard refresh: if still unauthenticated, BoardProvider replaces the snapshot
      // and AppShell switches to the full unauthenticated view.
      await board.refresh()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Kunde inte ladda om.')
    } finally {
      setBusy(null)
    }
  }

  async function signInAgain() {
    setBusy('signOut')
    setActionError(null)
    try {
      await auth.signOut()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Kunde inte logga ut. Prova att ladda om sidan.')
    } finally {
      setBusy(null)
    }
  }

  return { busy, actionError, retry, signInAgain }
}

function SessionActionButtons({
  busy,
  actionError,
  onRetry,
  onSignInAgain,
  retryLabel = 'Försök igen',
}: {
  busy: 'retry' | 'signOut' | null
  actionError: string | null
  onRetry: () => void
  onSignInAgain: () => void
  retryLabel?: string
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button disabled={busy !== null} onClick={onRetry}>
          {busy === 'retry' ? 'Försöker…' : retryLabel}
        </Button>
        <Button variant="secondary" disabled={busy !== null} onClick={onSignInAgain}>
          {busy === 'signOut' ? 'Loggar ut…' : 'Logga in igen'}
        </Button>
      </div>
      {actionError ? <p className="text-center text-sm text-rose">{actionError}</p> : null}
    </div>
  )
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-sage text-sm font-semibold text-white">G</span>
      {compact ? <span className="font-display text-2xl">GoalBoard</span> : <span className="font-display text-3xl leading-none">GoalBoard</span>}
    </div>
  )
}

function SideLink({ to, label, icon: Icon, end }: (typeof links)[number]) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-medium transition ${isActive ? 'bg-sage-soft text-sage-deep' : 'text-muted hover:bg-paper hover:text-ink'}`
      }
    >
      <Icon size={18} />
      {label}
    </NavLink>
  )
}

function Account() {
  const auth = useAuth()
  return (
    <div className="border-t border-line px-2 pt-4">
      <p className="truncate text-sm font-medium">{auth.user?.name || 'Inloggad'}</p>
      <p className="truncate text-xs text-muted">{auth.user?.email}</p>
      <button type="button" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-ink" onClick={() => void auth.signOut()}>
        <LogOut size={16} />
        Logga ut
      </button>
    </div>
  )
}
