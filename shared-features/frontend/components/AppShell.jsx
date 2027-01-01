import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Award,
  CalendarCog,
  ClipboardList,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  ScrollText,
  Shield,
  ShieldCheck,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'
import { usePermission } from '../hooks/usePermission.js'
import { useMediaQuery } from '../hooks/useMediaQuery.js'
import Badge from './Badge.jsx'
import Logo from './Logo.jsx'

const WORKSPACE_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, eyebrow: 'Platform' },
  {
    to: '/event-management',
    label: 'Event Management',
    icon: CalendarCog,
    eyebrow: 'Module',
    module: 'events',
  },
  {
    to: '/administration',
    label: 'Administration',
    icon: ShieldCheck,
    eyebrow: 'Module',
    module: 'administration',
  },
  { to: '/profile', label: 'My Profile', icon: UserIcon, eyebrow: 'Account' },
]

const CLUB_ITEMS = [
  { to: '/portal', label: 'My events', icon: CalendarCog, eyebrow: 'Events' },
  {
    to: '/administration/forms',
    label: 'Forms & applications',
    icon: FileText,
    eyebrow: 'Administration',
  },
  {
    to: '/administration/tasks',
    label: 'Team tasks',
    icon: ClipboardList,
    eyebrow: 'Administration',
  },
  { to: '/awards', label: 'Panel certificates', icon: Award, eyebrow: 'Administration' },
]

const SHARED_ADMIN_ITEMS = [
  { to: '/admin/users', label: 'Users', icon: Users, eyebrow: 'Shared / Core', permission: 'users.read' },
  { to: '/admin/rbac', label: 'Roles & RBAC', icon: Shield, eyebrow: 'Shared / Core', permission: 'rbac.manage' },
  { to: '/admin/files', label: 'Files', icon: FolderOpen, eyebrow: 'Shared / Core', permission: 'files.read' },
  { to: '/admin/documents', label: 'Documents', icon: FileText, eyebrow: 'Shared / Core', permission: 'documents.read' },
  { to: '/admin/emails', label: 'Email Center', icon: Mail, eyebrow: 'Shared / Core', permission: 'email.read' },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText, eyebrow: 'Shared / Core', permission: 'audit.read' },
]

const navItemClass = ({ isActive }) =>
  [
    'relative flex min-h-11 items-center gap-3 rounded-sm px-3 py-2 transition-colors duration-base ease-standard',
    'before:absolute before:left-0 before:top-1/2 before:w-[3px] before:-translate-y-1/2 before:rounded-r-sm before:bg-brand-500 before:transition-all before:duration-base before:ease-enter',
    isActive
      ? 'bg-brand-500/10 text-ink before:h-3/5'
      : 'text-muted before:h-0 hover:bg-surface-2 hover:text-ink',
  ].join(' ')

function initialsOf(user) {
  const source = user?.full_name || user?.fullName || user?.email || 'AU'
  return source.slice(0, 2).toUpperCase()
}

function roleLabelOf(user) {
  const firstRole = Array.isArray(user?.roles) ? user.roles[0] : null
  const key = typeof firstRole === 'string' ? firstRole : firstRole?.role_key
  if (key) return key
  return user?.admin ? 'Administrator' : 'Authenticated'
}

function AppShell({ children }) {
  const { user, logout } = useAuth()
  const { hasPermission, hasRole, permissions } = usePermission()
  const navigate = useNavigate()
  const location = useLocation()
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [lastPath, setLastPath] = useState(location.pathname)

  if (lastPath !== location.pathname) {
    setLastPath(location.pathname)
    setDrawerOpen(false)
  }

  useEffect(() => {
    if (!drawerOpen || isDesktop) return

    const onKeyDown = (event) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [drawerOpen, isDesktop])

  const canUseEventModule =
    Boolean(user?.admin) ||
    hasRole('EVENT_MANAGER') ||
    hasRole('EVENT_STAFF') ||
    permissions.some((permission) => permission.startsWith('event.'))
  const canUseAdministrationModule =
    Boolean(user?.admin) ||
    hasRole('ADMIN') ||
    hasRole('SUPER_ADMIN') ||
    hasRole('EXECUTIVE_LEAD') ||
    permissions.some((permission) => permission.startsWith('admin.'))

  const workspaceItems = WORKSPACE_ITEMS.filter((item) => {
    if (item.module === 'events') return canUseEventModule
    if (item.module === 'administration') return canUseAdministrationModule
    return true
  })
  const visibleSharedItems = SHARED_ADMIN_ITEMS.filter((item) => hasPermission(item.permission))
  const allItems = [...workspaceItems, ...CLUB_ITEMS, ...SHARED_ADMIN_ITEMS]
  const activeItem = [...allItems]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => location.pathname.startsWith(item.to))
  const sidebarOpen = isDesktop || drawerOpen

  async function handleLogout() {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="flex min-h-screen">
      <aside
        aria-label="Main navigation"
        aria-hidden={!sidebarOpen}
        className={`fixed inset-y-0 left-0 z-60 flex w-[min(17rem,86vw)] flex-col border-r border-edge-subtle bg-surface-1 transition-transform duration-slow ease-enter lg:sticky lg:top-0 lg:h-screen lg:w-sidebar lg:translate-x-0 motion-reduce:transition-none ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-topbar shrink-0 items-center border-b border-edge-subtle px-5">
          <Logo size="sm" subtitle={null} />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <p className="mb-3 px-3 font-mono text-xs uppercase tracking-[0.14em] text-faint">
            Workspace
          </p>
          <ul className="flex flex-col gap-1">
            {workspaceItems.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} className={navItemClass} end={to === '/administration'}>
                  <Icon size={19} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>

          <p className="mb-3 mt-6 px-3 font-mono text-xs uppercase tracking-[0.14em] text-faint">
            My Club
          </p>
          <ul className="flex flex-col gap-1">
            {CLUB_ITEMS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} className={navItemClass}>
                  <Icon size={19} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>

          {visibleSharedItems.length > 0 && (
            <>
              <p className="mb-3 mt-6 px-3 font-mono text-xs uppercase tracking-[0.14em] text-faint">
                Platform Core
              </p>
              <ul className="flex flex-col gap-1">
                {visibleSharedItems.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink to={to} className={navItemClass}>
                      <Icon size={19} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </>
          )}
        </nav>

        <div className="shrink-0 border-t border-edge-subtle px-3 py-4">
          <div className="mb-2 flex items-center gap-3 rounded-sm bg-surface-2 p-3">
            <span
              className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-135 from-brand-500 to-brand-700 font-display text-sm font-semibold text-[#04170c]"
              aria-hidden="true"
            >
              {initialsOf(user)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-ink">
                {user?.full_name || user?.fullName || user?.email}
              </span>
              <span className="block truncate font-mono text-xs text-subtle">{roleLabelOf(user)}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-sm px-3 py-2 text-sm text-muted transition-colors duration-base ease-standard hover:bg-danger/10 hover:text-danger"
          >
            <LogOut size={18} strokeWidth={1.7} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      {!isDesktop && drawerOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-40 animate-fade-in bg-black/60"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-topbar items-center gap-4 border-b border-edge-subtle bg-surface-1/85 px-4 backdrop-blur-md sm:px-5 lg:px-8">
          <button
            type="button"
            aria-label={drawerOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((open) => !open)}
            className="grid size-11 place-items-center rounded-sm border border-edge-subtle text-muted transition-colors duration-base ease-standard hover:border-edge-strong hover:text-ink lg:hidden"
          >
            {drawerOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <div className="flex min-w-0 flex-col">
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-faint">
              {activeItem?.eyebrow || 'AUSTRC'}
            </span>
            <span className="truncate font-display text-[1.0625rem] font-semibold text-ink">
              {activeItem?.label || 'Workspace'}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <Badge variant="success" dot pulse>
              Online
            </Badge>
          </div>
        </header>

        <main id="main-content" className="flex-1 px-4 pb-16 pt-8 sm:px-5 lg:px-8 xl:px-12">
          {children}
        </main>
      </div>
    </div>
  )
}

export default AppShell
