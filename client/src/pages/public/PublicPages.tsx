import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  FileCheck,
  Lock,
  Shield,
  Users,
  Wallet,
} from 'lucide-react';
import { Button, Card, Input, Textarea } from '../../components/ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';

function PublicNavbar() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-white font-bold">
            SF
          </div>
          <span className="font-bold text-navy-900 dark:text-white text-lg">Smart Flat Management</span>
        </Link>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <Link to="/features" className="hover:text-emerald-600">Features</Link>
          <Link to="/how-it-works" className="hover:text-emerald-600">How It Works</Link>
          <Link to="/about" className="hover:text-emerald-600">About</Link>
          <Link to="/faq" className="hover:text-emerald-600">FAQ</Link>
          <Link to="/contact" className="hover:text-emerald-600">Contact</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/register-society">
            <Button variant="outline" size="sm">Register Society</Button>
          </Link>
          <Link to="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white py-10 dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
        <p>© {new Date().getFullYear()} Smart Flat Management System. Built for transparent residential governance.</p>
        <div className="flex gap-5">
          <Link to="/privacy" className="hover:text-navy-900">Privacy Policy</Link>
          <Link to="/terms" className="hover:text-navy-900">Terms & Conditions</Link>
          <Link to="/invite-register" className="hover:text-navy-900">Accept Invite</Link>
        </div>
      </div>
    </footer>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="flex-1">
        <section className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 py-20 text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 grid gap-10 lg:grid-cols-2 items-center">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 mb-4">
                <Bot className="h-3.5 w-3.5" /> AI-Powered Society Governance
              </span>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-tight">
                Unified Digital Management for Modern Residential Societies
              </h1>
              <p className="mt-4 text-lg text-slate-300">
                Manage multiple wings, dynamic floors and flats, ledger-backed maintenance billing,
                transparent expenses, complaints, parking, amenities, and multilingual AI assistance
                in English, Gujarati, and Hindi.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/login">
                  <Button variant="secondary" size="lg">
                    Open Portal <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/register-society">
                  <Button variant="outline" size="lg" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
                    Request Society Onboarding
                  </Button>
                </Link>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { title: 'Main President Module', desc: 'Full society oversight, wing creation, high-value expense approvals, audits, and consolidated reports.', icon: Building2 },
                { title: 'Wing President Module', desc: 'Dedicated wing workspace for floors, flats, owners, tenants, work orders, and wing accounts.', icon: Users },
                { title: 'Flat Member Module', desc: 'Online maintenance payments, PDF receipts, transparent expense ledgers, complaints, and amenity booking.', icon: Wallet },
                { title: 'Multilingual AI & OCR', desc: 'Permission-scoped AI assistant, Tesseract OCR bill scanner, statistical forecasting, and smart search.', icon: Bot },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="rounded-xl border border-white/15 bg-white/10 p-5 backdrop-blur">
                    <Icon className="h-6 w-6 text-emerald-400 mb-2" />
                    <h3 className="font-semibold text-white">{item.title}</h3>
                    <p className="mt-1 text-xs text-slate-300 leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16">
          <h2 className="text-2xl font-bold text-navy-900 dark:text-white text-center mb-10">
            Designed Around Strict Financial Integrity & Role Isolation
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { icon: Shield, title: 'Strict Society & Wing Isolation', body: 'Every record is tagged with societyId, wingId, and flatId. Wing Presidents and Flat Members can never access unauthorized data.' },
              { icon: FileCheck, title: 'Ledger-Backed Accounting', body: 'Money is stored in integer paise, corrections use reversal entries instead of silent deletes, and Razorpay signatures are verified server-side.' },
              { icon: CheckCircle2, title: 'Real-Time Socket.IO & Cron', body: 'Instant updates for complaints, announcements, emergency SOS, and 1-to-1 chat, backed by scheduled reminders.' },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <Card key={f.title} className="p-6">
                  <Icon className="h-7 w-7 text-emerald-600 mb-3" />
                  <h3 className="font-semibold text-navy-900 dark:text-white">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{f.body}</p>
                </Card>
              );
            })}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

export function StaticInfoPage({ title, sections }: { title: string; sections: Array<{ heading: string; body: string }> }) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-4xl w-full px-4 py-12 space-y-6">
        <h1 className="text-3xl font-bold text-navy-900 dark:text-white">{title}</h1>
        {sections.map((s) => (
          <Card key={s.heading} className="p-6">
            <h2 className="text-lg font-semibold text-navy-900 dark:text-white">{s.heading}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{s.body}</p>
          </Card>
        ))}
      </main>
      <PublicFooter />
    </div>
  );
}

export function SocietyRegistrationPage() {
  const [form, setForm] = useState({
    societyName: '',
    registrationNumber: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    totalWings: 2,
    totalFlats: 40,
    applicantName: '',
    applicantEmail: '',
    applicantPhone: '',
    notes: '',
  });
  const [status, setStatus] = useState<{ ok?: string; err?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({});
    try {
      await api.post('/auth/society-registration-request', {
        ...form,
        totalWings: Number(form.totalWings),
        totalFlats: Number(form.totalFlats),
      });
      setStatus({ ok: 'Registration request submitted successfully. Our onboarding team will review it.' });
    } catch (err: any) {
      setStatus({ err: err.response?.data?.message || 'Submission failed' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-2xl w-full px-4 py-12">
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-navy-900 dark:text-white mb-2">Society Registration Request</h1>
          <p className="text-sm text-slate-500 mb-6">Submit your society details to provision a dedicated isolated workspace.</p>
          {status.ok && <div className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{status.ok}</div>}
          {status.err && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{status.err}</div>}
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <Input placeholder="Society Name" value={form.societyName} onChange={(e) => setForm({ ...form, societyName: e.target.value })} required />
            <Input placeholder="Registration Number" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} />
            <Input className="sm:col-span-2" placeholder="Street Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
            <Input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required />
            <Input placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} required />
            <Input placeholder="Pincode" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} required />
            <Input type="number" placeholder="Total Wings" value={form.totalWings} onChange={(e) => setForm({ ...form, totalWings: Number(e.target.value) })} required />
            <Input type="number" placeholder="Total Flats" value={form.totalFlats} onChange={(e) => setForm({ ...form, totalFlats: Number(e.target.value) })} required />
            <Input placeholder="Applicant Full Name" value={form.applicantName} onChange={(e) => setForm({ ...form, applicantName: e.target.value })} required />
            <Input type="email" placeholder="Applicant Email" value={form.applicantEmail} onChange={(e) => setForm({ ...form, applicantEmail: e.target.value })} required />
            <Input placeholder="Applicant Phone" value={form.applicantPhone} onChange={(e) => setForm({ ...form, applicantPhone: e.target.value })} required />
            <Textarea className="sm:col-span-2" placeholder="Additional notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <Button type="submit" className="sm:col-span-2">Submit Request</Button>
          </form>
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const m = await login(email, password);
      if (m?.role === 'MAIN_PRESIDENT') navigate('/main-president');
      else if (m?.role === 'WING_PRESIDENT') navigate('/wing-president');
      else navigate('/member');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <div className="flex items-center gap-2 text-navy-900 dark:text-white mb-1">
            <Lock className="h-5 w-5 text-emerald-600" />
            <h1 className="text-2xl font-bold">Sign In</h1>
          </div>
          <p className="text-sm text-slate-500 mb-6">Access your Main President, Wing President, or Flat Member portal.</p>
          {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Email Address</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@society.com" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Password</label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
            </div>
            <div className="flex items-center justify-between text-xs">
              <Link to="/forgot-password" className="text-emerald-600 hover:underline">Forgot password?</Link>
              <Link to="/invite-register" className="text-navy-700 hover:underline">Have an invitation token?</Link>
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}

export function InviteRegisterPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    invitationToken: params.get('token') || '',
    fullName: '',
    phone: '',
    password: '',
  });
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg({});
    try {
      await api.post('/auth/register-invite', form);
      setMsg({ ok: 'Account activated! You may now sign in.' });
    } catch (err: any) {
      setMsg({ err: err.response?.data?.message || 'Registration failed' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-navy-900 dark:text-white mb-2">Accept Member Invitation</h1>
          <p className="text-sm text-slate-500 mb-5">Enter the invitation token issued by your society president.</p>
          {msg.ok && <div className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg.ok}</div>}
          {msg.err && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{msg.err}</div>}
          <form onSubmit={submit} className="space-y-4">
            <Input placeholder="Invitation Token" value={form.invitationToken} onChange={(e) => setForm({ ...form, invitationToken: e.target.value })} required />
            <Input placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            <Input placeholder="Mobile Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
            <Input type="password" placeholder="Password (min 8 chars, 1 uppercase, 1 number)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            <Button type="submit" className="w-full">Activate Membership</Button>
          </form>
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/auth/forgot-password', { email });
    setDone(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-navy-900 dark:text-white mb-2">Forgot Password</h1>
          {done ? (
            <p className="text-sm text-emerald-700">If an account matches that email, password reset instructions have been processed.</p>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <Input type="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <Button type="submit" className="w-full">Request Reset</Button>
            </form>
          )}
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      setMsg('Password reset successful. You can now sign in.');
    } catch (err: any) {
      setMsg(err.response?.data?.message || 'Reset failed');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <PublicNavbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-navy-900 dark:text-white mb-4">Reset Password</h1>
          {msg && <p className="mb-3 text-sm text-emerald-700">{msg}</p>}
          <form onSubmit={submit} className="space-y-4">
            <Input placeholder="Reset Token" value={token} onChange={(e) => setToken(e.target.value)} required />
            <Input type="password" placeholder="New Password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            <Button type="submit" className="w-full">Reset Password</Button>
          </form>
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-center">
      <h1 className="text-5xl font-bold text-navy-900 dark:text-white">404</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">The requested page was not found.</p>
      <Link to="/" className="mt-6">
        <Button>Return Home</Button>
      </Link>
    </div>
  );
}
