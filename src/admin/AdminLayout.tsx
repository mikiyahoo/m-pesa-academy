import { ArrowRight, BadgeCheck, BarChart3, Bell, BellOff, Briefcase, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, FileQuestion, GraduationCap, LayoutDashboard, Library, LogOut, type LucideIcon, Menu, KeyRound, MessageSquare, MessagesSquare, Moon, RotateCcw, Search, Settings, Sun, UserPen, Users, X } from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { cn } from '../lib/utils'
import { useFeedback } from '../components/Feedback'
import { useAuth } from '../store/Auth'
import { CommandPalette } from './CommandPalette'
import { ChangePasswordDialog, EditProfileDialog } from '../components/ProfileSettings'
import { DepartmentScope, TrainerScope, useAdmin } from './store'
import { ScopeContext } from './scope'
import { canOpen } from './permissions'
import { useDiscussionAttention } from './pages/Discussions'
import { dateTime } from './helpers'
import { UserAvatar } from '../components/UserAvatar'
import { Button, Empty } from './ui'

type NavItem = { label: string; icon: LucideIcon; to?: string; end?: boolean; children?: { label: string; to: string }[]; /** Pinned below the scrolling list so it is always visible. */ bottom?: boolean }

const nav: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/admin', end: true },
  {
    label: 'Trainings',
    icon: GraduationCap,
    children: [
      { label: 'All trainings', to: '/admin/trainings' },
      { label: 'Visibility', to: '/admin/visibility' },
    ],
  },
  { label: 'Training Requests', icon: FileQuestion, to: '/admin/requests' },
  {
    label: 'Content',
    icon: Library,
    children: [
      { label: 'Journeys', to: '/admin/journeys' },
      { label: 'Materials', to: '/admin/materials' },
      { label: 'Assignments', to: '/admin/assignments' },
    ],
  },
  {
    label: 'Assessments',
    icon: ClipboardList,
    children: [
      { label: 'Pre-Assessments', to: '/admin/assessments/pre' },
      { label: 'Post-Assessments', to: '/admin/assessments/post' },
      { label: 'Submissions', to: '/admin/submissions' },
    ],
  },
  {
    label: 'Feedback',
    icon: MessageSquare,
    children: [
      { label: 'Forms', to: '/admin/feedback/forms' },
      { label: 'Responses', to: '/admin/feedback/responses' },
    ],
  },
  { label: 'Discussions', icon: MessagesSquare, to: '/admin/discussions' },
  { label: 'Certificates', icon: BadgeCheck, to: '/admin/certificates' },
  {
    label: 'People',
    icon: Users,
    children: [
      { label: 'Users', to: '/admin/users' },
      { label: 'Groups', to: '/admin/groups' },
      { label: 'Temporary access', to: '/admin/temporary-access' },
      { label: 'Departments', to: '/admin/departments' },
    ],
  },
  {
    label: 'Reports',
    icon: BarChart3,
    children: [
      { label: 'All reports', to: '/admin/reports' },
      { label: 'Leaderboard', to: '/admin/leaderboard' },
    ],
  },
  // Categories, training types, venues, certificate templates and the audit log, as tabs.
  { label: 'Settings', icon: Settings, to: '/admin/settings', bottom: true },
]

/** Trainer portal (D04, S10): trainings, requests, content, feedback and assessments; data stays limited to their own sessions. */
// Pages switched off under Roles & access drop out of the sidebar (see `allowed`).
const trainerNav: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/admin', end: true },
  {
    label: 'Trainings',
    icon: GraduationCap,
    children: [
      { label: 'All trainings', to: '/admin/trainings' },
      { label: 'Visibility', to: '/admin/visibility' },
    ],
  },
  { label: 'Training Requests', icon: FileQuestion, to: '/admin/requests' },
  {
    label: 'Content',
    icon: Library,
    children: [
      { label: 'Journeys', to: '/admin/journeys' },
      { label: 'Materials', to: '/admin/materials' },
      { label: 'Assignments', to: '/admin/assignments' },
    ],
  },
  {
    label: 'Assessments',
    icon: ClipboardList,
    children: [
      { label: 'Pre-Assessments', to: '/admin/assessments/pre' },
      { label: 'Post-Assessments', to: '/admin/assessments/post' },
      { label: 'Submissions', to: '/admin/submissions' },
    ],
  },
  {
    label: 'Feedback',
    icon: MessageSquare,
    children: [
      { label: 'Forms', to: '/admin/feedback/forms' },
      { label: 'Responses', to: '/admin/feedback/responses' },
    ],
  },
  { label: 'Discussions', icon: MessagesSquare, to: '/admin/discussions' },
  { label: 'Certificates', icon: BadgeCheck, to: '/admin/certificates' },
  {
    label: 'People',
    icon: Users,
    children: [
      { label: 'Users', to: '/admin/users' },
      { label: 'Groups', to: '/admin/groups' },
      { label: 'Temporary access', to: '/admin/temporary-access' },
      { label: 'Departments', to: '/admin/departments' },
    ],
  },
  {
    label: 'Reports',
    icon: BarChart3,
    children: [
      { label: 'All reports', to: '/admin/reports' },
      { label: 'Leaderboard', to: '/admin/leaderboard' },
    ],
  },
  { label: 'Settings', icon: Settings, to: '/admin/settings', bottom: true },
]

/** Things waiting on this person, per page: shown as a count beside the page in the sidebar. */
function useNavCounts(): Record<string, number> {
  const { data } = useAdmin()
  const discussions = useDiscussionAttention()
  return {
    '/admin/requests': data.requests.filter((r) => r.status === 'PENDING').length,
    '/admin/discussions': discussions,
  }
}

function NavCount({ n, collapsed, label }: { n?: number; collapsed?: boolean; label: string }) {
  if (!n) return null
  return (
    <span aria-label={`${n} ${label}`} className={cn('min-w-5 rounded-full bg-white px-1.5 py-0.5 text-center text-[10px] leading-none font-bold tabular-nums text-brand-700', collapsed ? 'absolute -top-1 -right-1' : 'ml-auto')}>
      {n > 99 ? '99+' : n}
    </span>
  )
}

const itemCls = (active: boolean, collapsed = false) =>
  cn(
    'relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium outline-none transition-all focus-visible:ring-2 focus-visible:ring-white/70',
    collapsed && 'justify-center px-0',
    active ? 'bg-white/15 text-white ring-1 ring-white/20' : 'text-white/90 hover:bg-white/10 hover:text-white',
  )

/** A collapsible group; the sidebar keeps only one group open at a time. */
function NavGroup({ item, open, onToggle, onNavigate, collapsed, onExpand, counts }: { item: NavItem; open: boolean; onToggle: () => void; onNavigate?: () => void; collapsed?: boolean; onExpand?: () => void; counts: Record<string, number> }) {
  const total = item.children!.reduce((n, c) => n + (counts[c.to] ?? 0), 0)
  const { pathname } = useLocation()
  const active = item.children!.some((c) => pathname.startsWith(c.to))
  const Icon = item.icon
  return (
    <div>
      <button
        onClick={() => {
          if (collapsed) {
            onExpand?.()
            if (!open) onToggle()
          } else {
            onToggle()
          }
        }}
        title={collapsed ? item.label : undefined}
        aria-label={collapsed ? item.label : undefined}
        aria-expanded={!collapsed && open}
        className={itemCls(active, collapsed)}
      >
        <Icon className="size-4 shrink-0" />
        {!collapsed && <span className="flex-1 text-left">{item.label}</span>}
        {(!open || collapsed) && <NavCount n={total} collapsed={collapsed} label="waiting" />}
        {!collapsed && (open ? <ChevronDown className="size-4 text-white/60" /> : <ChevronRight className="size-4 text-white/60" />)}
      </button>
      {open && !collapsed && (
        <div className="mt-1 mb-1.5 ml-[17px] space-y-1 border-l border-white/20 pl-3">
          {item.children!.map((c) => (
            <NavLink key={c.to} to={c.to} onClick={onNavigate} className={({ isActive }) => itemCls(isActive)}>
              <span className="min-w-0 flex-1 truncate">{c.label}</span>
              <NavCount n={counts[c.to]} label="waiting" />
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

/** Profile menu in the header, matching the learner portal: role and email, theme, demo reset, sign out. */
function UserMenu({ dark, setDark, role, showSettings }: { dark: boolean; setDark: (d: boolean) => void; role: string; showSettings: boolean }) {
  const { user, logout } = useAuth()
  const { reset } = useAdmin()
  const { confirm, toast } = useFeedback()
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<'edit' | 'password' | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <div ref={ref} className="relative z-40 isolate">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-2.5 rounded-full py-1 pr-2 pl-1 transition hover:bg-zinc-100">
        <UserAvatar name={user.name} className="size-9 ring-1 ring-zinc-200" />
        <span className="hidden max-w-[12rem] truncate text-sm font-medium whitespace-nowrap text-zinc-900 lg:block">{user.name}</span>
        <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-brand-700 uppercase ring-1 ring-brand-200">{role}</span>
        <ChevronDown className="size-4 text-zinc-500" />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-zinc-200 bg-surface shadow-lg">
          <div className="flex items-center gap-3 border-b border-zinc-100 p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-100 text-zinc-700">
              <Briefcase className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-zinc-900">{user.role}</span>
              <span className="block truncate text-xs text-zinc-500">{user.email}</span>
            </span>
          </div>
          <div className="p-1 text-sm">
            <button
              onClick={() => {
                setOpen(false)
                setDialog('edit')
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50"
            >
              <UserPen className="size-4" /> Edit profile
            </button>
            <button
              onClick={() => {
                setOpen(false)
                setDialog('password')
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-zinc-700 hover:bg-zinc-100"
            >
              <KeyRound className="size-4" /> Change password
            </button>
            {showSettings && (
              <Link to="/admin/settings" onClick={() => setOpen(false)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-zinc-700 hover:bg-zinc-100">
                <Settings className="size-4" /> Settings
              </Link>
            )}
            <button onClick={() => setDark(!dark)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-zinc-700 hover:bg-zinc-100">
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />} {dark ? 'Light mode' : 'Dark mode'}
            </button>
            <button
              onClick={async () => {
                setOpen(false)
                if (await confirm({ title: 'Reset demo data?', message: 'All admin changes will be replaced with the original demo data.', confirmLabel: 'Reset', danger: true })) {
                  reset()
                  toast('Demo data restored')
                }
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-zinc-700 hover:bg-zinc-100"
            >
              <RotateCcw className="size-4" /> Reset demo data
            </button>
            <button onClick={() => logout()} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-brand-700 hover:bg-brand-50">
              <LogOut className="size-4" /> Sign out
            </button>
          </div>
        </div>
      )}
      {dialog === 'edit' && <EditProfileDialog onClose={() => setDialog(null)} />}
      {dialog === 'password' && <ChangePasswordDialog onClose={() => setDialog(null)} />}
    </div>
  )
}

/** Learner-parity promo card in the sidebar: what needs the admin's attention right now. */
function SidebarPromo({ onNavigate }: { onNavigate?: () => void }) {
  const { data } = useAdmin()
  const pending = data.requests.filter((r) => r.status === 'PENDING').length
  const ongoing = data.trainings.filter((t) => t.status === 'ONGOING').length
  const headline = pending ? `${pending} request${pending === 1 ? '' : 's'} to review` : ongoing ? `${ongoing} session${ongoing === 1 ? '' : 's'} running now` : 'All caught up'
  const text = pending ? 'Approve and schedule new trainings.' : ongoing ? 'Attendance and progress are live.' : 'Nothing needs your attention.'
  return (
    <div className="relative isolate overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#e05a59]/90 via-brand-600/90 to-[#962b2a]/90 p-4">
      <span className="pointer-events-none absolute -right-8 -bottom-10 -z-10 size-24 rounded-full border-[14px] border-white/[0.07]" aria-hidden />
      <span className="pointer-events-none absolute -top-10 -left-6 -z-10 size-20 rounded-full bg-white/10" aria-hidden />
      <p className="text-[13px] leading-snug font-bold text-white">{headline}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-white/90">{text}</p>
      <Link
        to="/admin/requests"
        onClick={onNavigate}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-50"
      >
        Review now <ArrowRight className="size-3.5" />
      </Link>
    </div>
  )
}

function Sidebar({ onNavigate, items, promo, collapsed = false, onExpand }: { onNavigate?: () => void; items: NavItem[]; promo?: ReactNode; collapsed?: boolean; onExpand?: () => void }) {
  const { pathname } = useLocation()
  const counts = useNavCounts()
  // Accordion: the group holding the current page opens; opening another closes it.
  const activeGroup = items.find((i) => i.children?.some((c) => pathname.startsWith(c.to)))?.label ?? ''
  const [openGroup, setOpenGroup] = useState(activeGroup)
  useEffect(() => {
    if (activeGroup) setOpenGroup(activeGroup)
  }, [activeGroup])
  return (
    <div className={cn('flex h-full flex-col p-3', collapsed && 'px-2')}>
      <Link to="/admin" onClick={onNavigate} title={collapsed ? 'M-PESA Academy' : undefined} className={cn('mb-6 flex items-center gap-3 px-1.5 pt-2', collapsed && 'justify-center px-0')}>
        <img src="/favicon white.svg" alt="" className="size-10 shrink-0 rounded-xl" />
        {!collapsed && <span className="leading-none font-bold tracking-tight text-white">
          <span className="block text-base leading-[1.05]">M-PESA</span>
          <span className="block text-sm leading-[1.05] font-semibold text-white/85">Academy</span>
        </span>}
      </Link>
      <nav className="scrollbar-none flex-1 space-y-1 overflow-y-auto">
        {items.filter((item) => !item.bottom).map((item) =>
          item.children ? (
            <NavGroup key={item.label} item={item} open={openGroup === item.label} onToggle={() => setOpenGroup((g) => (g === item.label ? '' : item.label))} onNavigate={onNavigate} collapsed={collapsed} onExpand={onExpand} counts={counts} />
          ) : (
            <NavLink key={item.label} to={item.to!} end={item.end} onClick={onNavigate} title={collapsed ? item.label : undefined} className={({ isActive }) => itemCls(isActive, collapsed)}>
              <item.icon className="size-4 shrink-0" />
              {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
              <NavCount n={counts[item.to!]} collapsed={collapsed} label="waiting" />
            </NavLink>
          ),
        )}
      </nav>
      {/* Always visible, however short the screen. */}
      {items.some((item) => item.bottom) && (
        <div className="mt-2 shrink-0 space-y-1 border-t border-white/15 pt-2">
          {items
            .filter((item) => item.bottom)
            .map((item) => (
              <NavLink key={item.label} to={item.to!} end={item.end} onClick={onNavigate} title={collapsed ? item.label : undefined} className={({ isActive }) => itemCls(isActive, collapsed)}>
                <item.icon className="size-4 shrink-0" />
                {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
              </NavLink>
            ))}
        </div>
      )}
      {/* The attention card only shows when there is room for it. */}
      {!collapsed && promo && <div className="mt-3 hidden shrink-0 [@media(min-height:780px)]:block">{promo}</div>}
    </div>
  )
}

const crumbLabels: Record<string, string> = {
  trainings: 'Trainings',
  requests: 'Training Requests',
  calendar: 'Calendar',
  journeys: 'Journeys',
  materials: 'Materials',
  assignments: 'Assignments',
  feedback: 'Feedback',
  forms: 'Forms',
  responses: 'Responses',
  assessments: 'Assessments',
  pre: 'Pre-Assessments',
  post: 'Post-Assessments',
  submissions: 'Submissions',
  'certificate-templates': 'Certificate Templates',
  users: 'Users',
  'temporary-access': 'Temporary access',
  groups: 'Groups',
  'training-types': 'Training Types',
  settings: 'Settings',
  roles: 'Roles & access',
  visibility: 'Visibility',
  venues: 'Venues',
  departments: 'Departments',
  leaderboard: 'Leaderboard',
  categories: 'Categories',
  'audit-logs': 'Audit Log',
  certificates: 'Certificates',
  reports: 'Reports',
}

function Breadcrumbs() {
  const { pathname } = useLocation()
  const { data } = useAdmin()
  const parts = pathname.split('/').filter(Boolean).slice(1)
  const crumbs = [{ label: 'Dashboard', to: '/admin' }]
  parts.forEach((p, i) => {
    const to = `/admin/${parts.slice(0, i + 1).join('/')}`
    const named = data.trainings.find((t) => t.id === p)?.name ?? data.journeys.find((j) => j.id === p)?.name
    const label = crumbLabels[p]
    crumbs.push({ label: label ?? named ?? decodeURIComponent(p), to })
  })

  return (
    <nav className="flex min-w-0 items-center gap-2 text-[13px]">
      {crumbs.map((c, i) => (
        <Fragment key={c.to}>
          {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-zinc-400" />}
          {i === crumbs.length - 1 ? (
            <span className="max-w-[180px] truncate font-medium text-zinc-900 sm:max-w-[240px]">{c.label}</span>
          ) : (
            <Link to={c.to} className={cn('shrink-0 text-zinc-500 hover:text-zinc-900', i > 0 && 'hidden sm:inline')}>
              {c.label}
            </Link>
          )}
        </Fragment>
      ))}
    </nav>
  )
}

const THEME_KEY = 'mpesa-learning:admin-theme'

/** ⌘ on Apple platforms, Ctrl elsewhere — used for the search shortcut hint. */
const MOD_KEY = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl'

/** Bell with unread low-feedback / low-attendance alerts (F04, T06). */
function AlertsBell() {
  const { data, update } = useAdmin()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const unread = data.alerts.filter((a) => !a.read).length
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [])
  const alerts = [...data.alerts].sort((a, b) => b.at.localeCompare(a.at))
  const markRead = (id?: string) => update((d) => ({ ...d, alerts: d.alerts.map((x) => (!id || x.id === id ? { ...x, read: true } : x)) }))
  return (
    <div ref={ref} className="relative z-40">
      <button onClick={() => setOpen((o) => !o)} className="relative grid size-10 place-items-center rounded-full text-zinc-600 transition hover:bg-zinc-100" aria-label={unread ? 'Alerts, ' + unread + ' unread' : 'Alerts'}>
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] leading-4 font-bold text-white ring-2 ring-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl max-sm:fixed max-sm:inset-x-4 max-sm:top-16 max-sm:mt-0 max-sm:w-auto border border-zinc-200 bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
            <p className="text-sm font-semibold text-zinc-900">Alerts</p>
            {unread > 0 && (
              <button onClick={() => markRead()} className="text-xs font-medium text-brand-600 hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 divide-y divide-zinc-100 overflow-y-auto scrollbar-thin">
            {alerts.length === 0 && (
              <li>
                <Empty compact icon={BellOff} title="You're all caught up" text="New requests and reminders show here." />
              </li>
            )}
            {alerts.map((a) => (
              <li key={a.id} className={cn('px-4 py-3', !a.read && 'bg-brand-50/50')}>
                <Link
                  to={'/admin/trainings/' + a.trainingId}
                  onClick={() => {
                    setOpen(false)
                    markRead(a.id)
                  }}
                  className="block"
                >
                  <span className="flex items-center gap-2 text-[11px] font-semibold tracking-wide uppercase">
                    <span className={cn('size-1.5 rounded-full', a.kind === 'low-feedback' ? 'bg-amber-500' : 'bg-brand-600')} />
                    <span className={a.kind === 'low-feedback' ? 'text-amber-700' : 'text-brand-700'}>{a.kind === 'low-feedback' ? 'Low feedback' : 'Low attendance'}</span>
                    <span className="font-normal text-zinc-400 normal-case">{dateTime(a.at)}</span>
                  </span>
                  <span className="mt-1 block text-sm text-zinc-800">{a.message}</span>
                  <span className="mt-0.5 block text-xs text-zinc-500">Email queued to {a.emailedTo}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="border-t border-zinc-100 px-4 py-2 text-[11px] text-zinc-500">
            Alerts fire for feedback below {data.alertRules.feedbackBelow} / 5 and group attendance below {data.alertRules.attendanceBelow}%.
          </p>
        </div>
      )}
    </div>
  )
}

export function AdminLayout({ variant = 'admin', trainerId, personId }: { variant?: 'admin' | 'trainer' | 'department'; trainerId?: string; personId?: string }) {
  const { user, logout: logoutNow } = useAuth()
  const { data } = useAdmin()
  // Training Requests is extra access an admin gives a trainer ("Can manage requests").
  const canManageRequests = !!data.people.find((p) => p.id === trainerId)?.canApprove
  // The sidebar only lists what this role may open (Settings → Roles & access); Departments is for main admins.
  const allowed = (to: string) => canOpen(data, variant, to)
  const items = (variant === 'trainer' ? trainerNav.filter((i) => i.to !== '/admin/requests' || canManageRequests) : nav)
    .map((i) => (i.children ? { ...i, children: i.children.filter((c) => allowed(c.to)) } : i))
    .filter((i) => (i.children ? i.children.length > 0 : allowed(i.to!)))
  // A department admin works on one department: their own, from their user record.
  const department = variant === 'department' ? (data.people.find((p) => p.id === personId)?.department ?? '') : undefined
  const title = variant === 'trainer' ? 'Trainer' : variant === 'department' ? `Dept admin · ${department || 'No department'}` : 'Admin'
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [dark, setDarkState] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark'
    } catch {
      return false
    }
  })
  const { pathname } = useLocation()
  const scroller = useRef<HTMLDivElement>(null)

  const setDark = (d: boolean) => {
    setDarkState(d)
    try {
      localStorage.setItem(THEME_KEY, d ? 'dark' : 'light')
    } catch {
      // Theme preference is best-effort.
    }
  }

  useEffect(() => {
    scroller.current?.scrollTo(0, 0)
  }, [pathname])

  // The mobile drawer closes on Escape like every other overlay.
  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // A suspended department's admins lose access until an admin restores it (US44).
  if (variant === 'department' && department && data.suspendedDepartments?.includes(department))
    return (
      <div className="grid min-h-dvh place-items-center bg-canvas px-4">
        <div className="max-w-md rounded-3xl border border-zinc-200/80 bg-surface p-8 text-center">
          <p className="text-lg font-bold text-zinc-900">Access suspended</p>
          <p className="mt-1 text-sm text-zinc-500">The training team has suspended access for {department}. Contact them to restore it.</p>
          <Button className="mt-5" onClick={() => logoutNow()}>
            <LogOut className="size-4" /> Sign out
          </Button>
        </div>
      </div>
    )

  // Sidebar counts follow the same scope as the pages.
  const scoped = (node: ReactNode) =>
    variant === 'trainer' && trainerId ? <TrainerScope trainerId={trainerId}>{node}</TrainerScope> : variant === 'department' ? <DepartmentScope department={department ?? ''}>{node}</DepartmentScope> : node

  return (
    <ScopeContext.Provider value={{ role: variant, trainerId, department }}>
    <div className={cn('admin-shell flex h-screen bg-canvas text-zinc-900 print:block print:h-auto print:bg-white', dark && 'dark')}>
      <aside className={cn('relative z-30 hidden shrink-0 transition-[width] lg:block print:hidden bg-gradient-to-b from-brand-600 via-[#8e2118] to-[#5e1914] dark:from-[#a8302f] dark:via-[#6e1a15] dark:to-[#3d100d] isolate before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:-z-10 before:h-56 before:bg-gradient-to-b before:from-black/45 before:to-transparent', collapsed ? 'w-20' : 'w-64')}>
        <div className={cn('h-full', collapsed ? 'w-20' : 'w-64')}>
          {scoped(<Sidebar items={items} promo={variant === 'admin' ? <SidebarPromo /> : undefined} collapsed={collapsed} onExpand={() => setCollapsed(false)} />)}
        </div>
        <button
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className="absolute top-8 -right-3 z-30 grid size-6 place-items-center rounded-full border border-zinc-200 bg-white text-zinc-600 transition hover:text-brand-600"
        >
          <ChevronLeft className={cn('size-3.5 transition-transform', collapsed && 'rotate-180')} />
        </button>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 shadow-xl bg-gradient-to-b from-brand-600 via-[#8e2118] to-[#5e1914] dark:from-[#a8302f] dark:via-[#6e1a15] dark:to-[#3d100d] isolate before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:-z-10 before:h-56 before:bg-gradient-to-b before:from-black/45 before:to-transparent">
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-3 z-10 rounded-full p-1 text-white/80 hover:bg-white/10" aria-label="Close menu">
              <X className="size-5" />
            </button>
            {scoped(<Sidebar onNavigate={() => setMobileOpen(false)} items={items} promo={variant === 'admin' ? <SidebarPromo onNavigate={() => setMobileOpen(false)} /> : undefined} />)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col print:p-0">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden print:overflow-visible">
          <header className="relative z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-zinc-200/70 bg-surface/90 px-4 backdrop-blur sm:px-6 print:hidden">
            <div className="flex min-w-0 items-center gap-4">
              <button
                onClick={() => setMobileOpen(true)}
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-600/30 transition hover:bg-brand-700 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="size-[18px]" />
              </button>
              {/* Dashboard greets you like the learner portal; other pages show where you are. */}
              {pathname === '/admin' ? (
                <p className="hidden truncate text-sm font-semibold text-zinc-800 sm:block">Welcome back, {user.name.split(' ')[0]} 👋</p>
              ) : (
                <Breadcrumbs />
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {/* Search box styled like the learner header; opens the command palette. */}
              <button
                onClick={() => setPaletteOpen(true)}
                className="hidden w-64 items-center gap-2.5 rounded-full border border-transparent bg-zinc-100 py-2.5 pr-3.5 pl-3.5 text-sm text-zinc-500 transition hover:border-zinc-200 hover:bg-zinc-50 md:flex lg:w-80"
                aria-label={`Search (${MOD_KEY} K)`}
              >
                <Search className="size-4" /> <span className="flex-1 text-left">Search trainings, people…</span>
                <kbd className="rounded-md border border-zinc-200 bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500">{MOD_KEY} K</kbd>
              </button>
              <button onClick={() => setPaletteOpen(true)} className="rounded-full p-2 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 md:hidden" aria-label="Search">
                <Search className="size-4" />
              </button>
              {variant === 'admin' && <AlertsBell />}
              <UserMenu dark={dark} setDark={setDark} role={title} showSettings={canOpen(data, variant, '/admin/settings')} />
            </div>
          </header>
          {/* Full-page editors (wizards) render here: under the header, beside the sidebar. */}
          <div id="admin-page-overlay" className="absolute inset-x-0 top-16 bottom-0 z-30 empty:hidden" />
          <div ref={scroller} className="relative z-0 flex-1 overflow-y-auto scrollbar-thin print:overflow-visible">
            <main className="mx-auto w-full max-w-[1400px] p-4 sm:p-6 print:max-w-none print:p-0">
              {!canOpen(data, variant, pathname) ? (
                <div className="mx-auto mt-16 max-w-md rounded-3xl border border-zinc-200/80 bg-surface p-8 text-center">
                  <p className="text-lg font-bold text-zinc-900">No access to this page</p>
                  <p className="mt-1 text-sm text-zinc-500">Your role doesn’t include this area. Ask an admin to change it under Settings → Roles & access.</p>
                  <Link to="/admin" className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                    Back to dashboard
                  </Link>
                </div>
              ) : variant === 'trainer' && trainerId ? (
                <TrainerScope trainerId={trainerId}>
                  <Outlet />
                </TrainerScope>
              ) : variant === 'department' ? (
                <DepartmentScope department={department ?? ''}>
                  <Outlet />
                </DepartmentScope>
              ) : (
                <Outlet />
              )}
            </main>
          </div>
        </div>
      </div>
      {/* Search only finds what this person may see. */}
      {scoped(<CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />)}
    </div>
    </ScopeContext.Provider>
  )
}
