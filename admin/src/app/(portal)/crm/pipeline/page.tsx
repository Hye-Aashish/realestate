'use client';

import React, { Suspense, useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Phone,
  X,
  Plus,
  GripVertical,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Settings2,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { LeadHistoryDrawer } from '@/components/LeadHistoryDrawer';
import { LEAD_PRIORITY_LABELS, LeadPriority, PermissionCode } from '@/shared';

interface StageConfig {
  id: string;
  code: string;
  name: string;
  order: number;
  color: string;
  isDefault: boolean;
  isTerminalWon: boolean;
  isTerminalLost: boolean;
  leadCount?: number;
}

const STAGE_COLORS = [
  '#A02B2D',
  '#4B4B4D',
  '#25537B',
  '#1E6B4B',
  '#B06D19',
  '#7A4E1D',
  '#822022',
  '#14532D',
  '#6E6F73',
];

function SalesPipelineContent() {
  const searchParams = useSearchParams();
  const { hasPermission } = useAuth();
  const canManageStages = hasPermission(PermissionCode.LEADS_ASSIGN);
  const [stages, setStages] = useState<StageConfig[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [projectId, setProjectId] = useState(() => searchParams.get('projectId') || '');
  const [search, setSearch] = useState('');

  // Mouse Drag & Drop state (supports dragging either a LEAD card or a STAGE column)
  const [draggedLead, setDraggedLead] = useState<{ id: string; fromStage: string } | null>(null);
  const [draggedStageId, setDraggedStageId] = useState<string | null>(null);
  const [dropTargetStageCode, setDropTargetStageCode] = useState<string | null>(null);
  const [dropTargetColumnId, setDropTargetColumnId] = useState<string | null>(null);

  // Lost Reason Modal
  const [lostPrompt, setLostPrompt] = useState<{ leadId: string; stageCode: string } | null>(null);
  const [lostReason, setLostReason] = useState('');

  // Stage Create / Edit Modal
  const [stageModal, setStageModal] = useState<{
    mode: 'create' | 'edit';
    stage?: StageConfig;
  } | null>(null);
  const [stageForm, setStageForm] = useState({
    name: '',
    order: 1,
    color: '#A02B2D',
    isDefault: false,
    isTerminalWon: false,
    isTerminalLost: false,
  });

  // Manage Stages Drawer/Modal (Reorder, Edit, Delete)
  const [showManageStages, setShowManageStages] = useState(false);

  // Delete Stage Modal (with optional lead migration)
  const [deleteTarget, setDeleteTarget] = useState<StageConfig | null>(null);
  const [moveToStageCode, setMoveToStageCode] = useState('');
  const [stageError, setStageError] = useState('');
  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);

  const boardScrollRef = React.useRef<HTMLDivElement | null>(null);

  const loadAll = useCallback(async () => {
    setErrorMsg('');
    try {
      const qs = new URLSearchParams();
      if (projectId) qs.set('projectId', projectId);
      if (search.trim()) qs.set('search', search.trim());

      const [stagesRes, leadsRes, projRes] = await Promise.all([
        apiFetch<StageConfig[]>('/pipeline/stages'),
        apiFetch<any[]>(`/crm/leads?${qs.toString()}`),
        apiFetch<any[]>('/projects'),
      ]);
      setStages(stagesRes);
      setLeads(leadsRes);
      setProjects(projRes);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load pipeline');
    } finally {
      setLoading(false);
    }
  }, [projectId, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // ==================== LEAD MOVE (DRAG OR DROPDOWN) ====================

  const commitMoveLead = async (leadId: string, nextStageCode: string, reason?: string) => {
    const targetStage = stages.find((s) => s.code === nextStageCode);
    if (targetStage?.isTerminalLost && !reason) {
      setLostPrompt({ leadId, stageCode: nextStageCode });
      setLostReason('');
      return;
    }

    // Optimistic UI update so drag & drop feels instantaneous
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, stage: nextStageCode } : l)),
    );

    try {
      await apiFetch(`/crm/leads/${leadId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStageCode, lostReason: reason }),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not move lead stage');
      loadAll();
    }
  };

  const confirmLost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lostPrompt || !lostReason.trim()) return;
    const { leadId, stageCode } = lostPrompt;
    setLostPrompt(null);
    await commitMoveLead(leadId, stageCode, lostReason.trim());
    setLostReason('');
  };

  // ==================== LEAD DRAG HANDLERS ====================

  const handleLeadDragStart = (e: React.DragEvent, leadId: string, fromStage: string) => {
    e.stopPropagation();
    setDraggedStageId(null);
    setDraggedLead({ id: leadId, fromStage });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `LEAD:${leadId}`);
  };

  const handleColumnDragOver = (e: React.DragEvent, stage: StageConfig) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedLead && dropTargetStageCode !== stage.code) {
      setDropTargetStageCode(stage.code);
    } else if (draggedStageId && draggedStageId !== stage.id && dropTargetColumnId !== stage.id) {
      setDropTargetColumnId(stage.id);
    }
  };

  const handleColumnDrop = async (e: React.DragEvent, targetStage: StageConfig) => {
    e.preventDefault();
    if (draggedLead) {
      const { id, fromStage } = draggedLead;
      setDraggedLead(null);
      setDropTargetStageCode(null);
      if (fromStage !== targetStage.code) {
        await commitMoveLead(id, targetStage.code);
      }
      return;
    }

    if (draggedStageId && draggedStageId !== targetStage.id) {
      const fromIdx = stages.findIndex((s) => s.id === draggedStageId);
      const toIdx = stages.findIndex((s) => s.id === targetStage.id);
      setDraggedStageId(null);
      setDropTargetColumnId(null);
      if (fromIdx === -1 || toIdx === -1) return;

      const nextOrder = [...stages];
      const [moved] = nextOrder.splice(fromIdx, 1);
      nextOrder.splice(toIdx, 0, moved);
      const reindexed = nextOrder.map((s, idx) => ({ ...s, order: idx + 1 }));
      setStages(reindexed);

      const updated = await apiFetch<StageConfig[]>('/pipeline/stages/reorder', {
        method: 'PUT',
        body: JSON.stringify({ stageIds: reindexed.map((s) => s.id) }),
      });
      setStages(updated);
    }
  };

  // ==================== STAGE CRUD HANDLERS ====================

  const openCreateStage = (defaultPos?: number) => {
    setStageError('');
    setStageForm({
      name: '',
      order: defaultPos ?? stages.length + 1,
      color: '#A02B2D',
      isDefault: false,
      isTerminalWon: false,
      isTerminalLost: false,
    });
    setStageModal({ mode: 'create' });
  };

  const openEditStage = (stage: StageConfig) => {
    setStageError('');
    setStageForm({
      name: stage.name,
      order: stage.order,
      color: stage.color || '#A02B2D',
      isDefault: stage.isDefault,
      isTerminalWon: stage.isTerminalWon,
      isTerminalLost: stage.isTerminalLost,
    });
    setStageModal({ mode: 'edit', stage });
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    setStageError('');
    try {
      if (stageModal?.mode === 'create') {
        const updated = await apiFetch<StageConfig[]>('/pipeline/stages', {
          method: 'POST',
          body: JSON.stringify({
            ...stageForm,
            order: Number(stageForm.order),
          }),
        });
        setStages(updated);
      } else if (stageModal?.mode === 'edit' && stageModal.stage) {
        const updated = await apiFetch<StageConfig[]>(`/pipeline/stages/${stageModal.stage.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...stageForm,
            order: Number(stageForm.order),
          }),
        });
        setStages(updated);
      }
      setStageModal(null);
    } catch (err: any) {
      setStageError(err.message || 'Could not save stage');
    }
  };

  const moveStageStep = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= stages.length) return;
    const next = [...stages];
    const [item] = next.splice(idx, 1);
    next.splice(targetIdx, 0, item);
    const reindexed = next.map((s, i) => ({ ...s, order: i + 1 }));
    setStages(reindexed);
    const updated = await apiFetch<StageConfig[]>('/pipeline/stages/reorder', {
      method: 'PUT',
      body: JSON.stringify({ stageIds: reindexed.map((s) => s.id) }),
    });
    setStages(updated);
  };

  const openDeleteStage = (stage: StageConfig) => {
    setStageError('');
    const otherStages = stages.filter((s) => s.id !== stage.id);
    setMoveToStageCode(otherStages[0]?.code || '');
    setDeleteTarget(stage);
  };

  const confirmDeleteStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setStageError('');
    try {
      const qs = moveToStageCode ? `?moveTo=${encodeURIComponent(moveToStageCode)}` : '';
      const updated = await apiFetch<StageConfig[]>(`/pipeline/stages/${deleteTarget.id}${qs}`, {
        method: 'DELETE',
      });
      setStages(updated);
      setDeleteTarget(null);
      loadAll();
    } catch (err: any) {
      setStageError(err.message || 'Delete failed');
    }
  };

  const scrollBoard = (delta: number) => {
    boardScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#F8F6F2]">
      {/* Full-Width Compact Toolbar */}
      {errorMsg && (
        <div className="shrink-0 bg-[#FBF2F2] border-b border-[#E8C5C6] px-4 md:px-6 py-2 text-xs font-medium text-[#A02B2D] flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <div className="shrink-0 bg-white border-b border-[#E6E2DA] px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg md:text-xl font-semibold text-[#1D1E22]">
                Sales Pipeline ({stages.length} Stages)
              </h1>
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E6E2DA] text-[11px] font-medium text-[#6E6F73] tabular-nums">
                {leads.length} Active Cards
              </span>
            </div>
            <p className="text-xs text-[#6E6F73] hidden md:block">
              Drag lead cards across columns or drag column headers to reorder stages.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6E6F73] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search lead..."
              className="pl-8 pr-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-[#FAF9F6] focus:bg-white text-xs w-36 sm:w-44 outline-none focus:border-[#A02B2D]"
            />
          </div>

          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-xs max-w-[170px]"
          >
            <option value="">All Sites ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="hidden sm:flex items-center border border-[#E6E2DA] rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => scrollBoard(-340)}
              className="p-1.5 hover:bg-[#FAF9F6] border-r border-[#E6E2DA]"
              title="Scroll Left"
            >
              <ChevronLeft className="w-4 h-4 text-[#4B4B4D]" />
            </button>
            <button
              type="button"
              onClick={() => scrollBoard(340)}
              className="p-1.5 hover:bg-[#FAF9F6]"
              title="Scroll Right"
            >
              <ChevronRight className="w-4 h-4 text-[#4B4B4D]" />
            </button>
          </div>

          {canManageStages && (
            <>
              <button
                type="button"
                onClick={() => setShowManageStages(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:border-[#A02B2D] text-xs font-semibold text-[#1D1E22]"
              >
                <Settings2 className="w-3.5 h-3.5 text-[#A02B2D]" />
                Manage Stages
              </button>

              <button
                type="button"
                onClick={() => openCreateStage()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg btn-primary text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Stage
              </button>
            </>
          )}
        </div>
      </div>

      {/* Full-Height Edge-to-Edge Kanban Canvas */}
      {loading && stages.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-sm text-[#6E6F73]">
          Loading full-page pipeline...
        </div>
      ) : (
        <div
          ref={boardScrollRef}
          className="flex-1 min-h-0 flex gap-3.5 overflow-x-auto px-4 md:px-6 py-4 select-none"
        >
          {stages.map((stage) => {
            const stageLeads = leads.filter((l) => l.stage === stage.code);
            const isLeadDropTarget = dropTargetStageCode === stage.code && draggedLead !== null;
            const isColDropTarget =
              dropTargetColumnId === stage.id && draggedStageId !== null && draggedStageId !== stage.id;

            return (
              <div
                key={stage.id}
                onDragOver={(e) => handleColumnDragOver(e, stage)}
                onDragLeave={() => {
                  if (dropTargetStageCode === stage.code) setDropTargetStageCode(null);
                  if (dropTargetColumnId === stage.id) setDropTargetColumnId(null);
                }}
                onDrop={(e) => handleColumnDrop(e, stage)}
                className={`w-[290px] shrink-0 h-full rounded-xl bg-white border flex flex-col transition-all ${
                  isLeadDropTarget
                    ? 'border-[#A02B2D] ring-2 ring-[#A02B2D]/25 bg-[#FBF2F2]/40'
                    : isColDropTarget
                    ? 'border-[#B06D19] ring-2 ring-[#B06D19]/30'
                    : 'border-[#E6E2DA]'
                }`}
              >
                {/* Stage Header (Draggable to Reorder Column + Inline Edit/Delete) */}
                <div
                  draggable={canManageStages}
                  onDragStart={(e) => {
                    if (!canManageStages) return;
                    setDraggedLead(null);
                    setDraggedStageId(stage.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', `STAGE:${stage.id}`);
                  }}
                  onDragEnd={() => {
                    setDraggedStageId(null);
                    setDropTargetColumnId(null);
                  }}
                  className={`shrink-0 px-3 py-2.5 border-b border-[#E6E2DA] bg-[#FAF9F6] rounded-t-xl flex items-center justify-between gap-1.5 ${
                    canManageStages ? 'cursor-grab active:cursor-grabbing' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {canManageStages && <GripVertical className="w-3.5 h-3.5 text-[#BDBFC1] shrink-0" />}
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: stage.color || '#A02B2D' }}
                    />
                    <span className="font-mono text-[10px] font-bold text-[#6E6F73]">
                      #{stage.order}
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#1D1E22] truncate">
                      {stage.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[#FBF2F2] text-[#A02B2D]">
                      {stageLeads.length}
                    </span>
                    {canManageStages && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditStage(stage)}
                          className="p-1 rounded hover:bg-white text-[#6E6F73] hover:text-[#1D1E22]"
                          title="Edit Stage / Position"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteStage(stage)}
                          className="p-1 rounded hover:bg-white text-[#6E6F73] hover:text-[#A02B2D]"
                          title="Delete Stage"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Full-Height Card Drop Zone */}
                <div className="flex-1 min-h-0 p-2.5 space-y-2.5 overflow-y-auto">
                  {stageLeads.length === 0 ? (
                    <div
                      className={`h-full min-h-[120px] rounded-lg border border-dashed flex items-center justify-center text-xs transition ${
                        isLeadDropTarget
                          ? 'border-[#A02B2D] bg-[#FBF2F2] text-[#A02B2D] font-semibold'
                          : 'border-[#E6E2DA] text-[#6E6F73]'
                      }`}
                    >
                      {isLeadDropTarget ? 'Drop card here' : 'Drag lead here'}
                    </div>
                  ) : (
                    stageLeads.map((lead) => {
                      const isBeingDragged = draggedLead?.id === lead.id;
                      return (
                        <div
                          key={lead.id}
                          draggable
                          onDragStart={(e) => handleLeadDragStart(e, lead.id, stage.code)}
                          onDragEnd={() => {
                            setDraggedLead(null);
                            setDropTargetStageCode(null);
                          }}
                          className={`p-3 rounded-xl bg-[#FAF9F6] border transition cursor-grab active:cursor-grabbing space-y-2 ${
                            isBeingDragged
                              ? 'opacity-40 border-[#A02B2D] scale-[0.98]'
                              : 'border-[#E6E2DA] hover:border-[#A02B2D]/50 hover:bg-white hover:shadow-sm'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <GripVertical className="w-3.5 h-3.5 text-[#BDBFC1] shrink-0" />
                              <button
                                type="button"
                                onClick={() => setActiveLeadId(lead.id)}
                                className="text-sm font-semibold text-[#A02B2D] hover:underline truncate text-left"
                              >
                                {lead.customer.fullName}
                              </button>
                            </div>
                            {lead.isCrossSiteRevisit && (
                              <span title="Cross-Site Revisit" className="text-[#B06D19] shrink-0">
                                <AlertTriangle className="w-4 h-4" />
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-[#6E6F73]">
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {lead.customer.primaryPhone}
                            </span>
                            <span className="font-mono text-[10px]">{lead.leadCode}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-[#1D1E22] truncate">{lead.project.name}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                lead.priority === LeadPriority.INTERESTED
                                  ? 'bg-[#EEF7F2] text-[#1E6B4B]'
                                  : lead.priority === LeadPriority.CALL_LATER
                                  ? 'bg-[#FDF6EA] text-[#9F5D14]'
                                  : 'bg-[#F1F0ED] text-[#5B5C60]'
                              }`}
                            >
                              {LEAD_PRIORITY_LABELS[lead.priority] || lead.priority}
                            </span>
                          </div>

                          <div className="pt-1.5 border-t border-[#EFECE6]" onMouseDown={(e) => e.stopPropagation()}>
                            <select
                              value={lead.stage}
                              onChange={(e) => commitMoveLead(lead.id, e.target.value)}
                              className="w-full text-[11px] px-2 py-1 rounded border border-[#E6E2DA] bg-white font-medium"
                            >
                              {stages.map((opt) => (
                                <option key={opt.code} value={opt.code}>
                                  #{opt.order} {opt.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}

          {/* Quick Inline "+ Add Stage" Column at the End */}
          {canManageStages && (
            <button
              type="button"
              onClick={() => openCreateStage(stages.length + 1)}
              className="w-56 shrink-0 h-full rounded-xl border-2 border-dashed border-[#E6E2DA] hover:border-[#A02B2D] bg-white/50 hover:bg-white flex flex-col items-center justify-center gap-2 text-xs font-semibold text-[#6E6F73] hover:text-[#A02B2D] transition"
            >
              <Plus className="w-6 h-6" />
              <span>Add New Stage</span>
            </button>
          )}
        </div>
      )}

      {/* ==================== LOST REASON MODAL ==================== */}
      {lostPrompt && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Mark Lead as Lost</h3>
              <button type="button" onClick={() => setLostPrompt(null)} className="p-1 rounded hover:bg-[#F8F6F2]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={confirmLost} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#4B4B4D] mb-1">
                  Reason for marking Lost *
                </label>
                <textarea
                  required
                  rows={3}
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  placeholder="e.g. Budget mismatch, bought elsewhere..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLostPrompt(null)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary text-xs font-semibold">
                  Confirm Lost
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== CREATE / EDIT STAGE MODAL ==================== */}
      {stageModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">
                {stageModal.mode === 'create' ? 'Create New Pipeline Stage' : `Edit Stage — ${stageModal.stage?.name}`}
              </h3>
              <button type="button" onClick={() => setStageModal(null)} className="p-1 rounded hover:bg-[#F8F6F2]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {stageError && (
              <div className="p-2.5 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6] text-xs text-[#A02B2D]">
                {stageError}
              </div>
            )}

            <form onSubmit={handleSaveStage} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold mb-1">Stage Name *</label>
                <input
                  required
                  value={stageForm.name}
                  onChange={(e) => setStageForm({ ...stageForm, name: e.target.value })}
                  placeholder="e.g. Loan Processing, Token Received..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Position Number (1 to {stageModal.mode === 'create' ? stages.length + 1 : stages.length}) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={stageModal.mode === 'create' ? stages.length + 1 : stages.length}
                  required
                  value={stageForm.order}
                  onChange={(e) => setStageForm({ ...stageForm, order: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
                <p className="text-[11px] text-[#6E6F73] mt-1">
                  Controls exact column number from left to right on the pipeline board.
                </p>
              </div>

              <div>
                <label className="block font-semibold mb-1.5">Stage Accent Color</label>
                <div className="flex flex-wrap gap-2">
                  {STAGE_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setStageForm({ ...stageForm, color: hex })}
                      className={`w-7 h-7 rounded-full border-2 transition ${
                        stageForm.color === hex ? 'border-[#1D1E22] scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-[#EFECE6]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stageForm.isDefault}
                    onChange={(e) => setStageForm({ ...stageForm, isDefault: e.target.checked })}
                    className="accent-[#A02B2D]"
                  />
                  <span>Default initial stage for new leads</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stageForm.isTerminalWon}
                    onChange={(e) =>
                      setStageForm({ ...stageForm, isTerminalWon: e.target.checked, isTerminalLost: false })
                    }
                    className="accent-[#A02B2D]"
                  />
                  <span>Marks lead as Won / Closed</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stageForm.isTerminalLost}
                    onChange={(e) =>
                      setStageForm({ ...stageForm, isTerminalLost: e.target.checked, isTerminalWon: false })
                    }
                    className="accent-[#A02B2D]"
                  />
                  <span>Marks lead as Lost (prompts for reason)</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStageModal(null)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  {stageModal.mode === 'create' ? 'Create Stage' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MANAGE ALL STAGES (ORDER / EDIT / DELETE) ==================== */}
      {showManageStages && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3 shrink-0">
              <div>
                <h3 className="text-base font-semibold">Manage Pipeline Stages & Order</h3>
                <p className="text-xs text-[#6E6F73]">
                  Add, edit, delete, or reorder which stage appears at which number (#1 to #{stages.length}).
                </p>
              </div>
              <button type="button" onClick={() => setShowManageStages(false)} className="p-1 rounded hover:bg-[#F8F6F2]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {stages.map((st, idx) => (
                <div
                  key={st.id}
                  className="p-3 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-[#A02B2D] w-7">#{st.order}</span>
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: st.color }}
                    />
                    <span className="font-semibold text-sm truncate">{st.name}</span>
                    <span className="font-mono text-[10px] text-[#6E6F73] hidden sm:inline">
                      ({st.code})
                    </span>
                    {st.isDefault && (
                      <span className="px-1.5 py-0.5 rounded bg-[#EEF7F2] text-[#1E6B4B] text-[10px] font-semibold">
                        Default
                      </span>
                    )}
                    {st.isTerminalWon && (
                      <span className="px-1.5 py-0.5 rounded bg-[#EEF7F2] text-[#1E6B4B] text-[10px] font-semibold">
                        Won
                      </span>
                    )}
                    {st.isTerminalLost && (
                      <span className="px-1.5 py-0.5 rounded bg-[#F1F0ED] text-[#5B5C60] text-[10px] font-semibold">
                        Lost
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="px-2 py-0.5 rounded bg-white border border-[#E6E2DA] text-[11px] font-semibold tabular-nums mr-1">
                      {leads.filter((l) => l.stage === st.code).length} leads
                    </span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveStageStep(idx, -1)}
                      className="p-1.5 rounded border border-[#E6E2DA] bg-white hover:border-[#A02B2D] disabled:opacity-40"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === stages.length - 1}
                      onClick={() => moveStageStep(idx, 1)}
                      className="p-1.5 rounded border border-[#E6E2DA] bg-white hover:border-[#A02B2D] disabled:opacity-40"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditStage(st)}
                      className="p-1.5 rounded border border-[#E6E2DA] bg-white hover:border-[#A02B2D]"
                      title="Edit Stage & Position"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteStage(st)}
                      className="p-1.5 rounded border border-[#E6E2DA] bg-white hover:border-[#A02B2D] text-[#A02B2D]"
                      title="Delete Stage"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#E6E2DA] flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => openCreateStage()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg btn-primary text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Stage
              </button>
              <button
                type="button"
                onClick={() => setShowManageStages(false)}
                className="px-4 py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== DELETE STAGE MODAL (WITH LEAD MIGRATION) ==================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold text-[#A02B2D]">
                Delete Stage — {deleteTarget.name}
              </h3>
              <button type="button" onClick={() => setDeleteTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            {stageError && (
              <div className="p-2.5 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6] text-xs text-[#A02B2D]">
                {stageError}
              </div>
            )}

            <form onSubmit={confirmDeleteStage} className="space-y-3 text-xs">
              <p className="text-[#4B4B4D]">
                Are you sure you want to delete <strong>#{deleteTarget.order} {deleteTarget.name}</strong>?
              </p>
              {leads.filter((l) => l.stage === deleteTarget.code).length > 0 && (
                <div>
                  <label className="block font-semibold mb-1 text-[#A02B2D]">
                    Move existing {leads.filter((l) => l.stage === deleteTarget.code).length} lead(s) to:
                  </label>
                  <select
                    required
                    value={moveToStageCode}
                    onChange={(e) => setMoveToStageCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    {stages
                      .filter((s) => s.id !== deleteTarget.id)
                      .map((s) => (
                        <option key={s.code} value={s.code}>
                          #{s.order} {s.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Delete Stage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <LeadHistoryDrawer
        leadId={activeLeadId}
        onClose={() => setActiveLeadId(null)}
        onUpdated={loadAll}
      />
    </div>
  );
}

export default function SalesPipelinePage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#6E6F73]">Loading pipeline...</div>}>
      <SalesPipelineContent />
    </Suspense>
  );
}
