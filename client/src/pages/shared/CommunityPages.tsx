import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles, Upload } from 'lucide-react';
import { Badge, Button, Card, Input, Select, Textarea } from '../../components/ui/Primitives';
import { LoadingSkeleton, PageHeader } from '../../components/ui/States';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { formatDateIST } from '../../lib/utils';

// 1. EVENTS PAGE
export function EventsPage() {
  const { activeMembership } = useAuth();
  const isAdmin = activeMembership?.role !== 'FLAT_MEMBER';
  const qc = useQueryClient();

  const { data: events = [], isLoading } = useQuery({ queryKey: ['events'], queryFn: async () => (await api.get('/events')).data.data });
  const [form, setForm] = useState({ title: '', description: '', venue: '', startDate: '', endDate: '', budgetRupees: '25000' });
  const [plan, setPlan] = useState<any>(null);

  const createMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/events', {
          title: form.title,
          description: form.description,
          venue: form.venue,
          startDate: form.startDate,
          endDate: form.endDate || form.startDate,
          budgetPaise: Math.round(Number(form.budgetRupees) * 100),
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['events'] });
      setForm({ title: '', description: '', venue: '', startDate: '', endDate: '', budgetRupees: '25000' });
    },
  });

  const regMut = useMutation({
    mutationFn: async (id: string) => (await api.post(`/events/${id}/register`, { guestsCount: 1 })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });

  const planMut = useMutation({
    mutationFn: async () =>
      (await api.post('/ai/event-planner', { title: form.title || 'Community Event', estimatedGuests: 100, budgetINR: Number(form.budgetRupees) || 25000 })).data.data,
    onSuccess: (d) => setPlan(d),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Society & Wing Events" subtitle="Create community events, generate AI schedules & budgets, and collect registrations." />
      {isAdmin && (
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Create Event</h3>
            <Button size="sm" variant="outline" onClick={() => planMut.mutate()}><Sparkles className="h-3.5 w-3.5 text-emerald-600" /> AI Event Planner</Button>
          </div>
          {plan && (
            <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs space-y-1">
              <p className="font-semibold">AI Suggested Checklist: {plan.checklist?.join(' • ')}</p>
              <p>Budget Split: {plan.budgetBreakdown?.map((b: any) => `${b.item}: ₹${b.amountINR}`).join(' | ')}</p>
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid gap-3 sm:grid-cols-4">
            <Input placeholder="Event Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            <Input placeholder="Venue" value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} required />
            <Input type="datetime-local" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
            <Input type="number" placeholder="Budget (INR)" value={form.budgetRupees} onChange={(e) => setForm({ ...form, budgetRupees: e.target.value })} />
            <Textarea className="sm:col-span-4" placeholder="Event description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
            <Button type="submit">Publish Event</Button>
          </form>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {events.map((ev: any) => (
          <Card key={ev._id} className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-navy-900 dark:text-white">{ev.title}</h4>
              <Badge tone="emerald">{ev.scope}</Badge>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>
            <p className="text-xs text-slate-500">{formatDateIST(ev.startDate)} • {ev.venue} • Registrations: {ev.registrations?.length || 0}</p>
            <Button size="sm" variant="outline" onClick={() => regMut.mutate(ev._id)}>RSVP / Register</Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

// 2. MEETINGS & AI SUMMARY PAGE
export function MeetingsPage() {
  const { activeMembership } = useAuth();
  const isAdmin = activeMembership?.role !== 'FLAT_MEMBER';
  const qc = useQueryClient();
  const { data: meetings = [], isLoading } = useQuery({ queryKey: ['meetings'], queryFn: async () => (await api.get('/meetings')).data.data });

  const [form, setForm] = useState({ title: '', location: '', scheduledAt: '', onlineMeetingLink: '', agendaText: '' });
  const [notesInput, setNotesInput] = useState('');
  const [summaryPreview, setSummaryPreview] = useState<any>(null);

  const addMut = useMutation({
    mutationFn: async () =>
      (await api.post('/meetings', { ...form, agenda: form.agendaText.split('\n').filter(Boolean) })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['meetings'] });
      setForm({ title: '', location: '', scheduledAt: '', onlineMeetingLink: '', agendaText: '' });
    },
  });

  const summarizeMut = useMutation({
    mutationFn: async () => (await api.post('/ai/meeting-summary', { notesText: notesInput })).data.data,
    onSuccess: (d) => setSummaryPreview(d),
  });

  const saveMinutesMut = useMutation({
    mutationFn: async (meetingId: string) =>
      (
        await api.patch(`/meetings/${meetingId}/minutes`, {
          minutesText: notesInput,
          aiSummary: summaryPreview?.summary,
          decisions: summaryPreview?.decisions || [],
          minutesPublished: true,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['meetings'] });
      setNotesInput('');
      setSummaryPreview(null);
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Meetings & AI Minutes" subtitle="Schedule meetings, record decisions, and generate AI summaries from meeting notes." />
      {isAdmin && (
        <Card className="p-5">
          <h3 className="text-sm font-semibold mb-3">Schedule Meeting</h3>
          <form onSubmit={(e) => { e.preventDefault(); addMut.mutate(); }} className="grid gap-3 sm:grid-cols-4">
            <Input placeholder="Meeting Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            <Input placeholder="Location / Hall" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required />
            <Input type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} required />
            <Input placeholder="Online Link (optional)" value={form.onlineMeetingLink} onChange={(e) => setForm({ ...form, onlineMeetingLink: e.target.value })} />
            <Textarea className="sm:col-span-4" placeholder="Agenda items (one per line)" value={form.agendaText} onChange={(e) => setForm({ ...form, agendaText: e.target.value })} />
            <Button type="submit">Schedule Meeting</Button>
          </form>
        </Card>
      )}

      {isAdmin && meetings.length > 0 && (
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">AI Meeting Summary Generator</h3>
            <Button size="sm" variant="outline" onClick={() => summarizeMut.mutate()} disabled={notesInput.length < 10}>
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" /> Extract Summary & Action Items
            </Button>
          </div>
          <Textarea rows={3} placeholder="Paste meeting notes or consented transcript here..." value={notesInput} onChange={(e) => setNotesInput(e.target.value)} />
          {summaryPreview && (
            <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs space-y-1">
              <p><b>Summary:</b> {summaryPreview.summary}</p>
              <p><b>Decisions:</b> {summaryPreview.decisions?.join('; ')}</p>
              <Button size="sm" variant="secondary" className="mt-2" onClick={() => saveMinutesMut.mutate(meetings[0]._id)}>
                Approve & Publish to Latest Meeting
              </Button>
            </div>
          )}
        </Card>
      )}

      <div className="space-y-3">
        {meetings.map((m: any) => (
          <Card key={m._id} className="p-4">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-navy-900 dark:text-white">{m.title}</h4>
              <Badge tone="navy">{m.status}</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1">{formatDateIST(m.scheduledAt)} • {m.location}</p>
            {m.aiSummary && <p className="mt-2 text-xs bg-slate-50 dark:bg-slate-800 p-2 rounded">{m.aiSummary}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}

// 3. VOTING & POLLS PAGE
export function VotingPage() {
  const { activeMembership } = useAuth();
  const isAdmin = activeMembership?.role !== 'FLAT_MEMBER';
  const qc = useQueryClient();

  const { data: polls = [], isLoading } = useQuery({ queryKey: ['polls'], queryFn: async () => (await api.get('/polls')).data.data });
  const [form, setForm] = useState({ title: '', description: '', optionsText: 'Approve\nDefer\nReject', pollKind: 'INFORMAL_POLL', endDate: '2026-12-31' });
  const [err, setErr] = useState('');

  const createMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/polls', {
          title: form.title,
          description: form.description,
          pollKind: form.pollKind,
          options: form.optionsText.split('\n').map((s) => s.trim()).filter(Boolean),
          endDate: form.endDate,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['polls'] });
      setForm({ title: '', description: '', optionsText: 'Approve\nDefer\nReject', pollKind: 'INFORMAL_POLL', endDate: '2026-12-31' });
    },
  });

  const voteMut = useMutation({
    mutationFn: async ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      (await api.post(`/polls/${pollId}/vote`, { optionId })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['polls'] });
      setErr('');
    },
    onError: (e: any) => setErr(e.response?.data?.message || 'Vote rejected'),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Digital Voting & Polls" subtitle="Participate in society resolutions and informal polls with one-vote-per-flat enforcement." />
      {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}

      {isAdmin && (
        <Card className="p-5">
          <h3 className="text-sm font-semibold mb-3">Create Poll / Resolution</h3>
          <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid gap-3 sm:grid-cols-3">
            <Input placeholder="Proposal Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            <Select value={form.pollKind} onChange={(e) => setForm({ ...form, pollKind: e.target.value })}>
              <option value="INFORMAL_POLL">Informal Poll</option>
              <option value="FORMAL_RESOLUTION">Formal Resolution</option>
            </Select>
            <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required />
            <Textarea className="sm:col-span-2" placeholder="Proposal description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
            <Textarea placeholder="Options (one per line)" value={form.optionsText} onChange={(e) => setForm({ ...form, optionsText: e.target.value })} required />
            <Button type="submit">Launch Poll</Button>
          </form>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {polls.map((p: any) => (
          <Card key={p._id} className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-navy-900 dark:text-white">{p.title}</h4>
              <Badge tone={p.pollKind === 'FORMAL_RESOLUTION' ? 'navy' : 'slate'}>
                {p.pollKind === 'FORMAL_RESOLUTION' ? 'Binding Resolution' : 'Informal Poll'}
              </Badge>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{p.description}</p>
            <div className="space-y-2">
              {p.results?.map((opt: any) => (
                <div key={opt.id} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                  <span>{opt.label} ({opt.votes} votes)</span>
                  <Button
                    size="sm"
                    variant={p.hasVoted ? 'outline' : 'secondary'}
                    disabled={p.hasVoted || voteMut.isPending}
                    onClick={() => voteMut.mutate({ pollId: p._id, optionId: opt.id })}
                  >
                    {p.hasVoted ? 'Voted' : 'Vote'}
                  </Button>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">Total votes: {p.totalVotes} • Closes: {formatDateIST(p.endDate)}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

// 4. ANNOUNCEMENTS & AI NOTICE GENERATOR PAGE
export function AnnouncementsPage() {
  const { activeMembership } = useAuth();
  const isAdmin = activeMembership?.role !== 'FLAT_MEMBER';
  const qc = useQueryClient();

  const { data: notices = [], isLoading } = useQuery({ queryKey: ['announcements'], queryFn: async () => (await api.get('/announcements')).data.data });
  const [instruction, setInstruction] = useState('');
  const [form, setForm] = useState({ title: '', body: '', priority: 'NORMAL', translations: undefined as any });

  const aiGenMut = useMutation({
    mutationFn: async () => (await api.post('/ai/notice-generator', { instruction, noticeType: 'Society Notice' })).data.data,
    onSuccess: (d) => {
      setForm({
        title: d.translations?.en?.title || 'Notice',
        body: d.translations?.en?.body || instruction,
        priority: 'HIGH',
        translations: d.translations,
      });
    },
  });

  const publishMut = useMutation({
    mutationFn: async () => (await api.post('/announcements', form)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      setForm({ title: '', body: '', priority: 'NORMAL', translations: undefined });
      setInstruction('');
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Announcements & Notices" subtitle="Targeted English, Gujarati, and Hindi notices with AI notice drafting." />
      {isAdmin && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input
              className="flex-1"
              placeholder="Instruction for AI Notice Generator (e.g. Tomorrow water supply unavailable 10 AM - 12 PM)"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
            />
            <Button type="button" variant="outline" onClick={() => aiGenMut.mutate()} disabled={instruction.length < 4}>
              <Sparkles className="h-4 w-4 text-emerald-600" /> Draft EN/GU/HI Notice
            </Button>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); publishMut.mutate(); }} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Notice Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="NORMAL">Normal Priority</option>
                <option value="HIGH">High Priority</option>
                <option value="URGENT">Urgent Alert</option>
              </Select>
            </div>
            <Textarea rows={4} placeholder="Notice Body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required />
            {form.translations?.gu && (
              <div className="grid gap-2 sm:grid-cols-2 text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded-lg">
                <div><b>Gujarati Preview:</b><p className="mt-1 whitespace-pre-line">{form.translations.gu.body}</p></div>
                <div><b>Hindi Preview:</b><p className="mt-1 whitespace-pre-line">{form.translations.hi.body}</p></div>
              </div>
            )}
            <Button type="submit" disabled={publishMut.isPending}>Approve & Publish Notice</Button>
          </form>
        </Card>
      )}
      <div className="space-y-3">
        {notices.map((n: any) => (
          <Card key={n._id} className="p-4">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-navy-900 dark:text-white">{n.title}</h4>
              <Badge tone={n.priority === 'URGENT' ? 'red' : 'emerald'}>{n.priority}</Badge>
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">{n.body}</p>
            <p className="mt-2 text-[11px] text-slate-400">{formatDateIST(n.createdAt)}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

// 5. DOCUMENTS & NOC REQUESTS PAGE
export function DocumentsPage() {
  const qc = useQueryClient();
  const { data: docs = [], isLoading } = useQuery({ queryKey: ['documents'], queryFn: async () => (await api.get('/documents')).data.data });
  const { data: reqs = [] } = useQuery({ queryKey: ['document-requests'], queryFn: async () => (await api.get('/documents/requests')).data.data });

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Society Rules');
  const [accessScope, setAccessScope] = useState('PUBLIC_SOCIETY');
  const [file, setFile] = useState<File | null>(null);
  const [nocForm, setNocForm] = useState({ documentType: 'NOC Certificate', purpose: '' });

  const uploadMut = useMutation({
    mutationFn: async () => {
      if (!file) return;
      const fd = new FormData();
      fd.append('title', title);
      fd.append('category', category);
      fd.append('accessScope', accessScope);
      fd.append('file', file);
      return (await api.post('/documents', fd)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['documents'] });
      setTitle('');
      setFile(null);
    },
  });

  const reqMut = useMutation({
    mutationFn: async () => (await api.post('/documents/requests', nocForm)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['document-requests'] });
      setNocForm({ documentType: 'NOC Certificate', purpose: '' });
    },
  });

  const secureDownload = async (filename: string, originalName: string) => {
    const res = await api.get(`/documents/file/${filename}`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = originalName;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Secure Documents & NOC Requests" subtitle="Authenticated document downloads with role and flat-level privacy." />
      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Upload className="h-4 w-4" /> Upload Document</h3>
        <form onSubmit={(e) => { e.preventDefault(); uploadMut.mutate(); }} className="grid gap-3 sm:grid-cols-4">
          <Input placeholder="Document Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="Society Rules">Society Rules</option>
            <option value="Society Registration">Society Registration</option>
            <option value="Meeting Minutes">Meeting Minutes</option>
            <option value="Financial Report">Financial Report</option>
            <option value="NOC">NOC</option>
            <option value="Identity / Tenancy">Identity / Tenancy</option>
          </Select>
          <Select value={accessScope} onChange={(e) => setAccessScope(e.target.value)}>
            <option value="PUBLIC_SOCIETY">All Society Members</option>
            <option value="WING_ONLY">Wing Members Only</option>
            <option value="FLAT_PRIVATE">My Flat Private</option>
            <option value="PRESIDENTS_ONLY">Presidents Only</option>
          </Select>
          <Input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
          <Button type="submit" disabled={uploadMut.isPending}>Upload Securely</Button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold">Accessible Documents ({docs.length})</h3>
          {docs.map((d: any) => (
            <div key={d._id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <div>
                <p className="font-semibold">{d.title}</p>
                <p className="text-xs text-slate-500">{d.category} • {d.accessScope}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => secureDownload(d.storageFileName, d.originalFileName)}>Download</Button>
            </div>
          ))}
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold">Request NOC / Society Document</h3>
          <form onSubmit={(e) => { e.preventDefault(); reqMut.mutate(); }} className="flex gap-2">
            <Input placeholder="Purpose (e.g. Passport address proof)" value={nocForm.purpose} onChange={(e) => setNocForm({ ...nocForm, purpose: e.target.value })} required />
            <Button type="submit" size="sm">Request</Button>
          </form>
          {reqs.map((r: any) => (
            <div key={r._id} className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
              <span>{r.documentType}: {r.purpose}</span>
              <Badge tone={r.status === 'ISSUED' || r.status === 'APPROVED' ? 'emerald' : 'amber'}>{r.status}</Badge>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
