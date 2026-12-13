import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText, Printer, ScanLine, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, Input, Select } from '../../components/ui/Primitives';
import { EmptyState, LoadingSkeleton, PageHeader } from '../../components/ui/States';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { formatDateIST, formatINR } from '../../lib/utils';

// 1. MAINTENANCE & PAYMENTS PAGE
export function MaintenancePage() {
  const { activeMembership } = useAuth();
  const isAdmin = activeMembership?.role !== 'FLAT_MEMBER';
  const qc = useQueryClient();

  const { data: invRes, isLoading } = useQuery({
    queryKey: ['invoices'],
    queryFn: async () => (await api.get('/invoices?limit=100')).data,
  });
  const { data: payments = [] } = useQuery({
    queryKey: ['payments'],
    queryFn: async () => (await api.get('/payments')).data.data,
  });
  const { data: payConfig } = useQuery({
    queryKey: ['payment-config'],
    queryFn: async () => (await api.get('/payments/config')).data.data,
  });

  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [genMsg, setGenMsg] = useState('');
  const [selectedInv, setSelectedInv] = useState<any>(null);
  const [payForm, setPayForm] = useState({ amountRupees: '', paymentMethod: 'UPI', offlineReferenceNumber: '', notes: '' });
  const [proofFile, setProofFile] = useState<File | null>(null);

  const genMut = useMutation({
    mutationFn: async () => (await api.post('/invoices/generate', { billingPeriod: period, invoiceType: 'MONTHLY' })).data,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      setGenMsg(`Created ${res.data.createdCount} invoice(s), skipped ${res.data.skippedDuplicates} duplicate(s).`);
    },
  });

  const offlinePayMut = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('invoiceId', selectedInv._id);
      fd.append('amountPaise', String(Math.round(Number(payForm.amountRupees) * 100)));
      fd.append('paymentMethod', payForm.paymentMethod);
      fd.append('offlineReferenceNumber', payForm.offlineReferenceNumber);
      fd.append('notes', payForm.notes);
      if (proofFile) fd.append('proof', proofFile);
      return (await api.post('/payments/offline', fd)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['payments'] });
      setSelectedInv(null);
      setPayForm({ amountRupees: '', paymentMethod: 'UPI', offlineReferenceNumber: '', notes: '' });
      setProofFile(null);
    },
  });

  const downloadReceipt = async (paymentId: string) => {
    const res = await api.get(`/receipts/${paymentId}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `receipt-${paymentId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingSkeleton />;
  const invoices = invRes?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance Billing & Payments"
        subtitle="Track invoices, submit/verify offline or online payments, and download PDF receipts."
      />

      {!payConfig?.razorpayEnabled && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-900 p-3 text-xs text-amber-800 dark:text-amber-200">
          Razorpay test credentials are not configured on the server; online checkout is disabled gracefully. Use verified offline UPI / Bank Transfer / Cash recording below.
        </div>
      )}

      {isAdmin && (
        <Card className="p-4 flex flex-wrap items-center gap-3">
          <span className="text-sm font-semibold">Generate Monthly Invoices:</span>
          <Input type="month" className="w-44" value={period} onChange={(e) => setPeriod(e.target.value)} />
          <Button onClick={() => genMut.mutate()} disabled={genMut.isPending}>
            {genMut.isPending ? 'Generating...' : 'Generate Invoices'}
          </Button>
          {genMsg && <span className="text-xs text-emerald-700 font-medium">{genMsg}</span>}
        </Card>
      )}

      {selectedInv && (
        <Card className="p-5 border-emerald-500">
          <h3 className="text-sm font-bold mb-3">
            Record Payment for {selectedInv.invoiceNumber} (Due: {formatINR(selectedInv.totalAmountPaise - selectedInv.paidAmountPaise)})
          </h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              offlinePayMut.mutate();
            }}
            className="grid gap-3 sm:grid-cols-4"
          >
            <Input
              type="number"
              step="0.01"
              placeholder="Amount (INR)"
              value={payForm.amountRupees}
              onChange={(e) => setPayForm({ ...payForm, amountRupees: e.target.value })}
              required
            />
            <Select value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              {isAdmin && <option value="CASH">Cash</option>}
            </Select>
            <Input
              placeholder="UTR / Reference #"
              value={payForm.offlineReferenceNumber}
              onChange={(e) => setPayForm({ ...payForm, offlineReferenceNumber: e.target.value })}
            />
            <Input type="file" onChange={(e) => setProofFile(e.target.files?.[0] || null)} />
            <div className="sm:col-span-4 flex gap-2">
              <Button type="submit" variant="secondary" disabled={offlinePayMut.isPending}>
                {isAdmin ? 'Record & Verify Payment' : 'Submit Proof for Verification'}
              </Button>
              <Button type="button" variant="outline" onClick={() => setSelectedInv(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="overflow-x-auto">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 font-semibold text-sm">Maintenance Invoices</div>
        {invoices.length === 0 ? (
          <div className="p-6"><EmptyState title="No maintenance invoices found" /></div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
              <tr>
                <th className="p-3">Invoice #</th>
                <th className="p-3">Flat</th>
                <th className="p-3">Period</th>
                <th className="p-3">Total</th>
                <th className="p-3">Paid</th>
                <th className="p-3">Status</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoices.map((inv: any) => (
                <tr key={inv._id}>
                  <td className="p-3 font-medium">{inv.invoiceNumber}</td>
                  <td className="p-3">{inv.flatId?.flatNumber || '-'}</td>
                  <td className="p-3">{inv.billingPeriod}</td>
                  <td className="p-3">{formatINR(inv.totalAmountPaise)}</td>
                  <td className="p-3">{formatINR(inv.paidAmountPaise)}</td>
                  <td className="p-3">
                    <Badge tone={inv.status === 'Paid' ? 'emerald' : inv.status === 'Overdue' ? 'red' : 'amber'}>
                      {inv.status}
                    </Badge>
                  </td>
                  <td className="p-3">
                    {inv.totalAmountPaise > inv.paidAmountPaise && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedInv(inv);
                          setPayForm({
                            ...payForm,
                            amountRupees: String((inv.totalAmountPaise - inv.paidAmountPaise) / 100),
                          });
                        }}
                      >
                        Pay / Record
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card className="overflow-x-auto">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 font-semibold text-sm">Payment History & Receipts</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
            <tr><th className="p-3">Receipt #</th><th className="p-3">Flat</th><th className="p-3">Method</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3">Receipt</th></tr>
          </thead>
          <tbody className="divide-y">
            {payments.map((p: any) => (
              <tr key={p._id}>
                <td className="p-3 font-medium">{p.receiptNumber || '-'}</td>
                <td className="p-3">{p.flatId?.flatNumber || '-'}</td>
                <td className="p-3">{p.paymentMethod}</td>
                <td className="p-3">{formatINR(p.amountPaise)}</td>
                <td className="p-3"><Badge tone={p.status === 'VERIFIED' ? 'emerald' : p.status === 'FAILED' ? 'red' : 'amber'}>{p.status}</Badge></td>
                <td className="p-3">
                  {p.status === 'VERIFIED' && (
                    <Button size="sm" variant="ghost" onClick={() => downloadReceipt(p._id)}>
                      <Download className="h-3.5 w-3.5" /> PDF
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

// 2. FINANCE, EXPENSES & AI BILL SCANNER PAGE
export function FinancePage() {
  const { activeMembership } = useAuth();
  const isAdmin = activeMembership?.role !== 'FLAT_MEMBER';
  const qc = useQueryClient();

  const { data: expenses = [], isLoading } = useQuery({ queryKey: ['expenses'], queryFn: async () => (await api.get('/expenses')).data.data });
  const { data: incomes = [] } = useQuery({ queryKey: ['income'], queryFn: async () => (await api.get('/income')).data.data });

  const [expForm, setExpForm] = useState({
    title: '',
    category: 'Electricity',
    amountRupees: '',
    description: '',
    vendorName: '',
    invoiceNumber: '',
    paymentMethod: 'BANK_TRANSFER',
  });
  const [ocrAlert, setOcrAlert] = useState<string>('');
  const [scanBusy, setScanBusy] = useState(false);

  const addExpMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/expenses', {
          ...expForm,
          amountPaise: Math.round(Number(expForm.amountRupees) * 100),
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['expenses'] });
      setExpForm({ title: '', category: 'Electricity', amountRupees: '', description: '', vendorName: '', invoiceNumber: '', paymentMethod: 'BANK_TRANSFER' });
      setOcrAlert('');
    },
  });

  const reverseMut = useMutation({
    mutationFn: async (id: string) => (await api.post(`/expenses/${id}/reverse`, { reason: 'Authorized adjustment reversal' })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  });

  const handleBillScan = async (file: File) => {
    setScanBusy(true);
    setOcrAlert('');
    try {
      const fd = new FormData();
      fd.append('bill', file);
      const res = await api.post('/ai/scan-bill', fd);
      const { data, potentialDuplicate } = res.data.data;
      const ext = data.extracted;
      setExpForm((prev) => ({
        ...prev,
        title: ext.suggestedCategory ? `${ext.suggestedCategory} - ${ext.vendorName}` : prev.title,
        category: ext.suggestedCategory || prev.category,
        amountRupees: ext.totalAmountPaise ? String(ext.totalAmountPaise / 100) : prev.amountRupees,
        vendorName: ext.vendorName || prev.vendorName,
        invoiceNumber: ext.invoiceNumber || prev.invoiceNumber,
        description: `Scanned invoice ${ext.invoiceNumber || ''} (${ext.invoiceDate})`.trim(),
      }));
      setOcrAlert(
        potentialDuplicate?.isDuplicate
          ? `Warning: Potential duplicate bill detected (${potentialDuplicate.reason}: ${potentialDuplicate.existingTransactionCode}). Please verify before submitting.`
          : 'OCR extraction complete. Please review and confirm fields before saving.'
      );
    } finally {
      setScanBusy(false);
    }
  };

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? 'Income, Expenses & AI Bill Scanner' : 'Financial Transparency (Published Expenses & Income)'}
        subtitle="Ledger-backed financial records with OCR bill review and reversal audit trail."
      />

      {isAdmin && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Record New Expense</h3>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50">
              <ScanLine className="h-4 w-4" />
              {scanBusy ? 'Scanning Bill (OCR)...' : 'AI Bill Scanner (OCR)'}
              <input
                type="file"
                className="hidden"
                accept="image/*,.txt,.csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleBillScan(f);
                }}
              />
            </label>
          </div>
          {ocrAlert && <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">{ocrAlert}</div>}
          <form onSubmit={(e) => { e.preventDefault(); addExpMut.mutate(); }} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Input placeholder="Expense Title" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} required />
            <Select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>
              <option value="Electricity">Electricity</option>
              <option value="Lift Maintenance">Lift Maintenance</option>
              <option value="Water Supply">Water Supply</option>
              <option value="Cleaning">Cleaning</option>
              <option value="Security">Security</option>
              <option value="Plumbing">Plumbing</option>
              <option value="Festival Expenses">Festival Expenses</option>
              <option value="Building Repairs">Building Repairs</option>
              <option value="Other Expenses">Other Expenses</option>
            </Select>
            <Input type="number" step="0.01" placeholder="Amount (INR)" value={expForm.amountRupees} onChange={(e) => setExpForm({ ...expForm, amountRupees: e.target.value })} required />
            <Input placeholder="Vendor Name" value={expForm.vendorName} onChange={(e) => setExpForm({ ...expForm, vendorName: e.target.value })} />
            <Input placeholder="Invoice #" value={expForm.invoiceNumber} onChange={(e) => setExpForm({ ...expForm, invoiceNumber: e.target.value })} />
            <Input placeholder="Description" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} required />
            <Button type="submit" className="sm:col-span-3 lg:col-span-6" disabled={addExpMut.isPending}>
              Submit Expense for Approval
            </Button>
          </form>
        </Card>
      )}

      <Card className="overflow-x-auto">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 font-semibold text-sm">Expenses Ledger</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
            <tr><th className="p-3">Code</th><th className="p-3">Title</th><th className="p-3">Category</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3">Date</th>{activeMembership?.role === 'MAIN_PRESIDENT' && <th className="p-3">Action</th>}</tr>
          </thead>
          <tbody className="divide-y">
            {expenses.map((e: any) => (
              <tr key={e._id}>
                <td className="p-3 font-mono text-xs">{e.transactionCode}</td>
                <td className="p-3 font-medium">{e.title}</td>
                <td className="p-3">{e.category}</td>
                <td className="p-3 font-semibold">{formatINR(e.amountPaise)}</td>
                <td className="p-3"><Badge tone={e.approvalStatus === 'PAID' || e.approvalStatus === 'APPROVED' ? 'emerald' : e.approvalStatus === 'REJECTED' || e.approvalStatus === 'REVERSED' ? 'red' : 'amber'}>{e.approvalStatus}</Badge></td>
                <td className="p-3 text-xs">{formatDateIST(e.expenseDate)}</td>
                {activeMembership?.role === 'MAIN_PRESIDENT' && (
                  <td className="p-3">
                    {['APPROVED', 'PAID'].includes(e.approvalStatus) && e.amountPaise > 0 && (
                      <Button size="sm" variant="ghost" onClick={() => reverseMut.mutate(e._id)}>Reverse</Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="overflow-x-auto">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 font-semibold text-sm">Received Income Summary</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs text-slate-500">
            <tr><th className="p-3">Title</th><th className="p-3">Category</th><th className="p-3">Amount</th><th className="p-3">Date</th></tr>
          </thead>
          <tbody className="divide-y">
            {incomes.slice(0, 20).map((i: any) => (
              <tr key={i._id}>
                <td className="p-3 font-medium">{i.title}</td>
                <td className="p-3">{i.category}</td>
                <td className="p-3 font-semibold text-emerald-600">{formatINR(i.amountPaise)}</td>
                <td className="p-3 text-xs">{formatDateIST(i.receivedDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// 3. EXPENSE & PAYMENT APPROVALS PAGE
export function ApprovalsPage() {
  const qc = useQueryClient();
  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ['pending-expenses'],
    queryFn: async () => (await api.get('/expenses?approvalStatus=PENDING_APPROVAL')).data.data,
  });
  const { data: payments = [] } = useQuery({
    queryKey: ['payments'],
    queryFn: async () => (await api.get('/payments')).data.data,
  });
  const [err, setErr] = useState('');

  const decideExp = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: string }) =>
      (await api.post(`/approvals/expenses/${id}`, { decision })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pending-expenses'] });
      qc.invalidateQueries({ queryKey: ['expenses'] });
      setErr('');
    },
    onError: (e: any) => setErr(e.response?.data?.message || 'Approval error'),
  });

  const verifyPay = useMutation({
    mutationFn: async ({ id, approve }: { id: string; approve: boolean }) =>
      (await api.post(`/payments/${id}/verify`, { approve })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payments'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
    },
  });

  if (isLoading) return <LoadingSkeleton />;
  const pendingPayments = payments.filter((p: any) => p.status === 'PENDING_VERIFICATION');

  return (
    <div className="space-y-6">
      <PageHeader title="Expense & Payment Approvals" subtitle="Review pending wing/society expenses and verify offline payment proofs." />
      {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}

      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Pending Expense Approvals ({expenses.length})</h3>
        {expenses.length === 0 ? (
          <EmptyState title="No expenses awaiting approval" />
        ) : (
          <div className="space-y-3">
            {expenses.map((e: any) => (
              <div key={e._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                <div>
                  <p className="font-semibold text-sm">{e.title} ({formatINR(e.amountPaise)})</p>
                  <p className="text-xs text-slate-500">{e.category} • By {e.createdBy?.fullName || 'Admin'} {e.requiresIndependentApproval ? '• Independent Approval Required' : ''}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => decideExp.mutate({ id: e._id, decision: 'APPROVED' })}>Approve</Button>
                  <Button size="sm" onClick={() => decideExp.mutate({ id: e._id, decision: 'PAID' })}>Mark Paid</Button>
                  <Button size="sm" variant="danger" onClick={() => decideExp.mutate({ id: e._id, decision: 'REJECTED' })}>Reject</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h3 className="text-sm font-semibold mb-3">Pending Offline Payment Proofs ({pendingPayments.length})</h3>
        {pendingPayments.length === 0 ? (
          <EmptyState title="No offline payment proofs pending verification" />
        ) : (
          <div className="space-y-3">
            {pendingPayments.map((p: any) => (
              <div key={p._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                <div>
                  <p className="font-semibold text-sm">{formatINR(p.amountPaise)} via {p.paymentMethod} (Ref: {p.offlineReferenceNumber || 'N/A'})</p>
                  <p className="text-xs text-slate-500">Flat {p.flatId?.flatNumber} • {p.userId?.fullName}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => verifyPay.mutate({ id: p._id, approve: true })}>Verify</Button>
                  <Button size="sm" variant="danger" onClick={() => verifyPay.mutate({ id: p._id, approve: false })}>Reject</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// 4. REPORTS & EXPORTS PAGE
export function ReportsPage() {
  const downloadExport = async (type: string, format: 'csv' | 'xlsx' | 'pdf') => {
    const res = await api.get(`/reports/export?type=${type}&format=${format}`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}-report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial & Operational Reports"
        subtitle="Export verified MongoDB data to CSV, Excel (.xlsx), or PDF, or print directly."
        actions={<Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print View</Button>}
      />
      <div className="grid gap-4 md:grid-cols-3">
        {[
          { key: 'expenses', title: 'Expenses Statement', desc: 'Approved and paid society/wing expenses with categories and vendor details.' },
          { key: 'maintenance', title: 'Maintenance Collection', desc: 'Flat-wise invoices, paid amounts, and overdue balances.' },
          { key: 'complaints', title: 'Complaints & Resolution', desc: 'Complaint categories, priorities, and resolution statuses.' },
        ].map((r) => (
          <Card key={r.key} className="p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-bold text-navy-900 dark:text-white">{r.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{r.desc}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => downloadExport(r.key, 'csv')}>
                <FileText className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button size="sm" variant="outline" onClick={() => downloadExport(r.key, 'xlsx')}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
              </Button>
              <Button size="sm" onClick={() => downloadExport(r.key, 'pdf')}>
                <Download className="h-3.5 w-3.5" /> PDF
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
