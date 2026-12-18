'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Filter, Download, Eye, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatCurrencyINR, LEAD_PRIORITY_LABELS, LeadPriority } from '@/shared';

export default function SegmentsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [stages, setStages] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [result, setResult] = useState<{ totalMatched: number; uniqueCustomers: number; results: any[] }>({
    totalMatched: 0,
    uniqueCustomers: 0,
    results: [],
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [filters, setFilters] = useState({
    projectId: '',
    city: '',
    unitType: '',
    stage: '',
    priority: '',
    sourceCode: '',
    customerType: '',
    budgetMin: '',
    budgetMax: '',
    crossSiteOnly: false,
  });

  useEffect(() => {
    Promise.all([
      apiFetch<any[]>('/projects'),
      apiFetch<any[]>('/pipeline/stages'),
      apiFetch<any[]>('/crm/sources'),
    ])
      .then(([p, st, sr]) => {
        setProjects(p);
        setStages(st);
        setSources(sr);
      })
      .catch(() => {});
  }, []);

  const runSegment = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const qs = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== '' && v !== false) qs.set(k, String(v));
      });
      const res = await apiFetch<any>(`/operations/segments?${qs.toString()}`);
      setResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to filter customer segments');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    runSegment();
  }, [runSegment]);

  const exportCsv = () => {
    const header = 'CustomerCode,Name,Phone,Email,City,Project,Config,Stage,Priority,Source\n';
    const rows = result.results
      .map((r) =>
        [
          r.customer.customerCode,
          `"${r.customer.fullName}"`,
          r.customer.primaryPhone,
          r.customer.email || '',
          r.customer.city || '',
          `"${r.project.name}"`,
          r.preferredUnitType || '',
          r.stage,
          r.priority,
          r.source.name,
        ].join(','),
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `customer-segment-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 rounded-xl bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-medium text-[#A02B2D]">
          {errorMsg}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1D1E22]">Customer Segmentation Filter</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Find buyers easily by budget, city, configuration (1BHK–4BHK), project interest, stage, or source.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={result.results.length === 0}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl btn-primary text-sm font-semibold disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          Export Segment CSV ({result.results.length})
        </button>
      </div>

      {/* Simple Multi-Filter Card */}
      <div className="card-surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1D1E22]">
          <Filter className="w-4 h-4 text-[#A02B2D]" />
          <span>Select Buyer Criteria</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <select
            value={filters.projectId}
            onChange={(e) => setFilters({ ...filters, projectId: e.target.value })}
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <input
            value={filters.city}
            onChange={(e) => setFilters({ ...filters, city: e.target.value })}
            placeholder="City (e.g. Surat, Ahmedabad)"
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA]"
          />

          <select
            value={filters.unitType}
            onChange={(e) => setFilters({ ...filters, unitType: e.target.value })}
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
          >
            <option value="">All Property / Unit Types</option>
            <option value="1BHK">1BHK</option>
            <option value="2BHK">2BHK</option>
            <option value="3BHK">3BHK</option>
            <option value="4BHK">4BHK</option>
            <option value="PENTHOUSE">Penthouse</option>
            <option value="COMMERCIAL">Commercial</option>
            <option value="PLOT">Plot</option>
            <option value="INDUSTRIAL">Industrial</option>
          </select>

          <select
            value={filters.stage}
            onChange={(e) => setFilters({ ...filters, stage: e.target.value })}
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
          >
            <option value="">All Pipeline Stages</option>
            {stages.map((s) => (
              <option key={s.code} value={s.code}>
                #{s.order} {s.name}
              </option>
            ))}
          </select>

          <select
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
          >
            <option value="">All Interest Statuses</option>
            {Object.values(LeadPriority).map((p) => (
              <option key={p} value={p}>
                {LEAD_PRIORITY_LABELS[p] || p}
              </option>
            ))}
          </select>

          <select
            value={filters.sourceCode}
            onChange={(e) => setFilters({ ...filters, sourceCode: e.target.value })}
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
          >
            <option value="">All Lead Sources</option>
            {sources.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>

          <input
            type="number"
            value={filters.budgetMin}
            onChange={(e) => setFilters({ ...filters, budgetMin: e.target.value })}
            placeholder="Min Budget (INR)"
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA]"
          />

          <input
            type="number"
            value={filters.budgetMax}
            onChange={(e) => setFilters({ ...filters, budgetMax: e.target.value })}
            placeholder="Max Budget (INR)"
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA]"
          />

          <select
            value={filters.customerType}
            onChange={(e) => setFilters({ ...filters, customerType: e.target.value })}
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
          >
            <option value="">All Buyer Types</option>
            <option value="FIRST_TIME_BUYER">First-Time Buyer</option>
            <option value="UPGRADER">Upgrader</option>
            <option value="INVESTOR">Investor</option>
            <option value="NRI">NRI</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EFECE6]">
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={filters.crossSiteOnly}
              onChange={(e) => setFilters({ ...filters, crossSiteOnly: e.target.checked })}
              className="accent-[#B06D19] w-4 h-4"
            />
            <span>Cross-Site Repeat Visitors Only</span>
          </label>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FBF2F2] text-[#A02B2D]">
              <Users className="w-3.5 h-3.5" />
              {result.uniqueCustomers} Unique Customers ({result.totalMatched} Inquiries)
            </span>
            <button
              type="button"
              onClick={() =>
                setFilters({
                  projectId: '',
                  city: '',
                  unitType: '',
                  stage: '',
                  priority: '',
                  sourceCode: '',
                  customerType: '',
                  budgetMin: '',
                  budgetMax: '',
                  crossSiteOnly: false,
                })
              }
              className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] hover:bg-[#FAF9F6]"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="card-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-[#FAF9F6] text-xs font-semibold uppercase text-[#6E6F73]">
                <th className="py-3 px-4">Buyer</th>
                <th className="py-3 px-4">Project & Config</th>
                <th className="py-3 px-4">Budget</th>
                <th className="py-3 px-4">Stage &amp; Interest</th>
                <th className="py-3 px-4 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#6E6F73]">
                    Filtering customers...
                  </td>
                </tr>
              ) : result.results.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#6E6F73]">
                    No buyers match these filters.
                  </td>
                </tr>
              ) : (
                result.results.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4">
                      <div className="font-semibold">{r.customer.fullName}</div>
                      <div className="text-xs text-[#6E6F73]">
                        {r.customer.primaryPhone} • {r.customer.city || 'N/A'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{r.project.name}</div>
                      <div className="text-xs text-[#6E6F73]">
                        {r.preferredUnitType || 'Any'} • {r.source.name}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-xs font-semibold">
                      {r.budgetMax ? formatCurrencyINR(r.budgetMax) : 'TBD'}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="px-2 py-0.5 rounded bg-[#FBF2F2] text-[#A02B2D] font-semibold">
                        {stages.find((s) => s.code === r.stage)?.name || r.stage}
                      </span>{' '}
                      <span className="text-[#6E6F73]">
                        • {LEAD_PRIORITY_LABELS[r.priority] || r.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/crm/customers/${r.customer.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E6E2DA] text-xs font-semibold text-[#A02B2D] hover:border-[#A02B2D]"
                      >
                        <Eye className="w-3.5 h-3.5" /> 360°
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
