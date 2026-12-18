'use client';

import React, { Suspense, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Plus,
  Search,
  Upload,
  Download,
  AlertTriangle,
  Phone,
  Eye,
  X,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { LeadHistoryDrawer } from '@/components/LeadHistoryDrawer';
import {
  CrossSiteAlertBanner,
  CrossSiteCustomerSummary,
} from '@/components/CrossSiteAlertBanner';
import {
  PIPELINE_STAGE_LABELS,
  PipelineStage,
  LeadPriority,
  LEAD_PRIORITY_LABELS,
  PermissionCode,
} from '@/shared';

function LeadsContent() {
  const searchParams = useSearchParams();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission(PermissionCode.LEADS_CREATE);
  const canAssign = hasPermission(PermissionCode.LEADS_ASSIGN);
  const canImportExport = hasPermission(PermissionCode.LEADS_IMPORT_EXPORT);

  const [leads, setLeads] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [stages, setStages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [projectId, setProjectId] = useState(() => searchParams.get('projectId') || '');
  const [stage, setStage] = useState(() => searchParams.get('stage') || '');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [crossSiteOnly, setCrossSiteOnly] = useState(
    () => searchParams.get('crossSiteOnly') === 'true',
  );

  // Create Lead Modal
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    city: '',
    projectId: '',
    sourceCode: 'WALK_IN',
    priority: LeadPriority.INTERESTED as string,
    preferredUnitType: '3BHK',
    budgetMax: '',
    assignedToId: '',
    notesSummary: '',
  });
  const [lookupResult, setLookupResult] = useState<CrossSiteCustomerSummary | null>(null);
  const [createFeedback, setCreateFeedback] = useState<string | null>(null);

  // Import CSV Modal
  const [showImport, setShowImport] = useState(false);
  const [importProjectId, setImportProjectId] = useState('');
  const [csvText, setCsvText] = useState(
    'fullName,phone,email,city,sourceCode,priority,unitType,budgetMax\nAmit Kulkarni,9825099887,amit.k@example.com,Surat,WEBSITE,INTERESTED,3BHK,7500000',
  );
  const [importSummary, setImportSummary] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const qs = new URLSearchParams();
      if (projectId) qs.set('projectId', projectId);
      if (stage) qs.set('stage', stage);
      if (priorityFilter) qs.set('priority', priorityFilter);
      if (search) qs.set('search', search);
      if (crossSiteOnly) qs.set('crossSiteOnly', 'true');

      const [leadsRes, projRes, srcRes, empRes, stagesRes] = await Promise.all([
        apiFetch<any[]>(`/crm/leads?${qs.toString()}`),
        apiFetch<any[]>('/projects'),
        apiFetch<any[]>('/crm/sources'),
        apiFetch<any[]>('/employees'),
        apiFetch<any[]>('/pipeline/stages'),
      ]);
      setLeads(leadsRes);
      setProjects(projRes);
      setSources(srcRes);
      setEmployees(empRes);
      setStages(stagesRes);
      if (projRes.length > 0 && !form.projectId) {
        setForm((f) => ({ ...f, projectId: projRes[0].id }));
        setImportProjectId(projRes[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load leads');
    } finally {
      setLoading(false);
    }
  }, [projectId, stage, priorityFilter, search, crossSiteOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const checkCrossSite = async (phoneVal: string, emailVal: string) => {
    if (!phoneVal && !emailVal) return;
    try {
      const qs = new URLSearchParams();
      if (phoneVal) qs.set('phone', phoneVal);
      if (emailVal) qs.set('email', emailVal);
      const res = await apiFetch<{ found: boolean; customer: CrossSiteCustomerSummary | null }>(
        `/crm/customers/lookup?${qs.toString()}`,
      );
      setLookupResult(res.found ? res.customer : null);
      if (res.found && res.customer && !form.fullName) {
        setForm((f) => ({ ...f, fullName: res.customer!.fullName, email: res.customer!.email || f.email }));
      }
    } catch {
      // ignore lookup error during typing
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateFeedback(null);
    try {
      const res = await apiFetch<any>('/crm/leads', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          budgetMax: form.budgetMax ? Number(form.budgetMax) : undefined,
          assignedToId: form.assignedToId || undefined,
        }),
      });

      if (res.duplicateDetected) {
        setCreateFeedback(res.message);
        return;
      }

      setShowCreate(false);
      setLookupResult(null);
      setForm((f) => ({ ...f, fullName: '', phone: '', email: '', notesSummary: '' }));
      loadData();
    } catch (err: any) {
      setCreateFeedback(err?.message || 'Could not save lead');
    }
  };

  const handleAssign = async (leadId: string, assignedToId: string) => {
    if (!assignedToId) return;
    setErrorMsg('');
    try {
      await apiFetch(`/crm/leads/${leadId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedToId }),
      });
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not assign lead');
    }
  };

  const handlePriority = async (leadId: string, priority: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/crm/leads/${leadId}/priority`, {
        method: 'PATCH',
        body: JSON.stringify({ priority }),
      });
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update priority');
    }
  };

  const handleExportCsv = async () => {
    setErrorMsg('');
    try {
      const qs = projectId ? `?projectId=${projectId}` : '';
      const csv = await apiFetch<string>(`/crm/leads/export${qs}`);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shyam-group-leads-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorMsg(err?.message || 'CSV export failed');
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await apiFetch('/crm/leads/import', {
        method: 'POST',
        body: JSON.stringify({ projectId: importProjectId, csvText }),
      });
      setImportSummary(res);
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'CSV import failed');
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-medium text-[#A02B2D] flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Centralized CRM & Leads</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Unique Customer IDs across all 15+ sites with automatic Cross-Site & duplicate detection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canImportExport && (
            <>
              <button
                type="button"
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF9F6] text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" />
                Import CSV
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF9F6] text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setCreateFeedback(null);
                setLookupResult(null);
                setShowCreate(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A02B2D] hover:bg-[#822022] text-white text-xs font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              Add New Lead
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card-surface rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#6E6F73] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, Customer ID (SG-CUST-...), Lead ID..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E6E2DA] text-sm outline-none focus:border-[#A02B2D]"
          />
        </div>

        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#E6E2DA] text-sm bg-white"
        >
          <option value="">All Accessible Sites ({projects.length})</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.city})
            </option>
          ))}
        </select>

        <select
          value={stage}
          onChange={(e) => setStage(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#E6E2DA] text-sm bg-white"
        >
          <option value="">All Pipeline Stages</option>
          {stages.length > 0
            ? stages.map((st) => (
                <option key={st.code} value={st.code}>
                  #{st.order} {st.name}
                </option>
              ))
            : Object.values(PipelineStage).map((st) => (
                <option key={st} value={st}>
                  {PIPELINE_STAGE_LABELS[st]}
                </option>
              ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#E6E2DA] text-sm bg-white"
        >
          <option value="">All Interest Statuses</option>
          {Object.values(LeadPriority).map((p) => (
            <option key={p} value={p}>
              {LEAD_PRIORITY_LABELS[p] || p}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={crossSiteOnly}
            onChange={(e) => setCrossSiteOnly(e.target.checked)}
            className="accent-[#B06D19]"
          />
          <span>Cross-Site Revisits Only</span>
        </label>

        <button
          type="button"
          onClick={loadData}
          className="p-2 rounded-lg border border-[#E6E2DA] hover:bg-[#FAF9F6]"
          title="Refresh"
        >
          <RefreshCw className="w-4 h-4 text-[#6E6F73]" />
        </button>
      </div>

      {/* Leads Table */}
      <div className="card-surface rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6E2DA] bg-[#FAF9F6] text-[11px] font-semibold uppercase tracking-wider text-[#6E6F73]">
                <th className="py-3 px-4">IDs & Customer</th>
                <th className="py-3 px-4">Project / Site</th>
                <th className="py-3 px-4">Pipeline Stage</th>
                <th className="py-3 px-4">Interest &amp; Source</th>
                <th className="py-3 px-4">Assigned To</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#6E6F73]">
                    Loading leads...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#6E6F73]">
                    No leads match your current filters.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => setActiveLeadId(lead.id)}
                    className="hover:bg-[#FAF9F6] transition cursor-pointer"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#A02B2D] hover:underline">{lead.customer.fullName}</span>
                        {lead.isCrossSiteRevisit && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF6EA] border border-[#B06D19]/30 text-[10px] font-semibold text-[#8A530F]">
                            <AlertTriangle className="w-3 h-3" />
                            Cross-Site Revisit
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-xs text-[#6E6F73]">
                        <span className="font-mono text-[11px] text-[#A02B2D] font-semibold">
                          {lead.customer.customerCode}
                        </span>
                        <span>•</span>
                        <span className="font-mono text-[11px]">{lead.leadCode}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {lead.customer.primaryPhone}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#1D1E22]">{lead.project.name}</div>
                      <div className="text-xs text-[#6E6F73]">{lead.preferredUnitType || 'Any Config'}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FBF2F2] text-[#A02B2D]">
                        {stages.find((s) => s.code === lead.stage)?.name ||
                          PIPELINE_STAGE_LABELS[lead.stage as PipelineStage] ||
                          lead.stage}
                      </span>
                    </td>
                    <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={lead.priority}
                        onChange={(e) => handlePriority(lead.id, e.target.value)}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border border-[#E6E2DA] ${
                          lead.priority === LeadPriority.INTERESTED
                            ? 'bg-[#EEF7F2] text-[#1E6B4B]'
                            : lead.priority === LeadPriority.CALL_LATER
                            ? 'bg-[#FDF6EA] text-[#9F5D14]'
                            : 'bg-[#F1F0ED] text-[#5B5C60]'
                        }`}
                      >
                        {Object.values(LeadPriority).map((p) => (
                          <option key={p} value={p}>
                            {LEAD_PRIORITY_LABELS[p] || p}
                          </option>
                        ))}
                      </select>
                      <div className="text-xs text-[#6E6F73] mt-1">{lead.source.name}</div>
                    </td>
                    <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                      <select
                        disabled={!canAssign}
                        value={lead.assignedTo?.id || ''}
                        onChange={(e) => handleAssign(lead.id, e.target.value)}
                        className="text-xs border border-[#E6E2DA] rounded-md px-2 py-1.5 bg-white max-w-[160px] disabled:opacity-70"
                      >
                        <option value="">Unassigned</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.fullName}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setActiveLeadId(lead.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FBF2F2] text-xs font-semibold text-[#A02B2D] hover:bg-[#A02B2D] hover:text-white transition"
                      >
                        History & Notes
                      </button>
                      <Link
                        href={`/crm/customers/${lead.customer.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] hover:border-[#A02B2D] text-xs font-semibold text-[#1D1E22] transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        360°
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Lead Modal with Live Cross-Site Lookup */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-lg font-semibold">Add New Lead (Cross-Site Auto-Check)</h2>
                <p className="text-xs text-[#6E6F73]">
                  Enter phone or email first to automatically detect prior visits across all 15+ sites.
                </p>
              </div>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {lookupResult && (
              <CrossSiteAlertBanner
                customer={lookupResult}
                onOpen360={(cid) => window.open(`/crm/customers/${cid}`, '_blank')}
              />
            )}

            {createFeedback && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                {createFeedback}
              </div>
            )}

            <form onSubmit={handleCreateLead} className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Phone Number *</label>
                <div className="flex gap-1.5">
                  <input
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    onBlur={() => checkCrossSite(form.phone, form.email)}
                    placeholder="e.g. 9825011223"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                  <button
                    type="button"
                    onClick={() => checkCrossSite(form.phone, form.email)}
                    className="px-2.5 py-2 rounded-lg bg-[#FDF6EA] border border-[#B06D19]/30 text-xs font-semibold text-[#8A530F]"
                  >
                    Check
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Customer Full Name *</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  onBlur={() => checkCrossSite(form.phone, form.email)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Target Project / Site *</label>
                <select
                  required
                  value={form.projectId}
                  onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Lead Source *</label>
                <select
                  value={form.sourceCode}
                  onChange={(e) => setForm({ ...form, sourceCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {sources.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Lead Status / Interest</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {Object.values(LeadPriority).map((p) => (
                    <option key={p} value={p}>
                      {LEAD_PRIORITY_LABELS[p] || p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Configuration</label>
                <select
                  value={form.preferredUnitType}
                  onChange={(e) => setForm({ ...form, preferredUnitType: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value="1BHK">1BHK</option>
                  <option value="2BHK">2BHK</option>
                  <option value="3BHK">3BHK</option>
                  <option value="4BHK">4BHK</option>
                  <option value="PENTHOUSE">Penthouse</option>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="PLOT">Plot</option>
                  <option value="INDUSTRIAL">Industrial</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Assign Executive</label>
                <select
                  value={form.assignedToId}
                  onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value="">Auto / Unassigned</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">Initial Notes / Budget</label>
                <textarea
                  rows={2}
                  value={form.notesSummary}
                  onChange={(e) => setForm({ ...form, notesSummary: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  placeholder="Requirement details, budget discussion..."
                />
              </div>

              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#A02B2D] text-white text-xs font-semibold hover:bg-[#822022]"
                >
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-semibold">Bulk Lead Import (CSV with Deduplication)</h2>
              <button type="button" onClick={() => setShowImport(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleImportCsv} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Target Project</label>
                <select
                  value={importProjectId}
                  onChange={(e) => setImportProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">CSV Content</label>
                <textarea
                  rows={6}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#E6E2DA] font-mono text-xs"
                />
              </div>

              {importSummary && (
                <div className="p-3 rounded-lg bg-[#FBF2F2] text-xs space-y-1">
                  <div className="font-semibold text-[#A02B2D]">Import Summary</div>
                  <div>
                    Total Rows: {importSummary.totalRows} • Created: {importSummary.created} • Cross-Site Revisits:{' '}
                    {importSummary.crossSiteRevisits} • Duplicates Skipped: {importSummary.duplicatesSkipped}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImport(false)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#A02B2D] text-white text-xs font-semibold"
                >
                  Run Import
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <LeadHistoryDrawer
        leadId={activeLeadId}
        onClose={() => setActiveLeadId(null)}
        onUpdated={loadData}
      />
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#6E6F73]">Loading leads...</div>}>
      <LeadsContent />
    </Suspense>
  );
}
