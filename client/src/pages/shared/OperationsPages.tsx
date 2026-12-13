import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, Sparkles, Star } from 'lucide-react';
import { Badge, Button, Card, Input, Select, Textarea } from '../../components/ui/Primitives';
import { EmptyState, LoadingSkeleton, PageHeader } from '../../components/ui/States';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { formatDateIST, formatINR } from '../../lib/utils';

// 1. COMPLAINTS PAGE (with AI Auto-Classification)
export function ComplaintsPage() {
  const { activeMembership } = useAuth();
  const isAdmin = activeMembership?.role !== 'FLAT_MEMBER';
  const qc = useQueryClient();

  const { data: complaints = [], isLoading } = useQuery({
    queryKey: ['complaints'],
    queryFn: async () => (await api.get('/complaints')).data.data,
  });
  const { data: workers = [] } = useQuery({
    queryKey: ['workers'],
    queryFn: async () => (await api.get('/workers')).data.data,
  });

  const [form, setForm] = useState({ title: '', description: '', category: '', priority: '', visibility: 'WING', scopeLevel: 'WING' });
  const [aiPreview, setAiPreview] = useState<any>(null);

  const classifyMut = useMutation({
    mutationFn: async () => (await api.post('/ai/classify-complaint', { text: `${form.title} ${form.description}` })).data.data.data,
    onSuccess: (res) => {
      setAiPreview(res);
      setForm((prev) => ({
        ...prev,
        category: prev.category || res.suggestedCategory,
        priority: prev.priority || res.suggestedPriority,
      }));
    },
  });

  const createMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/complaints', {
          title: form.title,
          description: form.description,
          category: form.category || undefined,
          priority: form.priority || undefined,
          visibility: form.visibility,
          scopeLevel: form.scopeLevel,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['complaints'] });
      setForm({ title: '', description: '', category: '', priority: '', visibility: 'WING', scopeLevel: 'WING' });
      setAiPreview(null);
    },
  });

  const statusMut = useMutation({
    mutationFn: async ({ id, status, message, escalateToMainPresident }: any) =>
      (await api.patch(`/complaints/${id}/status`, { status, message, escalateToMainPresident })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['complaints'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Complaints & Service Requests" subtitle="AI-assisted complaint classification, safety escalation, and worker tracking." />

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Register New Complaint</h3>
          <Button type="button" size="sm" variant="outline" onClick={() => classifyMut.mutate()} disabled={!form.description}>
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" /> AI Classify & Suggest
          </Button>
        </div>
        {aiPreview && (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-800 dark:text-emerald-200">
            AI Suggestion: Category <b>{aiPreview.suggestedCategory}</b> • Priority <b>{aiPreview.suggestedPriority}</b> • Worker <b>{aiPreview.suggestedWorkerCategory}</b>
            {aiPreview.isEmergencyRuleTriggered && ' • EMERGENCY SAFETY ESCALATION TRIGGERED'}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid gap-3 sm:grid-cols-2">
          <Input placeholder="Complaint Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <Select value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })}>
            <option value="WING">Visible to Wing</option>
            <option value="SOCIETY">Visible to Society</option>
            <option value="PRIVATE">Private (Authorized Admins Only)</option>
          </Select>
          <Textarea className="sm:col-span-2" placeholder="Describe the issue (supports English, Gujarati, Hindi)..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          <Button type="submit" className="sm:col-span-2" disabled={createMut.isPending}>Submit Complaint</Button>
        </form>
      </Card>

      <div className="space-y-3">
        {complaints.length === 0 ? (
          <EmptyState title="No complaints registered" />
        ) : (
          complaints.map((c: any) => (
            <Card key={c._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-slate-500">{c.ticketNumber}</span>
                  <h4 className="font-semibold text-navy-900 dark:text-white">{c.title}</h4>
                  <Badge tone={c.priority === 'EMERGENCY' || c.priority === 'HIGH' ? 'red' : 'amber'}>{c.priority}</Badge>
                  <Badge tone={c.status === 'Resolved' || c.status === 'Closed' ? 'emerald' : 'navy'}>{c.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{c.description}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {c.category} • Flat {c.flatId?.flatNumber || 'Common'} • {formatDateIST(c.createdAt)}
                  {c.assignedWorkerId && ` • Worker: ${c.assignedWorkerId.fullName}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isAdmin && c.status !== 'Resolved' && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => statusMut.mutate({ id: c._id, status: 'Resolved', message: 'Issue resolved and verified' })}>
                      Resolve
                    </Button>
                    {activeMembership?.role === 'WING_PRESIDENT' && !c.escalatedToMainPresident && (
                      <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: c._id, status: 'In Progress', message: 'Escalated to Main President', escalateToMainPresident: true })}>
                        Escalate
                      </Button>
                    )}
                    {workers[0] && !c.assignedWorkerId && (
                      <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: c._id, status: 'Assigned', message: `Assigned ${workers[0].fullName}`, assignedWorkerId: workers[0]._id })}>
                        Quick Assign
                      </Button>
                    )}
                  </>
                )}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

// 2. WORKERS & WORK ORDERS PAGE
export function WorkersPage() {
  const qc = useQueryClient();
  const [category, setCategory] = useState('');
  const { data: workers = [], isLoading } = useQuery({
    queryKey: ['workers', category],
    queryFn: async () => (await api.get('/workers', { params: { serviceCategory: category || undefined } })).data.data,
  });
  const [form, setForm] = useState({ fullName: '', serviceCategory: 'Electrician', phone: '', companyName: '' });

  const addMut = useMutation({
    mutationFn: async () => (await api.post('/workers', form)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workers'] });
      setForm({ fullName: '', serviceCategory: 'Electrician', phone: '', companyName: '' });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Worker & Vendor Directory" subtitle="Verified service providers with direct telephone and prefilled WhatsApp links." />
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); addMut.mutate(); }} className="grid gap-3 sm:grid-cols-5">
          <Input placeholder="Worker / Vendor Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          <Select value={form.serviceCategory} onChange={(e) => setForm({ ...form, serviceCategory: e.target.value })}>
            <option value="Electrician">Electrician</option>
            <option value="Plumber">Plumber</option>
            <option value="Lift Technician">Lift Technician</option>
            <option value="CCTV Technician">CCTV Technician</option>
            <option value="Cleaning Worker">Cleaning Worker</option>
            <option value="Security Agency">Security Agency</option>
          </Select>
          <Input placeholder="Mobile Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          <Input placeholder="Company" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
          <Button type="submit" disabled={addMut.isPending}>Add Worker</Button>
        </form>
      </Card>

      <div className="flex gap-3">
        <Select className="w-56" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All Service Categories</option>
          <option value="Electrician">Electrician</option>
          <option value="Plumber">Plumber</option>
          <option value="Lift Technician">Lift Technician</option>
          <option value="CCTV Technician">CCTV Technician</option>
          <option value="Cleaning Worker">Cleaning Worker</option>
        </Select>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {workers.map((w: any) => {
          const cleanWa = (w.whatsappNumber || w.phone || '').replace(/[^\d]/g, '');
          const waText = encodeURIComponent(`Hello ${w.fullName}, service request from Smart Flat Management.`);
          return (
            <Card key={w._id} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-navy-900 dark:text-white">{w.fullName}</h4>
                <Badge tone={w.availability === 'AVAILABLE' ? 'emerald' : 'amber'}>{w.availability}</Badge>
              </div>
              <p className="text-xs text-slate-500">{w.serviceCategory} • {w.companyName || 'Independent'}</p>
              <p className="text-xs flex items-center gap-1 text-amber-600"><Star className="h-3.5 w-3.5 fill-amber-500" /> {w.ratingAverage}/5 • Base {formatINR(w.baseServiceChargePaise)}</p>
              <div className="pt-2 flex gap-2">
                <a href={`tel:${w.phone}`} className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-slate-50">
                  <Phone className="h-3 w-3" /> Call
                </a>
                <a
                  href={`https://wa.me/${cleanWa}?text=${waText}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Open WhatsApp
                </a>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// 3. ASSETS & UTILITY METERS PAGE
export function AssetsPage() {
  const qc = useQueryClient();
  const { data: assets = [], isLoading } = useQuery({ queryKey: ['assets'], queryFn: async () => (await api.get('/assets')).data.data });
  const [form, setForm] = useState({ name: '', assetType: 'Lift', location: '', nextServiceDate: '' });

  const addMut = useMutation({
    mutationFn: async () => (await api.post('/assets', form)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assets'] });
      setForm({ name: '', assetType: 'Lift', location: '', nextServiceDate: '' });
    },
  });

  const serviceMut = useMutation({
    mutationFn: async (id: string) =>
      (await api.post(`/assets/${id}/service`, { description: 'Routine preventive service completed', costPaise: 150000, condition: 'GOOD' })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assets'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Society Assets & Preventive Maintenance" subtitle="Track lifts, pumps, generators, CCTV, warranties, AMC dates, and meter readings." />
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); addMut.mutate(); }} className="grid gap-3 sm:grid-cols-5">
          <Input placeholder="Asset Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <Select value={form.assetType} onChange={(e) => setForm({ ...form, assetType: e.target.value })}>
            <option value="Lift">Lift</option>
            <option value="Water Pump">Water Pump</option>
            <option value="Generator">Generator</option>
            <option value="CCTV">CCTV</option>
            <option value="Solar Panel">Solar Panel</option>
            <option value="Fire Safety">Fire Safety</option>
          </Select>
          <Input placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required />
          <Input type="date" value={form.nextServiceDate} onChange={(e) => setForm({ ...form, nextServiceDate: e.target.value })} />
          <Button type="submit" disabled={addMut.isPending}>Add Asset</Button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {assets.map((a: any) => (
          <Card key={a._id} className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-navy-900 dark:text-white">{a.name}</h4>
              <Badge tone={a.condition === 'NEEDS_SERVICE' || a.condition === 'OUT_OF_ORDER' ? 'red' : 'emerald'}>{a.condition}</Badge>
            </div>
            <p className="text-xs text-slate-500">{a.assetType} • {a.location}</p>
            <p className="text-xs">Next Service: {formatDateIST(a.nextServiceDate)} • Cost: {formatINR(a.totalMaintenanceCostPaise)}</p>
            <Button size="sm" variant="outline" onClick={() => serviceMut.mutate(a._id)}>Record Service</Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

// 4. PROJECTS & TASKS PAGE
export function ProjectsTasksPage() {
  const qc = useQueryClient();
  const { data: projects = [], isLoading } = useQuery({ queryKey: ['projects'], queryFn: async () => (await api.get('/projects')).data.data });
  const { data: tasks = [] } = useQuery({ queryKey: ['tasks'], queryFn: async () => (await api.get('/tasks')).data.data });
  const [projForm, setProjForm] = useState({ title: '', category: 'Solar Installation', description: '', estimatedBudgetRupees: '100000' });
  const [taskForm, setTaskForm] = useState({ title: '', priority: 'MEDIUM' });

  const addProj = useMutation({
    mutationFn: async () =>
      (await api.post('/projects', { ...projForm, estimatedBudgetPaise: Math.round(Number(projForm.estimatedBudgetRupees) * 100) })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      setProjForm({ title: '', category: 'Solar Installation', description: '', estimatedBudgetRupees: '100000' });
    },
  });

  const addTask = useMutation({
    mutationFn: async () => (await api.post('/tasks', taskForm)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      setTaskForm({ title: '', priority: 'MEDIUM' });
    },
  });

  const toggleTask = useMutation({
    mutationFn: async (id: string) => (await api.patch(`/tasks/${id}`, { status: 'COMPLETED' })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Projects, Installations & Tasks" subtitle="Manage capital improvements and track committee action items." />
      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3">Propose Improvement Project</h3>
        <form onSubmit={(e) => { e.preventDefault(); addProj.mutate(); }} className="grid gap-3 sm:grid-cols-4">
          <Input placeholder="Project Title" value={projForm.title} onChange={(e) => setProjForm({ ...projForm, title: e.target.value })} required />
          <Input placeholder="Category" value={projForm.category} onChange={(e) => setProjForm({ ...projForm, category: e.target.value })} required />
          <Input type="number" placeholder="Estimated Budget (INR)" value={projForm.estimatedBudgetRupees} onChange={(e) => setProjForm({ ...projForm, estimatedBudgetRupees: e.target.value })} required />
          <Button type="submit">Create Project</Button>
          <Textarea className="sm:col-span-4" placeholder="Project scope and justification" value={projForm.description} onChange={(e) => setProjForm({ ...projForm, description: e.target.value })} required />
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold">Projects ({projects.length})</h3>
          {projects.map((p: any) => (
            <div key={p._id} className="rounded-lg border p-3 text-sm">
              <div className="flex justify-between"><b>{p.title}</b><Badge tone="navy">{p.approvalStatus}</Badge></div>
              <p className="text-xs text-slate-500 mt-1">Est: {formatINR(p.estimatedBudgetPaise)} • Progress: {p.progressPercent}%</p>
            </div>
          ))}
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold">Tasks ({tasks.length})</h3>
          <form onSubmit={(e) => { e.preventDefault(); addTask.mutate(); }} className="flex gap-2">
            <Input placeholder="New task title..." value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} required />
            <Button type="submit" size="sm">Add</Button>
          </form>
          {tasks.map((t: any) => (
            <div key={t._id} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
              <span>{t.title}</span>
              {t.status !== 'COMPLETED' ? (
                <Button size="sm" variant="outline" onClick={() => toggleTask.mutate(t._id)}>Complete</Button>
              ) : (
                <Badge tone="emerald">COMPLETED</Badge>
              )}
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
