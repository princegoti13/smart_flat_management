import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Mic, PhoneCall, Send, Sparkles } from 'lucide-react';
import { Badge, Button, Card, Input, Select, Textarea } from '../../components/ui/Primitives';
import { LoadingSkeleton, PageHeader } from '../../components/ui/States';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { formatINR, formatIST } from '../../lib/utils';

// 1. PARKING & VEHICLES PAGE
export function ParkingPage() {
  const qc = useQueryClient();
  const { data: slots = [], isLoading } = useQuery({ queryKey: ['parking-slots'], queryFn: async () => (await api.get('/parking/slots')).data.data });
  const { data: vehicles = [] } = useQuery({ queryKey: ['vehicles'], queryFn: async () => (await api.get('/vehicles')).data.data });
  const [vehForm, setVehForm] = useState({ registrationNumber: '', vehicleType: 'FOUR_WHEELER', makeModel: '' });

  const addVeh = useMutation({
    mutationFn: async () => (await api.post('/vehicles', vehForm)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vehicles'] });
      setVehForm({ registrationNumber: '', vehicleType: 'FOUR_WHEELER', makeModel: '' });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Parking & Vehicle Management" subtitle="Interactive parking slot map, vehicle registration, and visitor parking passes." />
      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3">Register Vehicle</h3>
        <form onSubmit={(e) => { e.preventDefault(); addVeh.mutate(); }} className="grid gap-3 sm:grid-cols-4">
          <Input placeholder="Reg # (e.g. GJ01AB1234)" value={vehForm.registrationNumber} onChange={(e) => setVehForm({ ...vehForm, registrationNumber: e.target.value })} required />
          <Select value={vehForm.vehicleType} onChange={(e) => setVehForm({ ...vehForm, vehicleType: e.target.value })}>
            <option value="FOUR_WHEELER">Four Wheeler</option>
            <option value="TWO_WHEELER">Two Wheeler</option>
            <option value="EV">Electric Vehicle (EV)</option>
          </Select>
          <Input placeholder="Make & Model" value={vehForm.makeModel} onChange={(e) => setVehForm({ ...vehForm, makeModel: e.target.value })} required />
          <Button type="submit">Register Vehicle</Button>
        </form>
      </Card>

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-6">
        {slots.map((s: any) => (
          <Card key={s._id} className="p-3">
            <div className="flex justify-between items-center">
              <span className="font-bold text-sm">{s.slotNumber}</span>
              <Badge tone={s.status === 'AVAILABLE' ? 'emerald' : 'navy'}>{s.status}</Badge>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">{s.slotType} • {s.zone}</p>
            {s.assignedFlatId && <p className="text-xs font-medium mt-1">Flat {s.assignedFlatId.flatNumber}</p>}
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3">Registered Vehicles ({vehicles.length})</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          {vehicles.map((v: any) => (
            <div key={v._id} className="rounded-lg border p-3 text-xs">
              <p className="font-bold">{v.registrationNumber}</p>
              <p className="text-slate-500">{v.makeModel} ({v.vehicleType})</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// 2. AMENITIES BOOKING PAGE
export function AmenitiesPage() {
  const qc = useQueryClient();
  const { data: amenities = [], isLoading } = useQuery({ queryKey: ['amenities'], queryFn: async () => (await api.get('/amenities')).data.data });
  const { data: bookings = [] } = useQuery({ queryKey: ['amenity-bookings'], queryFn: async () => (await api.get('/bookings')).data.data });

  const [form, setForm] = useState({ amenityId: '', bookingDate: new Date().toISOString().slice(0, 10), slotKey: '18:00-20:00', guestsCount: 10 });
  const [err, setErr] = useState('');

  const bookMut = useMutation({
    mutationFn: async () => (await api.post('/bookings', { ...form, guestsCount: Number(form.guestsCount) })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['amenity-bookings'] });
      setErr('');
    },
    onError: (e: any) => setErr(e.response?.data?.message || 'Booking conflict or error'),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Amenities Booking" subtitle="Reserve society clubhouse, gym, and common halls with atomic double-booking protection." />
      {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); bookMut.mutate(); }} className="grid gap-3 sm:grid-cols-5">
          <Select value={form.amenityId} onChange={(e) => setForm({ ...form, amenityId: e.target.value })} required>
            <option value="">Select Amenity</option>
            {amenities.map((a: any) => <option key={a._id} value={a._id}>{a.name} ({formatINR(a.hourlyChargePaise)})</option>)}
          </Select>
          <Input type="date" value={form.bookingDate} onChange={(e) => setForm({ ...form, bookingDate: e.target.value })} required />
          <Select value={form.slotKey} onChange={(e) => setForm({ ...form, slotKey: e.target.value })}>
            <option value="08:00-10:00">08:00 - 10:00</option>
            <option value="10:00-12:00">10:00 - 12:00</option>
            <option value="16:00-18:00">16:00 - 18:00</option>
            <option value="18:00-20:00">18:00 - 20:00</option>
            <option value="20:00-22:00">20:00 - 22:00</option>
          </Select>
          <Input type="number" placeholder="Guests" value={form.guestsCount} onChange={(e) => setForm({ ...form, guestsCount: Number(e.target.value) })} />
          <Button type="submit" disabled={bookMut.isPending}>Book Slot</Button>
        </form>
      </Card>

      <Card className="p-5 space-y-3">
        <h3 className="text-sm font-semibold">My / Active Bookings</h3>
        {bookings.map((b: any) => (
          <div key={b._id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
            <div>
              <p className="font-semibold">{b.amenityId?.name} • {b.bookingDate} ({b.slotKey})</p>
              <p className="text-xs text-slate-500">Code: {b.confirmationCode} • Guests: {b.guestsCount}</p>
            </div>
            <Badge tone={b.status === 'CONFIRMED' ? 'emerald' : 'slate'}>{b.status}</Badge>
          </div>
        ))}
      </Card>
    </div>
  );
}

// 3. VISITORS & QR PASSES PAGE
export function VisitorsPage() {
  const { activeMembership } = useAuth();
  const isAdmin = activeMembership?.role !== 'FLAT_MEMBER';
  const qc = useQueryClient();
  const { data: visitors = [], isLoading } = useQuery({ queryKey: ['visitors'], queryFn: async () => (await api.get('/visitors')).data.data });

  const [form, setForm] = useState({ visitorName: '', phone: '', purpose: 'Family Visit', expectedArrival: new Date().toISOString().slice(0, 16) });
  const [qrResult, setQrResult] = useState<string | null>(null);
  const [verifyToken, setVerifyToken] = useState('');

  const createMut = useMutation({
    mutationFn: async () => (await api.post('/visitors', form)).data.data,
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['visitors'] });
      setQrResult(d.qrDataUrl);
      setForm({ ...form, visitorName: '', phone: '' });
    },
  });

  const verifyMut = useMutation({
    mutationFn: async () => (await api.post('/visitors/verify-qr', { qrToken: verifyToken, action: 'CHECK_IN' })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['visitors'] });
      setVerifyToken('');
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Visitor Management & QR Passes" subtitle="Generate temporary visitor QR passes and verify gate check-ins." />
      {activeMembership?.flatId && (
        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold">Generate Visitor QR Pass</h3>
          <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid gap-3 sm:grid-cols-4">
            <Input placeholder="Visitor Name" value={form.visitorName} onChange={(e) => setForm({ ...form, visitorName: e.target.value })} required />
            <Input placeholder="Mobile (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder="Purpose" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} required />
            <Button type="submit">Generate Pass</Button>
          </form>
          {qrResult && <img src={qrResult} alt="Visitor QR Pass" className="h-36 w-36 rounded-lg border p-2 bg-white" />}
        </Card>
      )}

      {isAdmin && (
        <Card className="p-4 flex gap-3 items-center">
          <Input className="max-w-sm" placeholder="Enter Visitor QR Token to Verify Check-In" value={verifyToken} onChange={(e) => setVerifyToken(e.target.value)} />
          <Button onClick={() => verifyMut.mutate()} disabled={!verifyToken}>Verify & Check-In</Button>
        </Card>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
            <tr><th className="p-3">Visitor</th><th className="p-3">Purpose</th><th className="p-3">Token</th><th className="p-3">Status</th><th className="p-3">Expires</th></tr>
          </thead>
          <tbody className="divide-y">
            {visitors.map((v: any) => (
              <tr key={v._id}>
                <td className="p-3 font-medium">{v.visitorName}</td>
                <td className="p-3">{v.purpose}</td>
                <td className="p-3 font-mono text-xs">{v.qrToken}</td>
                <td className="p-3"><Badge tone={v.passStatus === 'CHECKED_IN' ? 'emerald' : v.passStatus === 'EXPIRED' ? 'red' : 'navy'}>{v.passStatus}</Badge></td>
                <td className="p-3 text-xs">{formatIST(v.expiresAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// 4. REAL-TIME MESSAGES PAGE
export function MessagesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: directory = [] } = useQuery({ queryKey: ['user-directory'], queryFn: async () => (await api.get('/users/directory')).data.data });
  const { data: convos = [] } = useQuery({ queryKey: ['conversations'], queryFn: async () => (await api.get('/conversations')).data.data });
  const [activeId, setActiveId] = useState<string>('');
  const { data: messages = [] } = useQuery({
    queryKey: ['messages', activeId],
    enabled: Boolean(activeId),
    queryFn: async () => (await api.get(`/messages/${activeId}`)).data.data,
  });
  const [text, setText] = useState('');

  useEffect(() => {
    const sock = getSocket();
    if (!sock || !activeId) return;
    sock.emit('join:conversation', activeId);
    const onNew = () => qc.invalidateQueries({ queryKey: ['messages', activeId] });
    sock.on('message:new', onNew);
    return () => {
      sock.off('message:new', onNew);
      sock.emit('leave:conversation', activeId);
    };
  }, [activeId, qc]);

  const startConvo = useMutation({
    mutationFn: async (recipientUserId: string) => (await api.post('/conversations', { recipientUserId })).data.data,
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ['conversations'] });
      setActiveId(c._id);
    },
  });

  const sendMut = useMutation({
    mutationFn: async () => (await api.post(`/messages/${activeId}`, { text })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['messages', activeId] });
      setText('');
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Direct Messaging" subtitle="Authenticated real-time Socket.IO chat with society & wing administrators." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 space-y-3">
          <Select onChange={(e) => { if (e.target.value) startConvo.mutate(e.target.value); }} defaultValue="">
            <option value="">+ Start New Chat...</option>
            {directory.map((m: any) => (
              <option key={m._id} value={m.userId?._id}>{m.userId?.fullName} ({m.role})</option>
            ))}
          </Select>
          <div className="space-y-2">
            {convos.map((c: any) => (
              <button
                key={c._id}
                onClick={() => setActiveId(c._id)}
                className={`w-full text-left rounded-lg p-2.5 text-sm border ${activeId === c._id ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-800'}`}
              >
                <p className="font-semibold">{c.participantIds?.map((p: any) => p.fullName).join(', ')}</p>
                <p className="text-xs text-slate-500 truncate">{c.lastMessagePreview || 'No messages yet'}</p>
              </button>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2 p-4 flex flex-col h-[460px]">
          <div className="flex-1 overflow-y-auto space-y-2 mb-3">
            {!activeId ? (
              <p className="text-sm text-slate-400 text-center mt-20">Select or start a conversation to begin chatting.</p>
            ) : (
              messages.map((m: any) => {
                const mine = m.senderId?._id === (user?._id || user?.id);
                return (
                  <div key={m._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-xl px-3 py-2 text-sm ${mine ? 'bg-navy-900 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                      <p className="text-[10px] opacity-70">{m.senderId?.fullName}</p>
                      <p>{m.text}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {activeId && (
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) sendMut.mutate(); }} className="flex gap-2">
              <Input placeholder="Type a message..." value={text} onChange={(e) => setText(e.target.value)} />
              <Button type="submit"><Send className="h-4 w-4" /></Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

// 5. AI SOCIETY ASSISTANT PAGE (Multilingual + Voice Fallback)
export function AiAssistantPage() {
  const { i18n } = useTranslationWrapper();
  const [question, setQuestion] = useState('');
  const [lang, setLang] = useState<'en' | 'gu' | 'hi'>((i18n.language as any) || 'en');
  const [history, setHistory] = useState<Array<{ q: string; a: string; provider: string }>>([]);

  const askMut = useMutation({
    mutationFn: async (qText: string) => (await api.post('/ai/assistant', { question: qText, language: lang })).data.data,
    onSuccess: (res, qText) => {
      setHistory((prev) => [...prev, { q: qText, a: res.data.answer, provider: res.provider }]);
      setQuestion('');
    },
  });

  const startVoice = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = lang === 'gu' ? 'gu-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.onresult = (ev: any) => {
      const transcript = ev.results?.[0]?.[0]?.transcript;
      if (transcript) setQuestion(transcript);
    };
    rec.start();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Society Assistant"
        subtitle="Permission-scoped multilingual assistant (English, Gujarati, Hindi) backed by validated database queries."
      />
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            'How much maintenance is pending?',
            'Show this month expenses',
            'What is the status of my complaints?',
            'When is the next meeting?',
          ].map((preset) => (
            <Button key={preset} size="sm" variant="outline" onClick={() => askMut.mutate(preset)}>
              {preset}
            </Button>
          ))}
        </div>

        <div className="space-y-3 max-h-96 overflow-y-auto">
          {history.map((item, idx) => (
            <div key={idx} className="space-y-2">
              <div className="rounded-lg bg-navy-900 text-white p-3 text-sm ml-auto max-w-xl">{item.q}</div>
              <div className="rounded-lg bg-slate-100 dark:bg-slate-800 p-3 text-sm max-w-2xl whitespace-pre-line">
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-semibold mb-1">
                  <Bot className="h-3.5 w-3.5" /> Provider: {item.provider}
                </div>
                {item.a}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); if (question.trim()) askMut.mutate(question); }} className="flex flex-wrap gap-2">
          <Select className="w-32" value={lang} onChange={(e) => setLang(e.target.value as any)}>
            <option value="en">English</option>
            <option value="gu">ગુજરાતી</option>
            <option value="hi">हिन्दी</option>
          </Select>
          <Input className="flex-1" placeholder="Ask about maintenance, expenses, complaints, parking, events..." value={question} onChange={(e) => setQuestion(e.target.value)} />
          <Button type="button" variant="outline" onClick={startVoice} title="Voice Input (browser speech API)"><Mic className="h-4 w-4" /></Button>
          <Button type="submit" disabled={askMut.isPending}>{askMut.isPending ? 'Thinking...' : 'Ask AI'}</Button>
        </form>
      </Card>
    </div>
  );
}

function useTranslationWrapper() {
  return { i18n: { language: 'en' } };
}

// 6. AI ANALYTICS (Expense Anomaly, Budget Forecasting, Predictive Maintenance)
export function AiAnalyticsPage() {
  const { data: expAnalysis, isLoading } = useQuery({ queryKey: ['ai-exp'], queryFn: async () => (await api.get('/ai/expense-analysis')).data.data });
  const { data: forecast } = useQuery({ queryKey: ['ai-forecast'], queryFn: async () => (await api.get('/ai/budget-forecast')).data.data });
  const { data: predMaint } = useQuery({ queryKey: ['ai-maint'], queryFn: async () => (await api.get('/ai/predictive-maintenance')).data.data });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="AI Financial & Predictive Maintenance Analytics" subtitle="Statistical forecasting, expense variance analysis, and preventive asset checks." />

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5 space-y-3">
          <h3 className="font-bold flex items-center gap-2 text-navy-900 dark:text-white"><Sparkles className="h-4 w-4 text-emerald-600" /> Expense Variance Analysis</h3>
          <p className="text-xs text-slate-500">
            Current Month: <b>{formatINR(expAnalysis?.factualMetrics?.currentMonthTotalPaise)}</b> • Previous Month: <b>{formatINR(expAnalysis?.factualMetrics?.previousMonthTotalPaise)}</b>
          </p>
          <ul className="list-disc pl-5 text-sm space-y-1">
            {expAnalysis?.interpretations?.map((obs: string, i: number) => <li key={i}>{obs}</li>)}
          </ul>
          <p className="text-[11px] text-slate-400">{expAnalysis?.disclaimer}</p>
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="font-bold text-navy-900 dark:text-white">Statistical Budget Forecast</h3>
          {forecast?.insufficientData ? (
            <p className="text-sm text-amber-700">{forecast.message}</p>
          ) : (
            <div className="space-y-2 text-sm">
              <p>Next Month Estimate: <b className="text-emerald-600">{formatINR(forecast?.nextMonthForecastPaise)}</b></p>
              <p className="text-xs text-slate-500">
                Confidence Range: {formatINR(forecast?.confidenceBandPaise?.low)} – {formatINR(forecast?.confidenceBandPaise?.high)}
              </p>
              <p className="text-xs text-slate-500">Projected Annual: {formatINR(forecast?.projectedAnnualPaise)}</p>
              <ul className="list-disc pl-5 text-xs text-slate-500">
                {forecast?.assumptions?.map((a: string, i: number) => <li key={i}>{a}</li>)}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <Card className="p-5 space-y-3">
        <h3 className="font-bold text-navy-900 dark:text-white">Preventive Asset Maintenance Recommendations</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {predMaint?.recommendations?.map((r: any) => (
            <div key={r.assetId} className="rounded-lg border p-3 text-sm">
              <div className="flex justify-between">
                <b>{r.assetName} ({r.assetType})</b>
                <Badge tone={r.urgency === 'HIGH' ? 'red' : r.urgency === 'MEDIUM' ? 'amber' : 'emerald'}>{r.urgency}</Badge>
              </div>
              <p className="text-xs text-slate-500 mt-1">{r.recommendations.join(' • ')}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// 7. AUDIT LOGS PAGE
export function AuditLogsPage() {
  const { data: logs = [], isLoading } = useQuery({ queryKey: ['audit-logs'], queryFn: async () => (await api.get('/audit-logs')).data.data });
  if (isLoading) return <LoadingSkeleton />;
  return (
    <div className="space-y-6">
      <PageHeader title="System Audit Logs" subtitle="Immutable log of authentication, financial approvals, transfers, and administrative changes." />
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
            <tr><th className="p-3">Time (IST)</th><th className="p-3">User</th><th className="p-3">Action</th><th className="p-3">Resource</th></tr>
          </thead>
          <tbody className="divide-y">
            {logs.map((l: any) => (
              <tr key={l._id}>
                <td className="p-3 text-xs">{formatIST(l.createdAt)}</td>
                <td className="p-3">{l.userId?.fullName || 'System'}</td>
                <td className="p-3"><Badge tone="navy">{l.action}</Badge></td>
                <td className="p-3 text-xs">{l.resourceType} {l.resourceId ? `(${l.resourceId})` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// 8. SETTINGS & PROFILE PAGE
export function SettingsPage() {
  const { user, refreshMe } = useAuth();
  const [form, setForm] = useState({ fullName: user?.fullName || '', phone: user?.phone || '', language: user?.language || 'en' });
  const [msg, setMsg] = useState('');

  const saveMut = useMutation({
    mutationFn: async () => (await api.put('/users/me', form)).data,
    onSuccess: async () => {
      await refreshMe();
      setMsg('Profile & language preferences saved.');
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Profile & Language Settings" subtitle="Update your contact details and preferred UI language (English, Gujarati, Hindi)." />
      {msg && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</div>}
      <Card className="p-6 max-w-xl">
        <form onSubmit={(e) => { e.preventDefault(); saveMut.mutate(); }} className="space-y-4">
          <Input placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          <Select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as any })}>
            <option value="en">English</option>
            <option value="gu">ગુજરાતી (Gujarati)</option>
            <option value="hi">हिन्दी (Hindi)</option>
          </Select>
          <Button type="submit" disabled={saveMut.isPending}>Save Settings</Button>
        </form>
      </Card>
    </div>
  );
}

// 9. EMERGENCY ASSISTANCE PAGE
export function EmergencyPage() {
  const { data: society } = useQuery({ queryKey: ['society-current'], queryFn: async () => (await api.get('/societies/current')).data.data });
  const [emergencyType, setEmergencyType] = useState('Lift Stuck');
  const [details, setDetails] = useState('');
  const [result, setResult] = useState<any>(null);

  const sosMut = useMutation({
    mutationFn: async () => (await api.post('/messages/emergency-sos', { emergencyType, details })).data.data,
    onSuccess: (d) => {
      setResult(d);
      setDetails('');
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Emergency SOS & Contacts" subtitle="Immediate internal society alert dispatch and emergency helplines." />
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <b>Important Disclaimer:</b> This application dispatches alerts to society administrators through configured internal channels only and does <b>NOT</b> replace official emergency services (Dial <b>112</b>, Police <b>100</b>, Fire <b>101</b>, Ambulance <b>108</b>).
      </div>

      <Card className="p-5 space-y-4">
        <h3 className="font-bold text-red-700 flex items-center gap-2"><PhoneCall className="h-4 w-4" /> Trigger Society Emergency Alert</h3>
        {result && (
          <div className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">
            Alert dispatched to {result.dispatchedCount} administrator(s). Channels: In-App ({result.channels?.inApp}), Email ({result.channels?.email}), WhatsApp ({result.channels?.whatsapp}).
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); sosMut.mutate(); }} className="space-y-3">
          <Select value={emergencyType} onChange={(e) => setEmergencyType(e.target.value)}>
            <option value="Lift Stuck">Lift Stuck / Failure</option>
            <option value="Medical Emergency">Medical Emergency</option>
            <option value="Fire / Smoke">Fire / Smoke</option>
            <option value="Security Intrusion">Security Intrusion</option>
            <option value="Water / Electrical Hazard">Water / Electrical Hazard</option>
          </Select>
          <Textarea placeholder="Describe location (wing/flat) and situation..." value={details} onChange={(e) => setDetails(e.target.value)} required />
          <Button type="submit" variant="danger" disabled={sosMut.isPending}>Send Emergency SOS</Button>
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {(society?.emergencyContacts || []).map((c: any, idx: number) => (
          <Card key={idx} className="p-4 flex items-center justify-between">
            <div>
              <p className="font-semibold text-sm">{c.label}</p>
              <p className="text-xs text-slate-500">{c.category}</p>
            </div>
            <a href={`tel:${c.phone}`} className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-medium text-white">
              {c.phone}
            </a>
          </Card>
        ))}
      </div>
    </div>
  );
}
