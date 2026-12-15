'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Tag, Plus, X, HardHat, Users, Receipt } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCurrencyINR, PermissionCode, UnitStatus, UnitType } from '@realestate/shared';

const STATUS_BADGE: Record<string, string> = {
  AVAILABLE: 'bg-[#EEF7F2] border-[#BBDCCB] text-[#1E6B4B]',
  RESERVED: 'bg-[#FDF6EA] border-[#E7C996] text-[#9F5D14]',
  BOOKED: 'bg-[#EEF4FA] border-[#BBD2E8] text-[#25537B]',
  SOLD: 'bg-[#F1F0ED] border-[#D6D3CB] text-[#5B5C60]',
};

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const { hasPermission } = useAuth();
  const [project, setProject] = useState<any>(null);
  const [selectedUnit, setSelectedUnit] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Dynamic Modals
  const [showAddTower, setShowAddTower] = useState(false);
  const [towerForm, setTowerForm] = useState({ name: '', code: '', totalFloors: 5, unitsPerFloor: 4 });

  const [showAddUnit, setShowAddUnit] = useState(false);
  const [unitForm, setUnitForm] = useState({
    towerId: '',
    unitNumber: '',
    floorNumber: 1,
    unitType: '3BHK',
    carpetAreaSqFt: 1200,
    superBuiltUpSqFt: 1650,
    facing: 'EAST',
    basePrice: 6500000,
    floorRiseAmount: 50000,
    plcAmount: 100000,
    gstPercent: 5,
  });

  const [showAddOffer, setShowAddOffer] = useState(false);
  const [offerForm, setOfferForm] = useState({
    title: '',
    description: '',
    discountType: 'FLAT',
    discountValue: 100000,
    validFrom: new Date().toISOString().slice(0, 10),
    validTo: '2027-06-30',
  });

  const loadProject = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<any>(`/projects/${params.id}`);
      setProject(res);
      if (res.towers?.length > 0 && !unitForm.towerId) {
        setUnitForm((u) => ({ ...u, towerId: res.towers[0].id }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load project details');
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleStatusChange = async (unitId: string, status: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/projects/units/${unitId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSelectedUnit(null);
      loadProject();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update unit status');
    }
  };

  const handleAddTower = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch(`/projects/${params.id}/towers`, {
        method: 'POST',
        body: JSON.stringify({
          ...towerForm,
          totalFloors: Number(towerForm.totalFloors),
          unitsPerFloor: Number(towerForm.unitsPerFloor),
        }),
      });
      setShowAddTower(false);
      setTowerForm({ name: '', code: '', totalFloors: 5, unitsPerFloor: 4 });
      loadProject();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not add tower');
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch(`/projects/${params.id}/units`, {
        method: 'POST',
        body: JSON.stringify({
          ...unitForm,
          floorNumber: Number(unitForm.floorNumber),
          carpetAreaSqFt: Number(unitForm.carpetAreaSqFt),
          superBuiltUpSqFt: Number(unitForm.superBuiltUpSqFt),
          basePrice: Number(unitForm.basePrice),
          floorRiseAmount: Number(unitForm.floorRiseAmount),
          plcAmount: Number(unitForm.plcAmount),
          gstPercent: Number(unitForm.gstPercent),
        }),
      });
      setShowAddUnit(false);
      setUnitForm((u) => ({ ...u, unitNumber: '' }));
      loadProject();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create unit');
    }
  };

  const handleAddOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch(`/projects/${params.id}/offers`, {
        method: 'POST',
        body: JSON.stringify({
          ...offerForm,
          discountValue: Number(offerForm.discountValue),
          validFrom: new Date(offerForm.validFrom).toISOString(),
          validTo: new Date(offerForm.validTo).toISOString(),
        }),
      });
      setShowAddOffer(false);
      setOfferForm({ ...offerForm, title: '', description: '' });
      loadProject();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not publish offer');
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-[#6E6F73]">Loading tower inventory...</div>;
  }

  if (!project) {
    return <div className="py-12 text-center text-sm text-[#A02B2D]">Project not found or access denied.</div>;
  }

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
        <div className="flex items-center gap-3">
          <Link href="/projects" className="p-2 rounded-lg border border-[#E6E2DA] bg-white">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold">{project.name}</h1>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#FBF2F2] text-[#A02B2D] font-semibold">
                {project.code}
              </span>
            </div>
            <p className="text-xs text-[#6E6F73] mt-1">
              {project.location}, {project.city} • RERA: {project.reraNumber || 'N/A'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href={`/crm/leads?projectId=${project.id}`}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white font-semibold hover:border-[#A02B2D]"
          >
            <Users className="w-3.5 h-3.5 text-[#A02B2D]" /> Leads ({project._count?.leads ?? 0})
          </Link>
          <Link
            href={`/bookings?projectId=${project.id}`}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white font-semibold hover:border-[#A02B2D]"
          >
            <Receipt className="w-3.5 h-3.5 text-[#1E6B4B]" /> Bookings ({project._count?.bookings ?? 0})
          </Link>
          <Link
            href={`/construction?projectId=${project.id}`}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white font-semibold hover:border-[#A02B2D]"
          >
            <HardHat className="w-3.5 h-3.5 text-[#B06D19]" /> Construction
          </Link>
          {hasPermission(PermissionCode.PROJECTS_MANAGE) && (
            <>
              <button
                type="button"
                onClick={() => setShowAddTower(true)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white font-semibold hover:border-[#A02B2D]"
              >
                <Plus className="w-3.5 h-3.5" /> Add Tower
              </button>
              <button
                type="button"
                onClick={() => setShowAddOffer(true)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white font-semibold hover:border-[#A02B2D]"
              >
                <Tag className="w-3.5 h-3.5" /> Add Offer
              </button>
            </>
          )}
          {hasPermission(PermissionCode.UNITS_MANAGE) && project.towers?.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAddUnit(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg btn-primary font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Unit
            </button>
          )}
        </div>
      </div>

      {/* Filters & Legend */}
      <div className="card-surface rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
          >
            <option value="">All Configurations</option>
            {Object.values(UnitType).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
          >
            <option value="">All Statuses</option>
            {Object.values(UnitStatus).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {Object.values(UnitStatus).map((st) => (
            <span key={st} className={`px-2.5 py-1 rounded-md border font-semibold ${STATUS_BADGE[st]}`}>
              {st}
            </span>
          ))}
        </div>
      </div>

      {project.offers?.length > 0 && (
        <div className="space-y-2">
          {project.offers.map((offer: any) => (
            <div
              key={offer.id}
              className="card-surface rounded-xl p-3.5 flex flex-wrap items-center gap-3 bg-[#FDF6EA]/70 border-[#B06D19]/30"
            >
              <Tag className="w-4 h-4 text-[#8A530F]" />
              <div className="text-xs">
                <strong className="text-[#8A530F]">{offer.title}</strong>
                {offer.description ? ` — ${offer.description}` : ''} (
                {offer.discountType === 'FLAT'
                  ? formatCurrencyINR(offer.discountValue)
                  : `${offer.discountValue}%`}{' '}
                off)
              </div>
            </div>
          ))}
        </div>
      )}

            {project.constructionUpdates?.length > 0 && (
              <div className="card-surface rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 bg-[#FAF9F6]">
                <div className="flex items-center gap-3 text-xs">
                  <HardHat className="w-4 h-4 text-[#A02B2D] shrink-0" />
                  <div>
                    <span className="font-semibold text-[#1D1E22]">
                      Latest Construction: {project.constructionUpdates[0].milestoneTitle}
                    </span>{' '}
                    <span className="text-[#6E6F73]">
                      ({project.constructionUpdates[0].progressPercent}% complete • Expected{' '}
                      {project.constructionUpdates[0].expectedCompletion || project.expectedCompletion || 'TBD'})
                    </span>
                  </div>
                </div>
                <Link
                  href={`/construction?projectId=${project.id}`}
                  className="text-xs font-semibold text-[#A02B2D] hover:underline"
                >
                  View Updates →
                </Link>
              </div>
            )}

            {/* Towers & Unit Availability Matrix */}
      {project.towers.length === 0 ? (
        <div className="card-surface rounded-xl p-10 text-center text-sm text-[#6E6F73]">
          No towers added to this project yet. Click <strong>Add Tower</strong> to begin configuring units.
        </div>
      ) : (
        <div className="space-y-6">
          {project.towers.map((tower: any) => {
            const visibleUnits = tower.units.filter((u: any) => {
              if (filterType && u.unitType !== filterType) return false;
              if (filterStatus && u.status !== filterStatus) return false;
              return true;
            });
            return (
              <div key={tower.id} className="card-surface rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
                  <h2 className="text-base font-semibold">
                    {tower.name} ({visibleUnits.length} / {tower.units.length} Units)
                  </h2>
                  <span className="text-xs text-[#6E6F73]">
                    Click any unit to inspect price breakdown or update status
                  </span>
                </div>

                {visibleUnits.length === 0 ? (
                  <p className="text-xs text-[#6E6F73] py-4">No units match the selected filters.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                    {visibleUnits.map((u: any) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelectedUnit(u)}
                        className={`p-3 rounded-xl border text-left transition hover:shadow-md ${
                          STATUS_BADGE[u.status] || 'bg-white border-[#E6E2DA]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm font-bold">{u.unitNumber}</span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/80">
                            {u.unitType}
                          </span>
                        </div>
                        <div className="text-[11px] mt-1 font-medium tabular-nums">
                          {formatCurrencyINR(u.totalPrice)}
                        </div>
                        <div className="text-[10px] opacity-80 mt-0.5">
                          {u.carpetAreaSqFt} sq.ft • {u.status}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Unit Inspector Modal */}
      {selectedUnit && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
              <div>
                <h3 className="text-lg font-semibold">
                  Unit {selectedUnit.unitNumber} ({selectedUnit.unitType})
                </h3>
                <p className="text-xs text-[#6E6F73]">
                  Floor {selectedUnit.floorNumber} • {selectedUnit.facing || 'Standard'} Facing
                </p>
              </div>
              <span className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${STATUS_BADGE[selectedUnit.status]}`}>
                {selectedUnit.status}
              </span>
            </div>

            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#6E6F73]">Carpet / Super Built-up</span>
                <span className="font-semibold">
                  {selectedUnit.carpetAreaSqFt} / {selectedUnit.superBuiltUpSqFt} sq.ft
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6F73]">Base Price</span>
                <span className="font-semibold">{formatCurrencyINR(selectedUnit.basePrice)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6F73]">Floor Rise + PLC</span>
                <span className="font-semibold">
                  {formatCurrencyINR(selectedUnit.floorRiseAmount + selectedUnit.plcAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6F73]">GST ({selectedUnit.gstPercent}%)</span>
                <span className="font-semibold">Included</span>
              </div>
              <div className="flex justify-between pt-2 border-t text-sm font-bold text-[#A02B2D]">
                <span>All-Inclusive Price</span>
                <span>{formatCurrencyINR(selectedUnit.totalPrice)}</span>
              </div>
            </div>

            {hasPermission(PermissionCode.UNITS_MANAGE) && (
              <div className="pt-2">
                <div className="text-xs font-semibold mb-2">Update Unit Availability</div>
                <div className="grid grid-cols-2 gap-2">
                  {Object.values(UnitStatus).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleStatusChange(selectedUnit.id, st)}
                      className={`py-2 rounded-lg text-xs font-semibold border ${
                        selectedUnit.status === st
                          ? 'bg-[#A02B2D] text-white border-[#A02B2D]'
                          : 'bg-white hover:bg-[#FAF9F6] border-[#E6E2DA]'
                      }`}
                    >
                      Mark {st}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(selectedUnit.status === UnitStatus.AVAILABLE || selectedUnit.status === UnitStatus.RESERVED) && (
              <Link
                href={`/bookings?projectId=${project.id}&unitId=${selectedUnit.id}`}
                className="block w-full text-center py-2.5 rounded-lg btn-primary text-xs font-semibold"
              >
                Book This Flat Now →
              </Link>
            )}

            <button
              type="button"
              onClick={() => setSelectedUnit(null)}
              className="w-full py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Add Tower Modal */}
      {showAddTower && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Add Tower / Block</h3>
              <button type="button" onClick={() => setShowAddTower(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddTower} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Tower Name *</label>
                <input
                  required
                  value={towerForm.name}
                  onChange={(e) => setTowerForm({ ...towerForm, name: e.target.value })}
                  placeholder="e.g. Tower C"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tower Code *</label>
                <input
                  required
                  value={towerForm.code}
                  onChange={(e) => setTowerForm({ ...towerForm, code: e.target.value })}
                  placeholder="e.g. C"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Total Floors</label>
                  <input
                    type="number"
                    min={1}
                    value={towerForm.totalFloors}
                    onChange={(e) => setTowerForm({ ...towerForm, totalFloors: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Units / Floor</label>
                  <input
                    type="number"
                    min={1}
                    value={towerForm.unitsPerFloor}
                    onChange={(e) => setTowerForm({ ...towerForm, unitsPerFloor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddTower(false)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Save Tower
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Unit Modal */}
      {showAddUnit && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Add Property Unit</h3>
              <button type="button" onClick={() => setShowAddUnit(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddUnit} className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Tower *</label>
                <select
                  value={unitForm.towerId}
                  onChange={(e) => setUnitForm({ ...unitForm, towerId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {project.towers.map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit Number *</label>
                <input
                  required
                  value={unitForm.unitNumber}
                  onChange={(e) => setUnitForm({ ...unitForm, unitNumber: e.target.value })}
                  placeholder="e.g. A-401"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Floor Number</label>
                <input
                  type="number"
                  min={0}
                  value={unitForm.floorNumber}
                  onChange={(e) => setUnitForm({ ...unitForm, floorNumber: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit Type</label>
                <select
                  value={unitForm.unitType}
                  onChange={(e) => setUnitForm({ ...unitForm, unitType: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {Object.values(UnitType).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Carpet Area (sq.ft)</label>
                <input
                  type="number"
                  value={unitForm.carpetAreaSqFt}
                  onChange={(e) => setUnitForm({ ...unitForm, carpetAreaSqFt: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Super Built-up (sq.ft)</label>
                <input
                  type="number"
                  value={unitForm.superBuiltUpSqFt}
                  onChange={(e) => setUnitForm({ ...unitForm, superBuiltUpSqFt: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Base Price (INR)</label>
                <input
                  type="number"
                  value={unitForm.basePrice}
                  onChange={(e) => setUnitForm({ ...unitForm, basePrice: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Facing</label>
                <select
                  value={unitForm.facing}
                  onChange={(e) => setUnitForm({ ...unitForm, facing: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value="EAST">East</option>
                  <option value="WEST">West</option>
                  <option value="NORTH">North</option>
                  <option value="SOUTH">South</option>
                </select>
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddUnit(false)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Create Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Offer Modal */}
      {showAddOffer && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Add Project Offer</h3>
              <button type="button" onClick={() => setShowAddOffer(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddOffer} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Offer Title *</label>
                <input
                  required
                  value={offerForm.title}
                  onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })}
                  placeholder="e.g. Zero Stamp Duty Festival Scheme"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Discount Type</label>
                  <select
                    value={offerForm.discountType}
                    onChange={(e) => setOfferForm({ ...offerForm, discountType: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    <option value="FLAT">Flat INR</option>
                    <option value="PERCENT">Percentage %</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Value</label>
                  <input
                    type="number"
                    value={offerForm.discountValue}
                    onChange={(e) => setOfferForm({ ...offerForm, discountValue: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Valid From</label>
                  <input
                    type="date"
                    value={offerForm.validFrom}
                    onChange={(e) => setOfferForm({ ...offerForm, validFrom: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Valid To</label>
                  <input
                    type="date"
                    value={offerForm.validTo}
                    onChange={(e) => setOfferForm({ ...offerForm, validTo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddOffer(false)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Publish Offer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
