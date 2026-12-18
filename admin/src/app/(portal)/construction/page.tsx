'use client';

import React, { Suspense, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  HardHat,
  Plus,
  Calendar,
  X,
  CheckCircle2,
  UserCheck,
  Trash2,
  Layers,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PermissionCode } from '@/shared';

function getProgressBarColor(percent: number) {
  if (percent >= 75) return 'bg-[#1E6B4B]';
  if (percent >= 35) return 'bg-[#B06D19]';
  return 'bg-[#A02B2D]';
}

function ConstructionProgressContent() {
  const searchParams = useSearchParams();
  const { user, hasPermission } = useAuth();

  const [filterProjectId, setFilterProjectId] = useState(() => searchParams.get('projectId') || '');
  const [selectedProjectId, setSelectedProjectId] = useState(() => searchParams.get('projectId') || '');
  const [data, setData] = useState<{
    projectProgress: any[];
    updates: any[];
    contractors?: any[];
  }>({
    projectProgress: [],
    updates: [],
    contractors: [],
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Local draft edits per milestone so sliding/stepping doesn't reload the page
  const [stageDrafts, setStageDrafts] = useState<
    Record<string, { completedUnitsWork?: number; completionPercent?: number; note?: string }>
  >({});
  const [savingStageId, setSavingStageId] = useState<string | null>(null);
  const [savedStageMsg, setSavedStageMsg] = useState<Record<string, string>>({});

  // Add Custom Construction Stage Modal (Admin / PM)
  const [showAddStage, setShowAddStage] = useState(false);
  const [stageForm, setStageForm] = useState({
    projectId: '',
    stageName: '',
    category: 'CIVIL',
    weightPercent: 10,
    totalUnitsWork: 100,
    unitLabel: '%',
  });

  const canManageStages = hasPermission(PermissionCode.CONSTRUCTION_MANAGE);
  const canUpdateWork =
    hasPermission(PermissionCode.CONSTRUCTION_UPDATE) ||
    canManageStages ||
    user?.roleCode === 'CONTRACTOR' ||
    user?.roleCode === 'HEAD_OFFICE';

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setErrorMsg('');
      try {
        const qs = filterProjectId ? `?projectId=${filterProjectId}` : '';
        const res = await apiFetch<any>(`/operations/construction${qs}`);
        setData(res);
        if (res.projectProgress?.length > 0) {
          setSelectedProjectId((prev) =>
            prev && res.projectProgress.some((p: any) => p.projectId === prev)
              ? prev
              : res.projectProgress[0].projectId,
          );
          setStageForm((f) => ({
            ...f,
            projectId: f.projectId || res.projectProgress[0].projectId,
          }));
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Failed to load construction progress');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [filterProjectId],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeSite =
    data.projectProgress.find((p) => p.projectId === selectedProjectId) ||
    data.projectProgress[0] ||
    null;

  const setDraft = (
    m: any,
    patch: { completedUnitsWork?: number; completionPercent?: number; note?: string },
  ) => {
    setStageDrafts((prev) => ({
      ...prev,
      [m.id]: {
        ...(prev[m.id] || {}),
        ...patch,
      },
    }));
  };

  const handleSaveStage = async (m: any, overridePatch?: { completedUnitsWork?: number; completionPercent?: number }) => {
    const draft = stageDrafts[m.id] || {};
    const payload: any = {};
    if (overridePatch?.completedUnitsWork !== undefined) {
      payload.completedUnitsWork = overridePatch.completedUnitsWork;
    } else if (overridePatch?.completionPercent !== undefined) {
      payload.completionPercent = overridePatch.completionPercent;
    } else if (draft.completedUnitsWork !== undefined) {
      payload.completedUnitsWork = draft.completedUnitsWork;
    } else if (draft.completionPercent !== undefined) {
      payload.completionPercent = draft.completionPercent;
    } else {
      payload.completionPercent = m.completionPercent;
    }
    if (draft.note?.trim()) payload.note = draft.note.trim();

    setErrorMsg('');
    setSavingStageId(m.id);
    try {
      const res = await apiFetch<any>(`/operations/construction/milestones/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      // Update UI state immediately in place without full page reload
      setData((prev) => ({
        ...prev,
        projectProgress: prev.projectProgress.map((p) => {
          if (p.projectId !== strProjId(m.projectId) && p.projectId !== activeSite?.projectId) {
            return p;
          }
          const updatedMilestones = (p.milestones || []).map((item: any) =>
            item.id === m.id ? res.milestone : item,
          );
          return {
            ...p,
            overallProgressPercent: res.overallProgressPercent,
            completedStagesCount: res.completedStagesCount,
            totalStagesCount: res.totalStagesCount,
            latestMilestone: res.milestone.stageName,
            milestones: updatedMilestones,
          };
        }),
        updates: res.updateLog
          ? [
              {
                ...res.updateLog,
                project: activeSite ? { id: activeSite.projectId, name: activeSite.name } : null,
              },
              ...prev.updates,
            ]
          : prev.updates,
      }));

      setStageDrafts((prev) => {
        const next = { ...prev };
        delete next[m.id];
        return next;
      });
      setSavedStageMsg((prev) => ({
        ...prev,
        [m.id]: `Updated (${res.overallProgressPercent}% Site Total)`,
      }));
      setTimeout(() => {
        setSavedStageMsg((prev) => {
          const next = { ...prev };
          delete next[m.id];
          return next;
        });
      }, 2500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update work stage');
    } finally {
      setSavingStageId(null);
    }
  };

  const handleAddStage = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/operations/construction/milestones', {
        method: 'POST',
        body: JSON.stringify({
          ...stageForm,
          projectId: stageForm.projectId || activeSite?.projectId,
          weightPercent: Number(stageForm.weightPercent),
          totalUnitsWork: Number(stageForm.totalUnitsWork),
        }),
      });
      setShowAddStage(false);
      setStageForm((f) => ({ ...f, stageName: '' }));
      loadData(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not add construction stage');
    }
  };

  const handleDeleteStage = async (stageId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/operations/construction/milestones/${stageId}`, { method: 'DELETE' });
      loadData(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not delete construction stage');
    }
  };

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
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-[#1D1E22]">
              Site Construction &amp; Auto Progress
            </h1>
            {user?.roleCode === 'CONTRACTOR' && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#EEF7F2] border border-[#BBDCCB] text-[#1E6B4B] text-xs font-semibold">
                Builder / Contractor Portal
              </span>
            )}
          </div>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Contractors &amp; site engineers update stage-by-stage work here; overall site progress bars update automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filterProjectId}
            onChange={(e) => {
              setFilterProjectId(e.target.value);
              if (e.target.value) setSelectedProjectId(e.target.value);
            }}
            className="min-h-[42px] px-3 py-2 rounded-xl border border-[#E6E2DA] bg-white text-xs font-semibold"
          >
            <option value="">All Accessible Sites ({data.projectProgress.length})</option>
            {data.projectProgress.map((p) => (
              <option key={p.projectId} value={p.projectId}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>

          {canManageStages && (
            <button
              type="button"
              onClick={() => {
                setStageForm((f) => ({
                  ...f,
                  projectId: activeSite?.projectId || f.projectId,
                }));
                setShowAddStage(true);
              }}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-primary text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Add Work Stage
            </button>
          )}
        </div>
      </div>

      {/* Parallel Contractor Access Info Strip */}
      <div className="card-surface rounded-xl p-4 bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <UserCheck className="w-4 h-4 text-[#1E6B4B] shrink-0" />
          <div>
            {user?.roleCode === 'CONTRACTOR' ? (
              <span className="text-[#1D1E22] font-medium">
                Signed in as <strong>{user.fullName}</strong> — update completed stages or floor counts below and the project progress bar recalculates automatically.
              </span>
            ) : (
              <span className="text-[#1D1E22]">
                <strong>Parallel Contractor Access:</strong>{' '}
                {data.contractors && data.contractors.length > 0
                  ? data.contractors
                      .map((c: any) => `${c.fullName} (${c.email})`)
                      .join(', ')
                  : 'Create a Contractor user in Staff & Roles to grant parallel site update access.'}
              </span>
            )}
          </div>
        </div>
        {user?.roleCode !== 'CONTRACTOR' && hasPermission(PermissionCode.EMPLOYEES_MANAGE) && (
          <Link
            href="/team"
            className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white font-semibold text-[#A02B2D] hover:border-[#A02B2D]"
          >
            Manage Contractor Accounts →
          </Link>
        )}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#6E6F73]">
          Loading construction stages...
        </div>
      ) : (
        <>
          {/* Site Auto-Progress Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {data.projectProgress.map((p) => {
              const isSelected = activeSite?.projectId === p.projectId;
              return (
                <button
                  key={p.projectId}
                  type="button"
                  onClick={() => setSelectedProjectId(p.projectId)}
                  className={`text-left card-surface rounded-2xl p-5 space-y-3 transition border-2 ${
                    isSelected
                      ? 'border-[#A02B2D] shadow-md bg-white'
                      : 'border-transparent hover:border-[#E6E2DA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-semibold text-[#A02B2D]">
                        {p.code}
                      </span>
                      <div className="text-base font-semibold text-[#1D1E22]">{p.name}</div>
                      <div className="text-xs text-[#6E6F73]">
                        {p.city} • {p.completedStagesCount}/{p.totalStagesCount} Stages Done
                      </div>
                    </div>
                    <span className="text-xl font-bold text-[#1D1E22] tabular-nums">
                      {p.overallProgressPercent}%
                    </span>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-[#EFECE6] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(
                        p.overallProgressPercent,
                      )}`}
                      style={{ width: `${p.overallProgressPercent}%` }}
                    />
                  </div>

                  <div className="text-xs text-[#4B4B4D] flex items-center justify-between gap-2">
                    <span className="truncate font-medium">Current: {p.latestMilestone}</span>
                    <span className="inline-flex items-center gap-1 text-[#6E6F73] shrink-0">
                      <Calendar className="w-3 h-3" /> {p.expectedCompletion || 'TBD'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Stage-by-Stage Work Checklist (Auto-Computes Site Progress Bar) */}
          {activeSite && (
            <div className="card-surface rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE6] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#A02B2D]" />
                    <h2 className="text-lg font-semibold text-[#1D1E22]">
                      {activeSite.name} — Stage-by-Stage Construction Checklist
                    </h2>
                  </div>
                  <p className="text-xs text-[#6E6F73] mt-0.5">
                    Updating any work stage automatically recalculates the site&apos;s overall completion bar ({activeSite.overallProgressPercent}%).
                  </p>
                </div>
                <div className="flex items-center gap-3 min-w-[200px]">
                  <div className="flex-1">
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>Auto Overall Progress</span>
                      <span className="text-[#A02B2D] tabular-nums">
                        {activeSite.overallProgressPercent}%
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-[#EFECE6] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(
                          activeSite.overallProgressPercent,
                        )}`}
                        style={{ width: `${activeSite.overallProgressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {(activeSite.milestones || []).map((m: any) => {
                  const draft = stageDrafts[m.id] || {};
                  const totalWork = Math.max(1, Number(m.totalUnitsWork || 100));
                  const isUnitCountMode = m.unitLabel && m.unitLabel !== '%';

                  const displayCompletedWork =
                    draft.completedUnitsWork !== undefined
                      ? draft.completedUnitsWork
                      : m.completedUnitsWork ?? 0;

                  const displayPercent =
                    draft.completionPercent !== undefined
                      ? draft.completionPercent
                      : draft.completedUnitsWork !== undefined
                      ? Math.min(100, Math.round((draft.completedUnitsWork / totalWork) * 100))
                      : m.completionPercent ?? 0;

                  const hasDraft =
                    draft.completedUnitsWork !== undefined ||
                    draft.completionPercent !== undefined ||
                    Boolean(draft.note?.trim());

                  return (
                    <div
                      key={m.id}
                      className={`p-4 rounded-xl border transition space-y-3 ${
                        displayPercent >= 100
                          ? 'bg-[#EEF7F2]/60 border-[#BBDCCB]'
                          : displayPercent > 0
                          ? 'bg-[#FDF6EA]/60 border-[#E7C996]'
                          : 'bg-[#FAF9F6] border-[#E6E2DA]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#6E6F73]">
                            #{m.order}
                          </span>
                          <span className="font-semibold text-sm text-[#1D1E22]">
                            {m.stageName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white border border-[#E6E2DA] text-[10px] font-semibold text-[#6E6F73]">
                            {m.category} • Weight {m.weightPercent}%
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs">
                          {savedStageMsg[m.id] && (
                            <span className="text-[#1E6B4B] font-semibold">
                              ✓ {savedStageMsg[m.id]}
                            </span>
                          )}
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold tabular-nums ${
                              displayPercent >= 100
                                ? 'bg-[#1E6B4B] text-white'
                                : displayPercent > 0
                                ? 'bg-[#B06D19] text-white'
                                : 'bg-[#E6E2DA] text-[#4B4B4D]'
                            }`}
                          >
                            {isUnitCountMode
                              ? `${displayCompletedWork}/${totalWork} ${m.unitLabel} (${displayPercent}%)`
                              : `${displayPercent}%`}
                          </span>
                          {canManageStages && (
                            <button
                              type="button"
                              onClick={() => handleDeleteStage(m.id)}
                              className="p-1 text-[#6E6F73] hover:text-[#A02B2D]"
                              title="Delete stage"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-white border border-[#E6E2DA] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-200 ${getProgressBarColor(
                            displayPercent,
                          )}`}
                          style={{ width: `${displayPercent}%` }}
                        />
                      </div>

                      {canUpdateWork && (
                        <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                          {isUnitCountMode ? (
                            <div className="flex items-center gap-1.5 bg-white border border-[#E6E2DA] rounded-lg px-2 py-1">
                              <span className="text-[#6E6F73] font-medium">
                                Completed {m.unitLabel}:
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft(m, {
                                    completedUnitsWork: Math.max(0, displayCompletedWork - 1),
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-[#E6E2DA] font-bold hover:bg-[#FAF9F6]"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={totalWork}
                                value={displayCompletedWork}
                                onChange={(e) =>
                                  setDraft(m, {
                                    completedUnitsWork: Math.min(
                                      totalWork,
                                      Math.max(0, Number(e.target.value)),
                                    ),
                                  })
                                }
                                className="w-12 text-center font-bold outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft(m, {
                                    completedUnitsWork: Math.min(
                                      totalWork,
                                      displayCompletedWork + 1,
                                    ),
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-[#E6E2DA] font-bold hover:bg-[#FAF9F6]"
                              >
                                +
                              </button>
                              <span className="text-[#6E6F73]">/ {totalWork}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                value={displayPercent}
                                onChange={(e) =>
                                  setDraft(m, { completionPercent: Number(e.target.value) })
                                }
                                className="flex-1 accent-[#A02B2D]"
                              />
                              {[25, 50, 75, 100].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => setDraft(m, { completionPercent: pct })}
                                  className={`px-2 py-1 rounded border font-semibold ${
                                    displayPercent === pct
                                      ? 'bg-[#A02B2D] text-white border-[#A02B2D]'
                                      : 'bg-white border-[#E6E2DA] text-[#4B4B4D]'
                                  }`}
                                >
                                  {pct === 100 ? '100% ✓' : `${pct}%`}
                                </button>
                              ))}
                            </div>
                          )}

                          <input
                            value={draft.note ?? ''}
                            onChange={(e) => setDraft(m, { note: e.target.value })}
                            placeholder="Short work note (optional)..."
                            className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                          />

                          <button
                            type="button"
                            disabled={savingStageId === m.id}
                            onClick={() => handleSaveStage(m)}
                            className={`px-3.5 py-1.5 rounded-lg font-semibold transition ${
                              hasDraft
                                ? 'btn-primary'
                                : 'border border-[#E6E2DA] bg-white text-[#4B4B4D] hover:border-[#A02B2D]'
                            }`}
                          >
                            {savingStageId === m.id ? 'Updating...' : 'Update Work'}
                          </button>

                          {displayPercent < 100 && (
                            <button
                              type="button"
                              disabled={savingStageId === m.id}
                              onClick={() =>
                                handleSaveStage(
                                  m,
                                  isUnitCountMode
                                    ? { completedUnitsWork: totalWork }
                                    : { completionPercent: 100 },
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EEF7F2] border border-[#BBDCCB] text-[#1E6B4B] font-semibold hover:bg-[#E1F2E8]"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Done
                            </button>
                          )}
                        </div>
                      )}

                      {(m.lastNote || m.lastUpdatedByName) && (
                        <div className="text-[11px] text-[#6E6F73]">
                          {m.lastNote ? `${m.lastNote} • ` : ''}
                          {m.lastUpdatedByName ? `Last updated by ${m.lastUpdatedByName}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Automatic Engineering & Contractor Activity Log */}
          <div className="card-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <HardHat className="w-4 h-4 text-[#A02B2D]" /> Automatic Work Progress Timeline
            </h2>
            {data.updates.length === 0 ? (
              <p className="text-xs text-[#6E6F73]">
                No stage updates logged yet. Updating any work stage above logs progress automatically.
              </p>
            ) : (
              <div className="space-y-3">
                {data.updates.slice(0, 20).map((u) => (
                  <div
                    key={u.id}
                    className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-sm">
                        {u.project?.name} {u.tower ? `(${u.tower.name})` : ''} — {u.milestoneTitle}
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FBF2F2] text-[#A02B2D] text-xs font-bold tabular-nums">
                        Site Overall: {u.progressPercent}%
                      </span>
                    </div>
                    <p className="text-xs text-[#4B4B4D]">{u.summary}</p>
                    <div className="text-[11px] text-[#6E6F73]">
                      {u.floorRange ? `${u.floorRange} • ` : ''}
                      Updated by {u.updatedByName || 'Contractor'} •{' '}
                      {new Date(u.createdAt).toLocaleDateString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Add Custom Construction Work Stage Modal (Admin / PM) */}
      {showAddStage && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Add Construction Work Stage</h3>
              <button type="button" onClick={() => setShowAddStage(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddStage} className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Project *</label>
                <select
                  required
                  value={stageForm.projectId}
                  onChange={(e) => setStageForm({ ...stageForm, projectId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {data.projectProgress.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Stage / Work Name *</label>
                <input
                  required
                  value={stageForm.stageName}
                  onChange={(e) => setStageForm({ ...stageForm, stageName: e.target.value })}
                  placeholder="e.g. Lift & Solar Installation"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category</label>
                <select
                  value={stageForm.category}
                  onChange={(e) => setStageForm({ ...stageForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value="CIVIL">Civil</option>
                  <option value="STRUCTURE">Structure</option>
                  <option value="MEP">MEP (Electrical/Plumbing)</option>
                  <option value="FINISHING">Finishing</option>
                  <option value="HANDOVER">Handover</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Weightage (%)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={stageForm.weightPercent}
                  onChange={(e) =>
                    setStageForm({ ...stageForm, weightPercent: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit Label</label>
                <select
                  value={stageForm.unitLabel}
                  onChange={(e) =>
                    setStageForm({
                      ...stageForm,
                      unitLabel: e.target.value,
                      totalUnitsWork: e.target.value === '%' ? 100 : 5,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value="%">Percentage (%)</option>
                  <option value="Floors">Floors</option>
                  <option value="Blocks">Blocks</option>
                  <option value="Units">Units</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Total Target ({stageForm.unitLabel})</label>
                <input
                  type="number"
                  min={1}
                  value={stageForm.totalUnitsWork}
                  onChange={(e) =>
                    setStageForm({ ...stageForm, totalUnitsWork: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddStage(false)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Add Stage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function strProjId(val: any): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  return String(val);
}

export default function ConstructionProgressPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-[#6E6F73]">
          Loading construction progress...
        </div>
      }
    >
      <ConstructionProgressContent />
    </Suspense>
  );
}
