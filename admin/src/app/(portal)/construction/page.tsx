'use client';

import React, { Suspense, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { HardHat, Plus, Calendar, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

function ConstructionProgressContent() {
  const searchParams = useSearchParams();
  const [filterProjectId, setFilterProjectId] = useState(() => searchParams.get('projectId') || '');
  const [data, setData] = useState<{ projectProgress: any[]; updates: any[] }>({
    projectProgress: [],
    updates: [],
  });
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    projectId: searchParams.get('projectId') || '',
    towerId: '',
    milestoneTitle: '',
    floorRange: '',
    progressPercent: 50,
    expectedCompletion: '2027-12',
    summary: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const qs = filterProjectId ? `?projectId=${filterProjectId}` : '';
      const [res, allProj] = await Promise.all([
        apiFetch<any>(`/operations/construction${qs}`),
        apiFetch<any[]>('/projects').catch(() => []),
      ]);
      setData(res);
      setProjects(allProj);
      if (res.projectProgress?.length > 0 && !form.projectId) {
        setForm((f) => ({ ...f, projectId: res.projectProgress[0].projectId }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load construction progress');
    } finally {
      setLoading(false);
    }
  }, [filterProjectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/operations/construction', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          towerId: form.towerId || undefined,
          progressPercent: Number(form.progressPercent),
        }),
      });
      setShowAdd(false);
      setForm((f) => ({ ...f, milestoneTitle: '', floorRange: '', summary: '' }));
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not post construction update');
    }
  };

  const selectedProj = data.projectProgress.find((p) => p.projectId === form.projectId);

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 rounded-xl bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-medium text-[#A02B2D] flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1D1E22]">Site Construction Progress</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Track site-by-site completion %, floor milestones, and expected handover dates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filterProjectId}
            onChange={(e) => setFilterProjectId(e.target.value)}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E6E2DA] bg-white text-sm"
          >
            <option value="">All Sites ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-primary text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Add Construction Update
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#6E6F73]">Loading construction progress...</div>
      ) : (
        <>
          {/* Site Progress Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {data.projectProgress.map((p) => (
              <div key={p.projectId} className="card-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] font-semibold text-[#A02B2D]">{p.code}</span>
                    <Link
                      href={`/projects/${p.projectId}`}
                      className="block text-base font-semibold hover:text-[#A02B2D] hover:underline"
                    >
                      {p.name}
                    </Link>
                    <div className="text-xs text-[#6E6F73]">{p.city}</div>
                  </div>
                  <span className="text-lg font-bold text-[#A02B2D] tabular-nums">
                    {p.overallProgressPercent}%
                  </span>
                </div>

                <div className="w-full h-2.5 rounded-full bg-[#EFECE6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#A02B2D] transition-all"
                    style={{ width: `${p.overallProgressPercent}%` }}
                  />
                </div>

                <div className="text-xs text-[#4B4B4D] flex items-center justify-between">
                  <span className="truncate font-medium">{p.latestMilestone}</span>
                  <span className="inline-flex items-center gap-1 text-[#6E6F73] shrink-0">
                    <Calendar className="w-3 h-3" /> {p.expectedCompletion || 'TBD'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Detailed Milestone Timeline */}
          <div className="card-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <HardHat className="w-4 h-4 text-[#A02B2D]" /> Recent Site Engineering Updates
            </h2>
            <div className="space-y-3">
              {data.updates.map((u) => (
                <div key={u.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-sm">
                      {u.project.name} {u.tower ? `(${u.tower.name})` : ''} — {u.milestoneTitle}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FBF2F2] text-[#A02B2D] text-xs font-bold tabular-nums">
                      {u.progressPercent}% Complete
                    </span>
                  </div>
                  <p className="text-xs text-[#4B4B4D]">{u.summary}</p>
                  <div className="text-[11px] text-[#6E6F73]">
                    {u.floorRange ? `${u.floorRange} • ` : ''}
                    Updated by {u.updatedByName || 'Site Engineer'} •{' '}
                    {new Date(u.createdAt).toLocaleDateString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Add Update Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Post Construction Milestone Update</h3>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddUpdate} className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Project *</label>
                <select
                  required
                  value={form.projectId}
                  onChange={(e) => setForm({ ...form, projectId: e.target.value, towerId: '' })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {data.projectProgress.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Tower (Optional)</label>
                <select
                  value={form.towerId}
                  onChange={(e) => setForm({ ...form, towerId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value="">All Towers</option>
                  {selectedProj?.towers?.map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Milestone Title *</label>
                <input
                  required
                  value={form.milestoneTitle}
                  onChange={(e) => setForm({ ...form, milestoneTitle: e.target.value })}
                  placeholder="e.g. 6th Floor Slab Completed"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Floor Range</label>
                <input
                  value={form.floorRange}
                  onChange={(e) => setForm({ ...form, floorRange: e.target.value })}
                  placeholder="e.g. Floors 1-6"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Completion % (0–100) *</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={form.progressPercent}
                  onChange={(e) => setForm({ ...form, progressPercent: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Work Summary *</label>
                <textarea
                  required
                  rows={3}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Publish Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ConstructionProgressPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#6E6F73]">Loading construction progress...</div>}>
      <ConstructionProgressContent />
    </Suspense>
  );
}
