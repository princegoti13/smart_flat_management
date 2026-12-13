import React, { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Bot,
  Building2,
  Calendar,
  Car,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PhoneCall,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  Vote,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth, Role } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

interface NavGroup {
  label: string;
  items: Array<{ to: string; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

function getSidebarGroups(role: Role, t: (k: string) => string): NavGroup[] {
  if (role === 'MAIN_PRESIDENT') {
    return [
      {
        label: 'Overview',
        items: [
          { to: '/main-president', label: t('dashboard'), icon: LayoutDashboard },
          { to: '/main-president/society', label: t('societyProfile'), icon: Building2 },
          { to: '/main-president/wings', label: t('wings'), icon: Home },
          { to: '/main-president/presidents', label: t('wingPresidents'), icon: UserCheck },
        ],
      },
      {
        label: 'Flats & Residents',
        items: [
          { to: '/main-president/flats', label: t('flats'), icon: Home },
          { to: '/main-president/owners', label: t('owners'), icon: Users },
          { to: '/main-president/tenants', label: t('tenants'), icon: Users },
        ],
      },
      {
        label: 'Finance & Maintenance',
        items: [
          { to: '/main-president/maintenance', label: t('maintenance'), icon: Receipt },
          { to: '/main-president/finance', label: `${t('income')} & ${t('expenses')}`, icon: Wallet },
          { to: '/main-president/approvals', label: t('expenseApprovals'), icon: CheckSquare },
          { to: '/main-president/reports', label: t('financialReports'), icon: FileText },
        ],
      },
      {
        label: 'Operations & Facilities',
        items: [
          { to: '/main-president/complaints', label: t('complaints'), icon: ShieldAlert },
          { to: '/main-president/workers', label: t('workers'), icon: Wrench },
          { to: '/main-president/assets', label: t('assets'), icon: FolderKanban },
          { to: '/main-president/projects', label: t('projects'), icon: FolderKanban },
          { to: '/main-president/parking', label: t('parking'), icon: Car },
          { to: '/main-president/amenities', label: t('amenities'), icon: Calendar },
          { to: '/main-president/visitors', label: t('visitors'), icon: UserCheck },
        ],
      },
      {
        label: 'Community & AI',
        items: [
          { to: '/main-president/events', label: t('events'), icon: Calendar },
          { to: '/main-president/meetings', label: t('meetings'), icon: Users },
          { to: '/main-president/voting', label: t('voting'), icon: Vote },
          { to: '/main-president/announcements', label: t('announcements'), icon: Bell },
          { to: '/main-president/documents', label: t('documents'), icon: FileText },
          { to: '/main-president/tasks', label: t('tasks'), icon: CheckSquare },
          { to: '/main-president/messages', label: t('messages'), icon: MessageSquare },
          { to: '/main-president/ai-assistant', label: t('aiAssistant'), icon: Bot },
          { to: '/main-president/ai-analytics', label: t('aiAnalytics'), icon: Sparkles },
          { to: '/main-president/audit-logs', label: t('auditLogs'), icon: FileText },
          { to: '/main-president/settings', label: t('settings'), icon: Settings },
        ],
      },
    ];
  }

  if (role === 'WING_PRESIDENT') {
    return [
      {
        label: 'Wing Workspace',
        items: [
          { to: '/wing-president', label: t('dashboard'), icon: LayoutDashboard },
          { to: '/wing-president/flats', label: t('floorsAndFlats'), icon: Home },
          { to: '/wing-president/owners', label: t('owners'), icon: Users },
          { to: '/wing-president/tenants', label: t('tenants'), icon: Users },
          { to: '/wing-president/family', label: t('familyMembers'), icon: Users },
        ],
      },
      {
        label: 'Wing Finance',
        items: [
          { to: '/wing-president/maintenance', label: t('maintenance'), icon: Receipt },
          { to: '/wing-president/finance', label: `${t('income')} & ${t('expenses')}`, icon: Wallet },
          { to: '/wing-president/reports', label: t('financialReports'), icon: FileText },
        ],
      },
      {
        label: 'Operations & Community',
        items: [
          { to: '/wing-president/complaints', label: t('complaints'), icon: ShieldAlert },
          { to: '/wing-president/workers', label: t('workers'), icon: Wrench },
          { to: '/wing-president/assets', label: t('assets'), icon: FolderKanban },
          { to: '/wing-president/projects', label: t('projects'), icon: FolderKanban },
          { to: '/wing-president/events', label: t('events'), icon: Calendar },
          { to: '/wing-president/meetings', label: t('meetings'), icon: Users },
          { to: '/wing-president/voting', label: t('voting'), icon: Vote },
          { to: '/wing-president/announcements', label: t('announcements'), icon: Bell },
          { to: '/wing-president/parking', label: t('parking'), icon: Car },
          { to: '/wing-president/amenities', label: t('amenities'), icon: Calendar },
          { to: '/wing-president/visitors', label: t('visitors'), icon: UserCheck },
          { to: '/wing-president/documents', label: t('documents'), icon: FileText },
          { to: '/wing-president/tasks', label: t('tasks'), icon: CheckSquare },
          { to: '/wing-president/messages', label: t('messages'), icon: MessageSquare },
          { to: '/wing-president/ai-assistant', label: t('aiAssistant'), icon: Bot },
          { to: '/wing-president/settings', label: t('settings'), icon: Settings },
        ],
      },
    ];
  }

  return [
    {
      label: 'My Residence',
      items: [
        { to: '/member', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/member/my-flat', label: t('myFlat'), icon: Home },
        { to: '/member/family', label: t('myFamily'), icon: Users },
        { to: '/member/vehicles', label: t('myVehicles'), icon: Car },
      ],
    },
    {
      label: 'Payments & Transparency',
      items: [
        { to: '/member/maintenance', label: t('payMaintenance'), icon: CreditCard },
        { to: '/member/expenses', label: `${t('expenses')} (Wing/Society)`, icon: Wallet },
      ],
    },
    {
      label: 'Services & Community',
      items: [
        { to: '/member/complaints', label: t('complaints'), icon: ShieldAlert },
        { to: '/member/events', label: t('events'), icon: Calendar },
        { to: '/member/meetings', label: t('meetings'), icon: Users },
        { to: '/member/voting', label: t('voting'), icon: Vote },
        { to: '/member/announcements', label: t('announcements'), icon: Bell },
        { to: '/member/parking', label: t('parking'), icon: Car },
        { to: '/member/amenities', label: t('amenities'), icon: Calendar },
        { to: '/member/visitors', label: t('visitors'), icon: UserCheck },
        { to: '/member/documents', label: t('documents'), icon: FileText },
        { to: '/member/messages', label: t('messages'), icon: MessageSquare },
        { to: '/member/ai-assistant', label: t('aiAssistant'), icon: Bot },
        { to: '/member/emergency', label: t('emergency'), icon: PhoneCall },
        { to: '/member/settings', label: t('settings'), icon: Settings },
      ],
    },
  ];
}

export function DashboardLayout() {
  const { user, activeMembership, memberships, switchMembership, logout } = useAuth();
  const { dark, toggleDark } = useTheme();
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<any>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data.data,
    refetchInterval: 30000,
  });

  if (!user || !activeMembership) return null;

  const groups = getSidebarGroups(activeMembership.role, t);
  const societyName =
    typeof activeMembership.societyId === 'string' ? 'Society' : activeMembership.societyId.name;
  const wingName =
    activeMembership.wingId && typeof activeMembership.wingId !== 'string'
      ? activeMembership.wingId.name
      : null;

  const unreadCount = notifications.filter((n: any) => !n.isRead).length;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      setSearchResults(null);
      return;
    }
    const res = await api.get(`/ai/smart-search?q=${encodeURIComponent(searchTerm)}`);
    setSearchResults(res.data.data);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-950 text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-navy-800 px-4">
        {!collapsed && (
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold">
              SF
            </div>
            <div className="truncate">
              <p className="truncate text-sm font-semibold text-white">{societyName}</p>
              <p className="truncate text-[11px] text-emerald-400">
                {activeMembership.role.replace('_', ' ')} {wingName ? `• ${wingName}` : ''}
              </p>
            </div>
          </div>
        )}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:inline-flex rounded-md p-1.5 text-slate-400 hover:bg-navy-800 hover:text-white"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-4 space-y-5">
        {groups.map((grp) => (
          <div key={grp.label}>
            {!collapsed && (
              <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {grp.label}
              </p>
            )}
            <div className="space-y-0.5">
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                    )}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-navy-800 p-3">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-red-300 hover:bg-red-950/50 hover:text-red-200"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>{t('logout')}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className={cn('hidden lg:block shrink-0 transition-all duration-200', collapsed ? 'w-16' : 'w-64')}>
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 h-full">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-md p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleSearch} className="relative hidden sm:block w-64 md:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Smart Search (expenses, complaints...)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
              {searchResults && (
                <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl max-h-80 overflow-y-auto">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-500">AI Smart Search Results</span>
                    <button type="button" onClick={() => setSearchResults(null)}>
                      <X className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  </div>
                  <div className="space-y-2 text-xs">
                    {searchResults.expenses?.map((e: any) => (
                      <div key={e._id} className="p-1.5 rounded bg-slate-50 dark:bg-slate-800">
                        Expense: {e.title} ({e.category})
                      </div>
                    ))}
                    {searchResults.complaints?.map((c: any) => (
                      <div key={c._id} className="p-1.5 rounded bg-slate-50 dark:bg-slate-800">
                        Complaint {c.ticketNumber}: {c.title}
                      </div>
                    ))}
                    {searchResults.announcements?.map((a: any) => (
                      <div key={a._id} className="p-1.5 rounded bg-slate-50 dark:bg-slate-800">
                        Notice: {a.title}
                      </div>
                    ))}
                    {!searchResults.expenses?.length &&
                      !searchResults.complaints?.length &&
                      !searchResults.announcements?.length && (
                        <p className="text-slate-400">No matching records found.</p>
                      )}
                  </div>
                </div>
              )}
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {memberships.length > 1 && (
              <select
                value={activeMembership._id}
                onChange={(e) => switchMembership(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-medium"
                aria-label="Switch active membership"
              >
                {memberships.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.role} {typeof m.wingId === 'object' && m.wingId ? `(${m.wingId.code})` : ''}
                  </option>
                ))}
              </select>
            )}

            <select
              value={i18n.language}
              onChange={(e) => i18n.changeLanguage(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-medium"
              aria-label="Language selector"
            >
              <option value="en">EN</option>
              <option value="gu">ગુજરાતી</option>
              <option value="hi">हिन्दी</option>
            </select>

            <button
              onClick={toggleDark}
              className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-500" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold">Notifications ({unreadCount} unread)</span>
                    <button onClick={() => setNotifOpen(false)} className="text-xs text-slate-400">
                      Close
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    {notifications.slice(0, 8).map((n: any) => (
                      <div key={n._id} className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2 text-xs">
                        <p className="font-semibold text-navy-900 dark:text-white">{n.title}</p>
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">{n.message}</p>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <p className="text-xs text-slate-400 py-4 text-center">No notifications yet</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2 border-l border-slate-200 dark:border-slate-800 pl-3">
              <div className="h-8 w-8 rounded-full bg-navy-900 dark:bg-emerald-700 text-white flex items-center justify-center text-xs font-bold">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="text-xs leading-tight">
                <p className="font-semibold text-slate-800 dark:text-slate-100">{user.fullName}</p>
                <p className="text-slate-500 dark:text-slate-400">{user.email}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
