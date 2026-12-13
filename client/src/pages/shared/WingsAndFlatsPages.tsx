import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, Input, Select, Textarea } from '../../components/ui/Primitives';
import { EmptyState, LoadingSkeleton, PageHeader } from '../../components/ui/States';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { formatDateIST } from '../../lib/utils';

// 1. SOCIETY PROFILE
export function SocietyProfilePage() {
  const qc = useQueryClient();
  const { data: society, isLoading } = useQuery({
    queryKey: ['society-current'],
    queryFn: async () => (await api.get('/societies/current')).data.data,
  });
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState('');

  React.useEffect(() => {
    if (society && !form) setForm(society);
  }, [society, form]);

  const saveMut = useMutation({
    mutationFn: async (payload: any) => (await api.put('/societies/current', payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['society-current'] });
      setMsg('Society profile updated in MongoDB.');
    },
  });

  if (isLoading || !form) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Society Profile Management" subtitle="Configure society registration, bank display details, rules, and maintenance policy." />
      {msg && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</div>}
      <Card className="p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate({
              name: form.name,
              registrationNumber: form.registrationNumber,
              establishmentYear: Number(form.establishmentYear),
              address: form.address,
              contact: form.contact,
              waterSchedule: form.waterSchedule,
              rules: typeof form.rulesText === 'string' ? form.rulesText.split('\n').filter(Boolean) : form.rules,
            });
          }}
          className="grid gap-4 sm:grid-cols-2"
        >
          <div>
            <label className="text-xs font-medium text-slate-500">Society Name</label>
            <Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Registration Number</label>
            <Input value={form.registrationNumber || ''} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Establishment Year</label>
            <Input type="number" value={form.establishmentYear || 2020} onChange={(e) => setForm({ ...form, establishmentYear: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Water Supply Schedule</label>
            <Input value={form.waterSchedule || ''} onChange={(e) => setForm({ ...form, waterSchedule: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-slate-500">Society Rules (one per line)</label>
            <Textarea
              rows={4}
              value={form.rulesText ?? (form.rules || []).join('\n')}
              onChange={(e) => setForm({ ...form, rulesText: e.target.value })}
            />
          </div>
          <Button type="submit" disabled={saveMut.isPending}>
            {saveMut.isPending ? 'Saving...' : 'Save Society Profile'}
          </Button>
        </form>
      </Card>
    </div>
  );
}

// 2. WINGS MANAGEMENT
export function WingsPage() {
  const qc = useQueryClient();
  const { data: wings = [], isLoading } = useQuery({
    queryKey: ['wings'],
    queryFn: async () => (await api.get('/wings')).data.data,
  });

  const [form, setForm] = useState({ name: '', code: '', totalFloors: 5, totalFlats: 20, contactEmail: '', contactPhone: '' });
  const [err, setErr] = useState('');

  const createMut = useMutation({
    mutationFn: async () => (await api.post('/wings', { ...form, totalFloors: Number(form.totalFloors), totalFlats: Number(form.totalFlats) })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wings'] });
      setForm({ name: '', code: '', totalFloors: 5, totalFlats: 20, contactEmail: '', contactPhone: '' });
      setErr('');
    },
    onError: (e: any) => setErr(e.response?.data?.message || 'Failed to create wing'),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Dynamic Wing Management" subtitle="Create wings and automatically provision floors, flats, and wing financial accounts." />
      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3">Create New Wing</h3>
        {err && <p className="mb-3 text-xs text-red-600">{err}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6"
        >
          <Input placeholder="Wing Name (e.g. Wing E)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <Input placeholder="Code (e.g. E)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          <Input type="number" placeholder="Floors" value={form.totalFloors} onChange={(e) => setForm({ ...form, totalFloors: Number(e.target.value) })} required />
          <Input type="number" placeholder="Flats" value={form.totalFlats} onChange={(e) => setForm({ ...form, totalFlats: Number(e.target.value) })} required />
          <Input placeholder="Contact Phone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
          <Button type="submit" disabled={createMut.isPending}>Add Wing</Button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {wings.map((w: any) => (
          <Card key={w._id} className="p-5">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-navy-900 dark:text-white">{w.name} ({w.code})</h4>
              <Badge tone={w.status === 'ACTIVE' ? 'emerald' : 'slate'}>{w.status}</Badge>
            </div>
            <p className="mt-2 text-xs text-slate-500">Floors: {w.totalFloors} • Flats: {w.totalFlats}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              President: {w.assignedPresidentId?.fullName || 'Unassigned'}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}

// 3. WING PRESIDENTS MANAGEMENT
export function WingPresidentsPage() {
  const qc = useQueryClient();
  const { data: wings = [] } = useQuery({ queryKey: ['wings'], queryFn: async () => (await api.get('/wings')).data.data });
  const { data, isLoading } = useQuery({ queryKey: ['presidents'], queryFn: async () => (await api.get('/presidents')).data.data });
  const [form, setForm] = useState({ wingId: '', fullName: '', email: '', phone: '', password: '', reason: '' });
  const [msg, setMsg] = useState('');

  const assignMut = useMutation({
    mutationFn: async () => (await api.post('/presidents/assign', form)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presidents'] });
      qc.invalidateQueries({ queryKey: ['wings'] });
      setMsg('Wing President assigned and previous permissions revoked.');
      setForm({ wingId: '', fullName: '', email: '', phone: '', password: '', reason: '' });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Wing President Management" subtitle="Assign or transfer Wing President responsibilities with full permission audit history." />
      {msg && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</div>}
      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3">Assign / Replace Wing President</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            assignMut.mutate();
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <Select value={form.wingId} onChange={(e) => setForm({ ...form, wingId: e.target.value })} required>
            <option value="">Select Wing</option>
            {wings.map((w: any) => (
              <option key={w._id} value={w._id}>{w.name} ({w.code})</option>
            ))}
          </Select>
          <Input placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          <Input type="password" placeholder="Initial Password (optional)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <Button type="submit" disabled={assignMut.isPending}>Assign Wing President</Button>
        </form>
      </Card>

      <Card className="p-5 overflow-x-auto">
        <h3 className="text-sm font-semibold mb-3">Assignment History</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-slate-500">
              <th className="pb-2">Wing</th>
              <th className="pb-2">President</th>
              <th className="pb-2">Action</th>
              <th className="pb-2">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data?.history?.map((h: any) => (
              <tr key={h._id}>
                <td className="py-2">{h.wingId?.name || '-'}</td>
                <td className="py-2">{h.userId?.fullName} ({h.userId?.email})</td>
                <td className="py-2"><Badge tone="navy">{h.action}</Badge></td>
                <td className="py-2 text-xs text-slate-500">{formatDateIST(h.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// 4. FLATS & FLOORS PAGE
export function FlatsPage() {
  const { activeMembership } = useAuth();
  const qc = useQueryClient();
  const [wingFilter, setWingFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data: wings = [] } = useQuery({ queryKey: ['wings'], queryFn: async () => (await api.get('/wings')).data.data });
  const { data: flatsRes, isLoading } = useQuery({
    queryKey: ['flats', wingFilter, statusFilter, search],
    queryFn: async () =>
      (await api.get('/flats', { params: { wingId: wingFilter || undefined, occupancyStatus: statusFilter || undefined, search: search || undefined, limit: 100 } })).data,
  });

  const [newFloor, setNewFloor] = useState({ wingId: '', floorNumber: 6, label: 'Floor 6' });
  const addFloorMut = useMutation({
    mutationFn: async () => (await api.post('/floors', { ...newFloor, floorNumber: Number(newFloor.floorNumber) })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['flats'] }),
  });

  if (isLoading) return <LoadingSkeleton />;
  const flats = flatsRes?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader title="Flats & Occupancy Directory" subtitle="Search and filter flats by wing, occupancy status, and flat number." />

      <Card className="p-4 flex flex-wrap gap-3 items-center">
        <Input className="w-52" placeholder="Search Flat # (e.g. A-101)" value={search} onChange={(e) => setSearch(e.target.value)} />
        {activeMembership?.role === 'MAIN_PRESIDENT' && (
          <Select className="w-44" value={wingFilter} onChange={(e) => setWingFilter(e.target.value)}>
            <option value="">All Wings</option>
            {wings.map((w: any) => <option key={w._id} value={w._id}>{w.name}</option>)}
          </Select>
        )}
        <Select className="w-48" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Occupancy</option>
          <option value="Owner Occupied">Owner Occupied</option>
          <option value="Tenant Occupied">Tenant Occupied</option>
          <option value="Vacant">Vacant</option>
          <option value="Under Maintenance">Under Maintenance</option>
        </Select>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addFloorMut.mutate();
          }}
          className="ml-auto flex gap-2 items-center"
        >
          <Select className="w-36" value={newFloor.wingId} onChange={(e) => setNewFloor({ ...newFloor, wingId: e.target.value })} required>
            <option value="">Wing...</option>
            {wings.map((w: any) => <option key={w._id} value={w._id}>{w.name}</option>)}
          </Select>
          <Input type="number" className="w-24" value={newFloor.floorNumber} onChange={(e) => setNewFloor({ ...newFloor, floorNumber: Number(e.target.value) })} />
          <Button type="submit" size="sm" variant="outline">Add Floor</Button>
        </form>
      </Card>

      {flats.length === 0 ? (
        <EmptyState title="No flats match your filter" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
              <tr>
                <th className="p-3">Flat</th>
                <th className="p-3">Wing</th>
                <th className="p-3">Type / Area</th>
                <th className="p-3">Occupancy</th>
                <th className="p-3">Owner</th>
                <th className="p-3">Tenant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {flats.map((f: any) => (
                <tr key={f._id}>
                  <td className="p-3 font-semibold text-navy-900 dark:text-white">{f.flatNumber}</td>
                  <td className="p-3">{f.wingId?.name || '-'}</td>
                  <td className="p-3">{f.flatType} ({f.carpetAreaSqFt} sq.ft)</td>
                  <td className="p-3">
                    <Badge tone={f.occupancyStatus === 'Vacant' ? 'amber' : f.occupancyStatus === 'Owner Occupied' ? 'emerald' : 'navy'}>
                      {f.occupancyStatus}
                    </Badge>
                  </td>
                  <td className="p-3 text-xs">{f.currentOwnerId?.fullName || '-'}</td>
                  <td className="p-3 text-xs">{f.currentTenantId?.fullName || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// 5. OWNERS PAGE (with Transfer History)
export function OwnersPage() {
  const qc = useQueryClient();
  const { data: flatsRes } = useQuery({ queryKey: ['flats-all'], queryFn: async () => (await api.get('/flats?limit=100')).data });
  const { data: owners = [], isLoading } = useQuery({ queryKey: ['owners'], queryFn: async () => (await api.get('/owners')).data.data });
  const [form, setForm] = useState({ flatId: '', fullName: '', email: '', phone: '', transferNotes: '' });

  const mut = useMutation({
    mutationFn: async () => (await api.post('/owners/register-or-transfer', form)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owners'] });
      setForm({ flatId: '', fullName: '', email: '', phone: '', transferNotes: '' });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Flat Owners & Transfer History" subtitle="Register owners or record ownership transfers while preserving historical records." />
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); mut.mutate(); }} className="grid gap-3 sm:grid-cols-5">
          <Select value={form.flatId} onChange={(e) => setForm({ ...form, flatId: e.target.value })} required>
            <option value="">Select Flat</option>
            {(flatsRes?.data || []).map((f: any) => <option key={f._id} value={f._id}>{f.flatNumber}</option>)}
          </Select>
          <Input placeholder="Owner Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          <Input type="email" placeholder="Owner Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          <Button type="submit" disabled={mut.isPending}>Register / Transfer</Button>
        </form>
      </Card>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
            <tr><th className="p-3">Flat</th><th className="p-3">Owner</th><th className="p-3">Start Date</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody className="divide-y">
            {owners.map((o: any) => (
              <tr key={o._id}>
                <td className="p-3 font-medium">{o.flatId?.flatNumber}</td>
                <td className="p-3">{o.userId?.fullName} ({o.userId?.email})</td>
                <td className="p-3 text-xs">{formatDateIST(o.startDate)}</td>
                <td className="p-3"><Badge tone={o.isCurrent ? 'emerald' : 'slate'}>{o.isCurrent ? 'Current Owner' : 'Historical'}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// 6. TENANTS PAGE (with Move-Out Access Revocation)
export function TenantsPage() {
  const qc = useQueryClient();
  const { data: flatsRes } = useQuery({ queryKey: ['flats-all'], queryFn: async () => (await api.get('/flats?limit=100')).data });
  const { data: tenants = [], isLoading } = useQuery({ queryKey: ['tenants'], queryFn: async () => (await api.get('/tenants')).data.data });
  const [form, setForm] = useState({
    flatId: '',
    fullName: '',
    email: '',
    phone: '',
    moveInDate: new Date().toISOString().slice(0, 10),
    agreementStartDate: new Date().toISOString().slice(0, 10),
    agreementEndDate: '2027-12-31',
  });

  const addMut = useMutation({
    mutationFn: async () => (await api.post('/tenants', form)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      setForm({ ...form, fullName: '', email: '', phone: '' });
    },
  });

  const moveOutMut = useMutation({
    mutationFn: async (id: string) => (await api.post(`/tenants/${id}/move-out`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenants'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Tenants & Agreement Management" subtitle="Register tenants and revoke society access immediately upon move-out." />
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); addMut.mutate(); }} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Select value={form.flatId} onChange={(e) => setForm({ ...form, flatId: e.target.value })} required>
            <option value="">Select Flat</option>
            {(flatsRes?.data || []).map((f: any) => <option key={f._id} value={f._id}>{f.flatNumber}</option>)}
          </Select>
          <Input placeholder="Tenant Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          <Input type="date" value={form.agreementEndDate} onChange={(e) => setForm({ ...form, agreementEndDate: e.target.value })} required />
          <Button type="submit" disabled={addMut.isPending}>Register Tenant</Button>
        </form>
      </Card>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
            <tr><th className="p-3">Flat</th><th className="p-3">Tenant</th><th className="p-3">Agreement Ends</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
          </thead>
          <tbody className="divide-y">
            {tenants.map((t: any) => (
              <tr key={t._id}>
                <td className="p-3 font-medium">{t.flatId?.flatNumber}</td>
                <td className="p-3">{t.userId?.fullName} ({t.userId?.email})</td>
                <td className="p-3 text-xs">{formatDateIST(t.agreementEndDate)}</td>
                <td className="p-3"><Badge tone={t.isCurrent ? 'emerald' : 'slate'}>{t.isCurrent ? 'Active Tenancy' : 'Moved Out'}</Badge></td>
                <td className="p-3">
                  {t.isCurrent && (
                    <Button size="sm" variant="danger" onClick={() => moveOutMut.mutate(t._id)}>
                      Record Move-Out & Revoke
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// 7. FAMILY MEMBERS & MY FLAT
export function MyFlatAndFamilyPage() {
  const { activeMembership } = useAuth();
  const qc = useQueryClient();
  const { data: family = [], isLoading } = useQuery({
    queryKey: ['family-members'],
    queryFn: async () => (await api.get('/family-members')).data.data,
  });
  const [form, setForm] = useState({ fullName: '', relationship: 'Spouse', phone: '', emergencyContact: '' });

  const addMut = useMutation({
    mutationFn: async () => (await api.post('/family-members', form)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['family-members'] });
      setForm({ fullName: '', relationship: 'Spouse', phone: '', emergencyContact: '' });
    },
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/family-members/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['family-members'] }),
  });

  if (isLoading) return <LoadingSkeleton />;

  const flatObj = typeof activeMembership?.flatId === 'object' ? activeMembership.flatId : null;
  const wingObj = typeof activeMembership?.wingId === 'object' ? activeMembership.wingId : null;

  return (
    <div className="space-y-6">
      <PageHeader title="My Flat & Family Members" subtitle="View your unit details and manage authorized family residents." />
      {flatObj && (
        <Card className="p-5 grid gap-4 sm:grid-cols-4">
          <div><p className="text-xs text-slate-500">Flat Number</p><p className="font-bold text-lg">{flatObj.flatNumber}</p></div>
          <div><p className="text-xs text-slate-500">Wing</p><p className="font-bold text-lg">{wingObj?.name || '-'}</p></div>
          <div><p className="text-xs text-slate-500">Type</p><p className="font-bold text-lg">{flatObj.flatType}</p></div>
          <div><p className="text-xs text-slate-500">Membership</p><Badge tone="emerald">{activeMembership?.membershipType || activeMembership?.role}</Badge></div>
        </Card>
      )}

      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3">Add Family Member</h3>
        <form onSubmit={(e) => { e.preventDefault(); addMut.mutate(); }} className="grid gap-3 sm:grid-cols-5">
          <Input placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          <Input placeholder="Relationship" value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })} required />
          <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input placeholder="Emergency Contact" value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} />
          <Button type="submit" disabled={addMut.isPending}>Add Member</Button>
        </form>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
            <tr><th className="p-3">Name</th><th className="p-3">Relationship</th><th className="p-3">Phone</th><th className="p-3">Action</th></tr>
          </thead>
          <tbody className="divide-y">
            {family.map((m: any) => (
              <tr key={m._id}>
                <td className="p-3 font-medium">{m.fullName}</td>
                <td className="p-3">{m.relationship}</td>
                <td className="p-3 text-xs">{m.phone || '-'}</td>
                <td className="p-3"><Button size="sm" variant="ghost" onClick={() => delMut.mutate(m._id)}>Remove</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
