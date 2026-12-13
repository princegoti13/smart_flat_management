import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  Bot,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  CreditCard,
  Home,
  MessageSquare,
  PhoneCall,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge, Button, Card } from '../../components/ui/Primitives';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../components/ui/States';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { formatDateIST, formatINR } from '../../lib/utils';

const CHART_COLORS = ['#102a43', '#059669', '#0ea5e9', '#f59e0b', '#6366f1', '#ef4444'];

export function DashboardPage() {
  const { activeMembership, user } = useAuth();
  const role = activeMembership?.role || 'FLAT_MEMBER';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', activeMembership?._id],
    queryFn: async () => (await api.get('/analytics/dashboard')).data.data,
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;
  if (error || !data) {
    return <ErrorState message="Failed to load dashboard statistics from MongoDB." onRetry={() => refetch()} />;
  }

  const { society, kpis, charts, feeds } = data;
  const basePath = role === 'MAIN_PRESIDENT' ? '/main-president' : role === 'WING_PRESIDENT' ? '/wing-president' : '/member';

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${society?.name || 'Society'} — ${
          role === 'MAIN_PRESIDENT'
            ? 'Main President Dashboard'
            : role === 'WING_PRESIDENT'
              ? 'Wing President Dashboard'
              : 'Member Dashboard'
        }`}
        subtitle={`Welcome, ${user?.fullName}. Live figures computed from MongoDB records (IST).`}
        actions={
          role === 'FLAT_MEMBER' ? (
            <>
              <Link to="/member/maintenance">
                <Button variant="secondary" size="sm">
                  <CreditCard className="h-4 w-4" /> Pay Maintenance
                </Button>
              </Link>
              <Link to="/member/complaints">
                <Button size="sm">
                  <ShieldAlert className="h-4 w-4" /> Register Complaint
                </Button>
              </Link>
              <Link to="/member/ai-assistant">
                <Button variant="outline" size="sm">
                  <Bot className="h-4 w-4" /> Ask AI
                </Button>
              </Link>
            </>
          ) : (
            <Link to={`${basePath}/ai-assistant`}>
              <Button variant="secondary" size="sm">
                <Bot className="h-4 w-4" /> Ask AI Assistant
              </Button>
            </Link>
          )
        }
      />

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>{role === 'MAIN_PRESIDENT' ? 'Total Wings / Flats' : 'Flats & Occupancy'}</span>
            <Building2 className="h-4 w-4 text-navy-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-navy-900 dark:text-white">
            {role === 'MAIN_PRESIDENT' ? `${kpis.totalWings} Wings • ${kpis.totalFlats}` : `${kpis.occupiedFlats}/${kpis.totalFlats} Occupied`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Owners: {kpis.ownerOccupiedFlats} • Rented: {kpis.rentedFlats} • Vacant: {kpis.vacantFlats}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>{role === 'FLAT_MEMBER' ? 'My Pending Maintenance' : 'Account Balance'}</span>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {role === 'FLAT_MEMBER' ? formatINR(kpis.pendingMaintenancePaise) : formatINR(kpis.bankBalancePaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {role === 'FLAT_MEMBER'
              ? `Overdue: ${formatINR(kpis.overdueMaintenancePaise)}`
              : `Income: ${formatINR(kpis.totalIncomePaise)} • Expense: ${formatINR(kpis.totalExpensePaise)}`}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Monthly Collection ({kpis.maintenanceCollectionPercent}%)</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-navy-900 dark:text-white">
            {formatINR(kpis.monthlyCollectedPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pending: {formatINR(kpis.pendingMaintenancePaise)}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Complaints & Operations</span>
            <AlertCircle className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-navy-900 dark:text-white">
            {kpis.activeComplaints} Active
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Resolved: {kpis.resolvedComplaints} • Parking Free: {kpis.availableParkingSlots}
          </p>
        </Card>
      </div>

      {/* Secondary Stats */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-6">
        {[
          { label: 'Residents', val: kpis.totalResidents, icon: Users },
          { label: 'Owners', val: kpis.totalOwners, icon: Home },
          { label: 'Tenants', val: kpis.totalTenants, icon: Users },
          { label: 'Vehicles', val: kpis.totalVehicles, icon: Car },
          { label: 'Upcoming Events', val: kpis.upcomingEventsCount, icon: Calendar },
          { label: 'Amenity Bookings', val: kpis.amenitiesBookingsCount, icon: CheckCircle2 },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="p-3 flex items-center gap-3">
              <div className="rounded-lg bg-slate-100 dark:bg-slate-800 p-2">
                <Icon className="h-4 w-4 text-navy-700 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-lg font-bold text-navy-900 dark:text-white">{s.val}</p>
                <p className="text-[11px] text-slate-500">{s.label}</p>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Flat Member Quick Actions */}
      {role === 'FLAT_MEMBER' && (
        <Card className="p-4">
          <h2 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">Quick Member Actions</h2>
          <div className="flex flex-wrap gap-2">
            <Link to="/member/messages"><Button variant="outline" size="sm"><MessageSquare className="h-3.5 w-3.5" /> Message Presidents</Button></Link>
            <Link to="/member/expenses"><Button variant="outline" size="sm"><Wallet className="h-3.5 w-3.5" /> View Transparent Expenses</Button></Link>
            <Link to="/member/amenities"><Button variant="outline" size="sm"><Calendar className="h-3.5 w-3.5" /> Book Amenities</Button></Link>
            <Link to="/member/visitors"><Button variant="outline" size="sm"><Users className="h-3.5 w-3.5" /> Request Visitor Pass</Button></Link>
            <Link to="/member/emergency"><Button variant="danger" size="sm"><PhoneCall className="h-3.5 w-3.5" /> Emergency SOS</Button></Link>
          </div>
        </Card>
      )}

      {/* Charts Section */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">Monthly Income vs Expenses (INR)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyFinancialSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="income" name="Income (INR)" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Expense (INR)" fill="#102a43" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">Expense Category Distribution</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.expenseCategorySeries} dataKey="value" nameKey="name" outerRadius={95} label>
                  {charts.expenseCategorySeries.map((_: unknown, idx: number) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {role === 'MAIN_PRESIDENT' && charts.wingExpenseSeries?.length > 0 && (
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">Wing-Wise Expense Comparison (INR)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.wingExpenseSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="wing" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="expense" name="Expenses (INR)" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-4">Flat Occupancy Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.occupancySeries} dataKey="value" nameKey="name" outerRadius={85} label>
                  {charts.occupancySeries.map((_: unknown, idx: number) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Announcements, Events & Meetings Feeds */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">Recent Announcements</h3>
          <div className="space-y-3">
            {feeds.recentAnnouncements?.map((a: any) => (
              <div key={a._id} className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-navy-900 dark:text-white">{a.title}</p>
                  <Badge tone={a.priority === 'URGENT' ? 'red' : 'emerald'}>{a.priority}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{a.body}</p>
              </div>
            ))}
            {!feeds.recentAnnouncements?.length && <p className="text-xs text-slate-400">No announcements yet.</p>}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">Upcoming Events</h3>
          <div className="space-y-3">
            {feeds.upcomingEvents?.map((ev: any) => (
              <div key={ev._id} className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3">
                <p className="text-xs font-semibold text-navy-900 dark:text-white">{ev.title}</p>
                <p className="mt-1 text-xs text-slate-500">{formatDateIST(ev.startDate)} • {ev.venue}</p>
              </div>
            ))}
            {!feeds.upcomingEvents?.length && <p className="text-xs text-slate-400">No upcoming events.</p>}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white mb-3">Upcoming Meetings</h3>
          <div className="space-y-3">
            {feeds.upcomingMeetings?.map((m: any) => (
              <div key={m._id} className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3">
                <p className="text-xs font-semibold text-navy-900 dark:text-white">{m.title}</p>
                <p className="mt-1 text-xs text-slate-500">{formatDateIST(m.scheduledAt)} • {m.location}</p>
              </div>
            ))}
            {!feeds.upcomingMeetings?.length && <p className="text-xs text-slate-400">No upcoming meetings.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
