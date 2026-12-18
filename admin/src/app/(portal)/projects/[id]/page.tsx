'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Tag, Plus, X, HardHat, Users, Receipt, Phone, Mail, MapPin, UserCheck, ExternalLink, Copy, Check, Percent, FileCheck2, Layers, FileSpreadsheet } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ExcelInventoryModal } from '@/components/ExcelInventoryModal';
import { calculateUnitPricing, formatCurrencyINR, PermissionCode, PropertyType, PROPERTY_TYPE_LABELS, TaxMode, UnitStatus, UnitType } from '@/shared';

const STATUS_BADGE: Record<string, string> = {
  AVAILABLE: 'bg-[#EEF7F2] border-[#BBDCCB] text-[#1E6B4B]',
  BOOKED: 'bg-[#EEF4FA] border-[#BBD2E8] text-[#25537B]',
  SOLD: 'bg-[#F1F0ED] border-[#D6D3CB] text-[#5B5C60]',
};

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const { hasPermission } = useAuth();
  const [project, setProject] = useState<any>(null);
  const [selectedUnit, setSelectedUnit] = useState<any>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [editStatus, setEditStatus] = useState<string>(UnitStatus.AVAILABLE);
  const [buyerMode, setBuyerMode] = useState<'existing' | 'new'>('existing');
  const [editCustomerId, setEditCustomerId] = useState<string>('');
  const [newBuyer, setNewBuyer] = useState({ name: '', phone: '', email: '' });
  const [savingUnit, setSavingUnit] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsSavedMsg, setDetailsSavedMsg] = useState('');
  const [agreementDraft, setAgreementDraft] = useState({
    clientAgreementDone: false,
    withoutPossessionAgreementDone: false,
  });
  const [showUnitTaxEditor, setShowUnitTaxEditor] = useState(false);
  const [unitTaxForm, setUnitTaxForm] = useState<{ gstPercent: number; taxMode: string }>({
    gstPercent: 5,
    taxMode: TaxMode.EXCLUDED,
  });
  const [showUnitCostEditor, setShowUnitCostEditor] = useState(false);
  const [unitCostForm, setUnitCostForm] = useState({
    unitName: '',
    dimensions: '',
    widthFt: 0,
    lengthFt: 0,
    carpetAreaSqFt: 850,
    superBuiltUpSqFt: 1180,
    ratePerSqFt: 0,
    basePrice: 0,
    floorRiseAmount: 0,
    plcAmount: 0,
  });
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Dynamic Modals
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planTab, setPlanTab] = useState<'plan' | 'floors'>('plan');
  const [planForm, setPlanForm] = useState({
    towerId: '',
    towerName: 'Tower A',
    towerCode: 'A',
    startFloor: 1,
    endFloor: 5,
    unitsPerFloor: 4,
    unitPrefix: 'A-',
    unitNamePrefix: 'Flat',
    unitType: '2BHK',
    dimensions: '30x40',
    widthFt: 30,
    lengthFt: 40,
    carpetAreaSqFt: 850,
    superBuiltUpSqFt: 1200,
    ratePerSqFt: 0,
    basePrice: 4800000,
    floorRiseIncrement: 75000,
    plcAmount: 0,
    overwriteExisting: false,
  });
  const [customFloorPrices, setCustomFloorPrices] = useState<Record<number, number>>({});
  const [useCustomFloorPrices, setUseCustomFloorPrices] = useState(false);
  const [floorPricingRows, setFloorPricingRows] = useState<
    { floorNumber: number; unitCount: number; basePrice: number; floorRiseAmount: number }[]
  >([]);
  const [floorScopeTowerId, setFloorScopeTowerId] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

  const [showExcelModal, setShowExcelModal] = useState(false);

  const [showTaxModal, setShowTaxModal] = useState(false);
  const [projectTaxForm, setProjectTaxForm] = useState({
    defaultGstPercent: 5,
    taxMode: TaxMode.EXCLUDED as string,
    applyToExistingUnits: true,
  });
  const [savingProjectTax, setSavingProjectTax] = useState(false);

  const [showAddTower, setShowAddTower] = useState(false);
  const [towerForm, setTowerForm] = useState({ name: '', code: '', totalFloors: 5, unitsPerFloor: 4 });

  const [showAddUnit, setShowAddUnit] = useState(false);
  const [unitForm, setUnitForm] = useState({
    towerId: '',
    unitNumber: '',
    unitName: '',
    floorNumber: 1,
    unitType: '3BHK',
    dimensions: '',
    widthFt: 0,
    lengthFt: 0,
    carpetAreaSqFt: 1200,
    superBuiltUpSqFt: 1650,
    facing: 'EAST',
    ratePerSqFt: 0,
    basePrice: 6500000,
    floorRiseAmount: 50000,
    plcAmount: 100000,
    gstPercent: 5,
    taxMode: TaxMode.EXCLUDED as string,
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

  const canManageUnits =
    hasPermission(PermissionCode.UNITS_MANAGE) || hasPermission(PermissionCode.PROJECTS_MANAGE);

  const loadProject = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setErrorMsg('');
    try {
      const [res, custList] = await Promise.all([
        apiFetch<any>(`/projects/${params.id}`),
        canManageUnits ? apiFetch<any[]>('/crm/customers').catch(() => []) : Promise.resolve([]),
      ]);
      setProject(res);
      setCustomers(Array.isArray(custList) ? custList : []);
      setProjectTaxForm({
        defaultGstPercent: res.defaultGstPercent ?? 5,
        taxMode: res.taxMode || TaxMode.EXCLUDED,
        applyToExistingUnits: true,
      });
      setUnitForm((u) => ({
        ...u,
        towerId: !u.towerId && res.towers?.length > 0 ? res.towers[0].id : u.towerId,
        gstPercent: res.defaultGstPercent ?? 5,
        taxMode: res.taxMode || TaxMode.EXCLUDED,
      }));
      // Build floor-wise pricing rows from existing units
      const floorMap = new Map<
        number,
        { unitCount: number; basePrice: number; floorRiseAmount: number }
      >();
      for (const t of res.towers || []) {
        for (const u of t.units || []) {
          if (!floorMap.has(u.floorNumber)) {
            floorMap.set(u.floorNumber, {
              unitCount: 1,
              basePrice: u.basePrice,
              floorRiseAmount: u.floorRiseAmount,
            });
          } else {
            floorMap.get(u.floorNumber)!.unitCount++;
          }
        }
      }
      setFloorPricingRows(
        Array.from(floorMap.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([floorNumber, info]) => ({ floorNumber, ...info })),
      );
      if (res.towers?.length > 0 && !planForm.towerId) {
        const firstT = res.towers[0];
        setPlanForm((pf) => ({
          ...pf,
          towerId: firstT.id,
          towerName: firstT.name,
          towerCode: firstT.code,
          unitPrefix: `${firstT.code}-`,
          unitType:
            res.propertyType === PropertyType.PLOT
              ? UnitType.PLOT
              : res.propertyType === PropertyType.INDUSTRIAL
              ? UnitType.INDUSTRIAL
              : res.propertyType === PropertyType.COMMERCIAL
              ? UnitType.COMMERCIAL
              : UnitType.TWO_BHK,
        }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load project details');
    } finally {
      setLoading(false);
    }
  }, [params.id, canManageUnits]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const openUnitInspector = (unit: any) => {
    setSelectedUnit(unit);
    setEditStatus(unit.status === 'RESERVED' ? UnitStatus.AVAILABLE : unit.status);
    setBuyerMode('existing');
    setEditCustomerId(unit.buyer?.id || '');
    setNewBuyer({ name: '', phone: '', email: '' });
    setCopiedPhone(false);
    setShowUnitTaxEditor(false);
    setShowUnitCostEditor(false);
    setDetailsSavedMsg('');
    setAgreementDraft({
      clientAgreementDone: Boolean(unit.clientAgreementDone),
      withoutPossessionAgreementDone: Boolean(unit.withoutPossessionAgreementDone),
    });
    setUnitTaxForm({
      gstPercent: unit.gstPercent ?? project?.defaultGstPercent ?? 5,
      taxMode: unit.taxMode || project?.taxMode || TaxMode.EXCLUDED,
    });
    setUnitCostForm({
      unitName: unit.unitName || '',
      dimensions: unit.dimensions || '',
      widthFt: unit.widthFt || 0,
      lengthFt: unit.lengthFt || 0,
      carpetAreaSqFt: unit.carpetAreaSqFt || 850,
      superBuiltUpSqFt: unit.superBuiltUpSqFt || 1180,
      ratePerSqFt: unit.ratePerSqFt || 0,
      basePrice: unit.basePrice || 0,
      floorRiseAmount: unit.floorRiseAmount || 0,
      plcAmount: unit.plcAmount || 0,
    });
  };

  const handleUpdateUnitDetails = async (
    unitId: string,
    payload: Record<string, any>,
    savedText = 'Saved',
  ) => {
    setErrorMsg('');
    setSavingDetails(true);
    setDetailsSavedMsg('');
    try {
      const updatedUnit = await apiFetch<any>(`/projects/units/${unitId}/details`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (updatedUnit) {
        setSelectedUnit(updatedUnit);
        setAgreementDraft({
          clientAgreementDone: Boolean(updatedUnit.clientAgreementDone),
          withoutPossessionAgreementDone: Boolean(updatedUnit.withoutPossessionAgreementDone),
        });
        setUnitTaxForm({
          gstPercent: updatedUnit.gstPercent ?? 5,
          taxMode: updatedUnit.taxMode || TaxMode.EXCLUDED,
        });
        setUnitCostForm({
          unitName: updatedUnit.unitName || '',
          dimensions: updatedUnit.dimensions || '',
          widthFt: updatedUnit.widthFt || 0,
          lengthFt: updatedUnit.lengthFt || 0,
          carpetAreaSqFt: updatedUnit.carpetAreaSqFt || 850,
          superBuiltUpSqFt: updatedUnit.superBuiltUpSqFt || 1180,
          ratePerSqFt: updatedUnit.ratePerSqFt || 0,
          basePrice: updatedUnit.basePrice || 0,
          floorRiseAmount: updatedUnit.floorRiseAmount || 0,
          plcAmount: updatedUnit.plcAmount || 0,
        });
      }
      await loadProject(true);
      setDetailsSavedMsg(savedText);
      setTimeout(() => setDetailsSavedMsg(''), 2500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update unit details');
    } finally {
      setSavingDetails(false);
    }
  };

  const handlePlanUnitsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavingPlan(true);
    try {
      const floorOverrides = useCustomFloorPrices
        ? Object.entries(customFloorPrices).map(([fl, price]) => ({
            floorNumber: Number(fl),
            basePrice: Number(price),
            floorRiseAmount: 0,
          }))
        : undefined;

      const res = await apiFetch<any>(`/projects/${params.id}/units/plan`, {
        method: 'POST',
        body: JSON.stringify({
          towerId: planForm.towerId || undefined,
          towerName: planForm.towerName,
          towerCode: planForm.towerCode,
          startFloor: Number(planForm.startFloor),
          endFloor: Number(planForm.endFloor),
          unitsPerFloor: Number(planForm.unitsPerFloor),
          unitPrefix: planForm.unitPrefix,
          unitNamePrefix: planForm.unitNamePrefix || undefined,
          unitType: planForm.unitType,
          dimensions: planForm.dimensions || undefined,
          widthFt: planForm.widthFt > 0 ? Number(planForm.widthFt) : undefined,
          lengthFt: planForm.lengthFt > 0 ? Number(planForm.lengthFt) : undefined,
          carpetAreaSqFt: Number(planForm.carpetAreaSqFt),
          superBuiltUpSqFt: Number(planForm.superBuiltUpSqFt),
          ratePerSqFt: planForm.ratePerSqFt > 0 ? Number(planForm.ratePerSqFt) : undefined,
          basePrice: Number(planForm.basePrice),
          floorRiseIncrement: Number(planForm.floorRiseIncrement),
          plcAmount: Number(planForm.plcAmount),
          overwriteExisting: planForm.overwriteExisting,
          floorOverrides,
        }),
      });
      if (res.project) setProject(res.project);
      await loadProject(true);
      setShowPlanModal(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not generate planned units');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleSaveFloorPricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavingPlan(true);
    try {
      const res = await apiFetch<any>(`/projects/${params.id}/floor-pricing`, {
        method: 'PATCH',
        body: JSON.stringify({
          towerId: floorScopeTowerId || undefined,
          floors: floorPricingRows.map((r) => ({
            floorNumber: r.floorNumber,
            basePrice: Number(r.basePrice),
            floorRiseAmount: Number(r.floorRiseAmount),
          })),
        }),
      });
      if (res.project) setProject(res.project);
      await loadProject(true);
      setShowPlanModal(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update floor pricing');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleSaveProjectTax = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavingProjectTax(true);
    try {
      const updatedProj = await apiFetch<any>(`/projects/${params.id}/tax`, {
        method: 'PATCH',
        body: JSON.stringify({
          defaultGstPercent: Number(projectTaxForm.defaultGstPercent),
          taxMode: projectTaxForm.taxMode,
          applyToExistingUnits: projectTaxForm.applyToExistingUnits,
        }),
      });
      setProject(updatedProj);
      setShowTaxModal(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update project tax settings');
    } finally {
      setSavingProjectTax(false);
    }
  };

  const handleSaveUnitChanges = async (unitId: string) => {
    setErrorMsg('');
    setSavingUnit(true);
    try {
      const payload: Record<string, any> = { status: editStatus };
      if (editStatus !== UnitStatus.AVAILABLE) {
        if (buyerMode === 'existing' && editCustomerId) {
          payload.customerId = editCustomerId;
        } else if (buyerMode === 'new' && newBuyer.name.trim() && newBuyer.phone.trim()) {
          payload.buyerName = newBuyer.name.trim();
          payload.buyerPhone = newBuyer.phone.trim();
          if (newBuyer.email.trim()) payload.buyerEmail = newBuyer.email.trim();
        }
      }
      const updatedUnit = await apiFetch<any>(`/projects/units/${unitId}/status`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await loadProject(true);
      if (updatedUnit) {
        setSelectedUnit(updatedUnit);
      } else {
        setSelectedUnit(null);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update unit status');
    } finally {
      setSavingUnit(false);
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
              {project.location}{project.village ? `, ${project.village}` : ''}, {project.city} • {PROPERTY_TYPE_LABELS[project.propertyType] || project.propertyType} • RERA: {project.reraNumber || 'N/A'} •{' '}
              <span className="font-semibold text-[#1D1E22]">
                GST {project.defaultGstPercent ?? 5}% ({project.taxMode === TaxMode.INCLUDED ? 'Including Tax' : 'Excluding Tax'})
              </span>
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
        </div>
      </div>

      {/* Inventory & Pricing Controls Bar */}
      {canManageUnits && (
        <div className="card-surface rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#FAF9F6]">
          <div className="text-xs font-semibold text-[#1D1E22]">
            Inventory, Floor Cost &amp; Excel Tools
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowExcelModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1E6B4B] bg-[#EEF7F2] text-[#1E6B4B] font-semibold hover:bg-[#E1F2E8]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel Upload &amp; Sample
            </button>
            <button
              type="button"
              onClick={() => {
                setPlanTab('plan');
                setShowPlanModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E6E2DA] bg-white font-semibold hover:border-[#A02B2D]"
            >
              <Layers className="w-3.5 h-3.5 text-[#A02B2D]" /> Plan Flats / Floor Cost
            </button>
            <button
              type="button"
              onClick={() => setShowTaxModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E6E2DA] bg-white font-semibold hover:border-[#A02B2D]"
            >
              <Percent className="w-3.5 h-3.5 text-[#A02B2D]" /> Tax Settings (GST)
            </button>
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
            {project.towers?.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAddUnit(true)}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg btn-primary font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Unit
              </button>
            )}
          </div>
        </div>
      )}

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
        <div className="card-surface rounded-xl p-10 text-center space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#1D1E22]">
              No inventory added to {project.name} yet
            </h2>
            <p className="text-xs text-[#6E6F73]">
              Upload a bulk Excel sheet for{' '}
              <strong>{PROPERTY_TYPE_LABELS[project.propertyType] || project.propertyType}</strong>{' '}
              units, or plan floors &amp; units directly below.
            </p>
          </div>
          {canManageUnits && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setShowExcelModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#1E6B4B] bg-[#EEF7F2] text-[#1E6B4B] font-semibold hover:bg-[#E1F2E8]"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Bulk Upload via Excel ({PROPERTY_TYPE_LABELS[project.propertyType] || project.propertyType})
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlanTab('plan');
                  setShowPlanModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg btn-primary font-semibold"
              >
                <Layers className="w-4 h-4" />
                Plan Flats / Plots &amp; Floor Cost
              </button>
              {hasPermission(PermissionCode.PROJECTS_MANAGE) && (
                <button
                  type="button"
                  onClick={() => setShowAddTower(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E6E2DA] bg-white font-semibold hover:border-[#A02B2D]"
                >
                  <Plus className="w-4 h-4" /> Add Tower Manually
                </button>
              )}
            </div>
          )}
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
                        onClick={() => openUnitInspector(u)}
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
                        <div className="text-[10px] opacity-80 mt-0.5 truncate">
                          {u.unitName ? `${u.unitName} • ` : ''}
                          {u.dimensions ? `${u.dimensions} • ` : `${u.carpetAreaSqFt} sq.ft • `}
                          {u.status}
                        </div>
                        {u.buyer && (
                          <div className="text-[10px] font-semibold mt-1 truncate text-[#1D1E22] bg-white/70 px-1.5 py-0.5 rounded">
                            {u.buyer.fullName}
                          </div>
                        )}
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
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 border border-[#E6E2DA] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
              <div>
                <h3 className="text-lg font-semibold">
                  Unit {selectedUnit.unitNumber}{' '}
                  {selectedUnit.unitName ? `— ${selectedUnit.unitName}` : ''} ({selectedUnit.unitType})
                </h3>
                <p className="text-xs text-[#6E6F73]">
                  Floor {selectedUnit.floorNumber} • {selectedUnit.facing || 'Standard'} Facing
                  {selectedUnit.dimensions ? ` • Size: ${selectedUnit.dimensions}` : ''}
                </p>
              </div>
              <span className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${STATUS_BADGE[selectedUnit.status] || 'bg-[#F8F6F2] border-[#E6E2DA] text-[#1D1E22]'}`}>
                {selectedUnit.status}
              </span>
            </div>

            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#6E6F73]">
                  Carpet / Super Built-up{selectedUnit.dimensions ? ` (${selectedUnit.dimensions})` : ''}
                </span>
                <span className="font-semibold">
                  {selectedUnit.carpetAreaSqFt} / {selectedUnit.superBuiltUpSqFt} sq.ft
                </span>
              </div>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <span className="text-[#6E6F73]">Base Price</span>
                  {canManageUnits && (
                    <button
                      type="button"
                      onClick={() => setShowUnitCostEditor((v) => !v)}
                      className="text-[11px] font-semibold text-[#A02B2D] hover:underline"
                    >
                      {showUnitCostEditor ? 'Cancel' : 'Edit Cost / Size'}
                    </button>
                  )}
                </div>
                <span className="font-semibold">{formatCurrencyINR(selectedUnit.basePrice)}</span>
              </div>

              {showUnitCostEditor && canManageUnits && (
                <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-3 space-y-2.5">
                  <div className="font-semibold text-[#1D1E22]">Edit Flat Name, Size &amp; Cost</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Unit / Flat Name</label>
                      <input
                        value={unitCostForm.unitName}
                        onChange={(e) =>
                          setUnitCostForm((f) => ({ ...f, unitName: e.target.value }))
                        }
                        placeholder="e.g. Corner Villa / Shop 1"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Dimensions (W x L ft)</label>
                      <input
                        value={unitCostForm.dimensions}
                        onChange={(e) =>
                          setUnitCostForm((f) => ({ ...f, dimensions: e.target.value }))
                        }
                        placeholder="e.g. 30x40 ft"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Carpet Area (sq.ft)</label>
                      <input
                        type="number"
                        value={unitCostForm.carpetAreaSqFt}
                        onChange={(e) =>
                          setUnitCostForm((f) => ({
                            ...f,
                            carpetAreaSqFt: Number(e.target.value),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Super Built-up (sq.ft)</label>
                      <input
                        type="number"
                        value={unitCostForm.superBuiltUpSqFt}
                        onChange={(e) =>
                          setUnitCostForm((f) => ({
                            ...f,
                            superBuiltUpSqFt: Number(e.target.value),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Base Cost (INR)</label>
                      <input
                        type="number"
                        value={unitCostForm.basePrice}
                        onChange={(e) =>
                          setUnitCostForm((f) => ({ ...f, basePrice: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Floor Rise (INR)</label>
                      <input
                        type="number"
                        value={unitCostForm.floorRiseAmount}
                        onChange={(e) =>
                          setUnitCostForm((f) => ({
                            ...f,
                            floorRiseAmount: Number(e.target.value),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">PLC (INR)</label>
                      <input
                        type="number"
                        value={unitCostForm.plcAmount}
                        onChange={(e) =>
                          setUnitCostForm((f) => ({ ...f, plcAmount: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Rate / Sq.Ft (optional)</label>
                      <input
                        type="number"
                        value={unitCostForm.ratePerSqFt}
                        onChange={(e) => {
                          const r = Number(e.target.value);
                          setUnitCostForm((f) => ({
                            ...f,
                            ratePerSqFt: r,
                            basePrice: r > 0 ? Math.round(f.superBuiltUpSqFt * r) : f.basePrice,
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingDetails}
                      onClick={async () => {
                        await handleUpdateUnitDetails(
                          selectedUnit.id,
                          {
                            unitName: unitCostForm.unitName,
                            dimensions: unitCostForm.dimensions,
                            carpetAreaSqFt: Number(unitCostForm.carpetAreaSqFt),
                            superBuiltUpSqFt: Number(unitCostForm.superBuiltUpSqFt),
                            ratePerSqFt:
                              unitCostForm.ratePerSqFt > 0
                                ? Number(unitCostForm.ratePerSqFt)
                                : undefined,
                            basePrice: Number(unitCostForm.basePrice),
                            floorRiseAmount: Number(unitCostForm.floorRiseAmount),
                            plcAmount: Number(unitCostForm.plcAmount),
                          },
                          'Cost & Size Saved',
                        );
                        setShowUnitCostEditor(false);
                      }}
                      className="px-3 py-1.5 rounded-md btn-primary font-semibold disabled:opacity-50"
                    >
                      {savingDetails ? 'Saving...' : 'Save Unit Cost'}
                    </button>
                  </div>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#6E6F73]">Floor Rise + PLC</span>
                <span className="font-semibold">
                  {formatCurrencyINR(selectedUnit.floorRiseAmount + selectedUnit.plcAmount)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <span className="text-[#6E6F73]">
                    GST ({selectedUnit.gstPercent}% •{' '}
                    {selectedUnit.taxMode === TaxMode.INCLUDED ? 'Including Tax' : 'Excluding Tax'})
                  </span>
                  {canManageUnits && (
                    <button
                      type="button"
                      onClick={() => setShowUnitTaxEditor((v) => !v)}
                      className="text-[11px] font-semibold text-[#A02B2D] hover:underline"
                    >
                      {showUnitTaxEditor ? 'Cancel' : 'Edit Tax'}
                    </button>
                  )}
                </div>
                <span className="font-semibold">
                  {selectedUnit.taxMode === TaxMode.INCLUDED
                    ? `Included (${formatCurrencyINR(selectedUnit.gstAmount ?? 0)})`
                    : `+ ${formatCurrencyINR(selectedUnit.gstAmount ?? 0)}`}
                </span>
              </div>

              {showUnitTaxEditor && canManageUnits && (
                <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#1D1E22]">Manage Unit GST &amp; Tax Mode</span>
                    <div className="flex items-center gap-1">
                      {[0, 5, 12, 18].map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setUnitTaxForm((f) => ({ ...f, gstPercent: rate }))}
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            Number(unitTaxForm.gstPercent) === rate
                              ? 'bg-[#A02B2D] text-white border-[#A02B2D]'
                              : 'bg-white border-[#E6E2DA] text-[#6E6F73]'
                          }`}
                        >
                          {rate}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Custom GST (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={unitTaxForm.gstPercent}
                        onChange={(e) =>
                          setUnitTaxForm((f) => ({ ...f, gstPercent: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6E6F73] mb-1">Tax Mode</label>
                      <select
                        value={unitTaxForm.taxMode}
                        onChange={(e) =>
                          setUnitTaxForm((f) => ({ ...f, taxMode: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white"
                      >
                        <option value={TaxMode.EXCLUDED}>Excluding Tax (+GST Extra)</option>
                        <option value={TaxMode.INCLUDED}>Including Tax (All-Inclusive)</option>
                      </select>
                    </div>
                  </div>
                  {(() => {
                    const preview = calculateUnitPricing({
                      basePrice: selectedUnit.basePrice,
                      floorRiseAmount: selectedUnit.floorRiseAmount,
                      plcAmount: selectedUnit.plcAmount,
                      gstPercent: unitTaxForm.gstPercent,
                      taxMode: unitTaxForm.taxMode,
                    });
                    return (
                      <div className="flex items-center justify-between pt-1 border-t border-[#E6E2DA] text-[11px]">
                        <span className="text-[#6E6F73]">
                          New Total ({preview.taxMode === TaxMode.INCLUDED ? 'Incl. Tax' : `+${formatCurrencyINR(preview.gstAmount)} GST`}):{' '}
                          <strong className="text-[#1D1E22]">{formatCurrencyINR(preview.totalPrice)}</strong>
                        </span>
                        <button
                          type="button"
                          disabled={savingDetails}
                          onClick={async () => {
                            await handleUpdateUnitDetails(
                              selectedUnit.id,
                              {
                                gstPercent: Number(unitTaxForm.gstPercent),
                                taxMode: unitTaxForm.taxMode,
                              },
                              'Tax Updated',
                            );
                            setShowUnitTaxEditor(false);
                          }}
                          className="px-3 py-1 rounded-md btn-primary font-semibold disabled:opacity-50"
                        >
                          {savingDetails ? 'Saving...' : 'Apply Tax'}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="flex justify-between pt-2 border-t text-sm font-bold text-[#A02B2D]">
                <span>
                  {selectedUnit.taxMode === TaxMode.INCLUDED
                    ? 'Total Price (Including Tax)'
                    : 'All-Inclusive Price (With GST)'}
                </span>
                <span>{formatCurrencyINR(selectedUnit.totalPrice)}</span>
              </div>
            </div>

            {/* Agreements Process Checklist */}
            <div className="rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#1D1E22] flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-[#A02B2D]" /> Agreement Process Checklist
                </span>
                {detailsSavedMsg && (
                  <span className="text-[11px] font-semibold text-[#1E6B4B]">
                    ✓ {detailsSavedMsg}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition ${
                    agreementDraft.clientAgreementDone
                      ? 'bg-[#EEF7F2] border-[#BBDCCB] text-[#1E6B4B]'
                      : 'bg-white border-[#E6E2DA] text-[#4B4B4D]'
                  } ${canManageUnits ? 'cursor-pointer hover:border-[#A02B2D]' : ''}`}
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      disabled={!canManageUnits || savingDetails}
                      checked={agreementDraft.clientAgreementDone}
                      onChange={(e) =>
                        setAgreementDraft((d) => ({
                          ...d,
                          clientAgreementDone: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#1E6B4B] rounded"
                    />
                    Client Agreement
                  </span>
                  <span className="text-[10px] font-bold uppercase">
                    {agreementDraft.clientAgreementDone ? 'Done ✓' : 'Pending'}
                  </span>
                </label>

                <label
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition ${
                    agreementDraft.withoutPossessionAgreementDone
                      ? 'bg-[#EEF7F2] border-[#BBDCCB] text-[#1E6B4B]'
                      : 'bg-white border-[#E6E2DA] text-[#4B4B4D]'
                  } ${canManageUnits ? 'cursor-pointer hover:border-[#A02B2D]' : ''}`}
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      disabled={!canManageUnits || savingDetails}
                      checked={agreementDraft.withoutPossessionAgreementDone}
                      onChange={(e) =>
                        setAgreementDraft((d) => ({
                          ...d,
                          withoutPossessionAgreementDone: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#1E6B4B] rounded"
                    />
                    Without Possession Agreement
                  </span>
                  <span className="text-[10px] font-bold uppercase">
                    {agreementDraft.withoutPossessionAgreementDone ? 'Done ✓' : 'Pending'}
                  </span>
                </label>
              </div>

              {canManageUnits &&
                (agreementDraft.clientAgreementDone !== Boolean(selectedUnit.clientAgreementDone) ||
                  agreementDraft.withoutPossessionAgreementDone !==
                    Boolean(selectedUnit.withoutPossessionAgreementDone)) && (
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setAgreementDraft({
                          clientAgreementDone: Boolean(selectedUnit.clientAgreementDone),
                          withoutPossessionAgreementDone: Boolean(
                            selectedUnit.withoutPossessionAgreementDone,
                          ),
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white font-semibold text-[#6E6F73]"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      disabled={savingDetails}
                      onClick={() =>
                        handleUpdateUnitDetails(
                          selectedUnit.id,
                          agreementDraft,
                          'Agreements Saved',
                        )
                      }
                      className="px-4 py-1.5 rounded-lg btn-primary font-semibold disabled:opacity-50"
                    >
                      {savingDetails ? 'Saving...' : 'Save Agreements'}
                    </button>
                  </div>
                )}
            </div>

            {/* Buyer / Customer Details for Booked & Sold Units */}
            {(selectedUnit.status !== UnitStatus.AVAILABLE || selectedUnit.buyer) && (
              <div className="rounded-xl border border-[#BBD2E8] bg-[#F5F9FD] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#25537B] flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4" /> Buyer / Customer Details
                  </span>
                  {selectedUnit.buyer?.customerCode && (
                    <span className="font-mono text-[11px] font-semibold text-[#25537B] bg-white px-2 py-0.5 rounded border border-[#BBD2E8]">
                      {selectedUnit.buyer.customerCode}
                    </span>
                  )}
                </div>

                {selectedUnit.buyer ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#1D1E22]">{selectedUnit.buyer.fullName}</div>
                        <div className="text-[11px] text-[#6E6F73]">
                          {selectedUnit.buyer.customerType?.replace(/_/g, ' ')}
                          {selectedUnit.buyer.city ? ` • ${selectedUnit.buyer.city}` : ''}
                        </div>
                      </div>
                      <Link
                        href={`/crm/customers/${selectedUnit.buyer.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#BBD2E8] text-[#25537B] font-semibold hover:bg-[#EEF4FA]"
                      >
                        Customer 360 <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div className="flex items-center justify-between gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-[#E6E2DA]">
                        <a
                          href={`tel:${selectedUnit.buyer.primaryPhone}`}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#1D1E22] hover:text-[#A02B2D]"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#1E6B4B]" />
                          {selectedUnit.buyer.primaryPhone}
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(selectedUnit.buyer.primaryPhone);
                            setCopiedPhone(true);
                            setTimeout(() => setCopiedPhone(false), 1500);
                          }}
                          className="text-[#6E6F73] hover:text-[#1D1E22]"
                          title="Copy Phone"
                        >
                          {copiedPhone ? <Check className="w-3.5 h-3.5 text-[#1E6B4B]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {selectedUnit.buyer.email && (
                        <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] truncate">
                          <Mail className="w-3.5 h-3.5 text-[#25537B] shrink-0" />
                          <span className="truncate">{selectedUnit.buyer.email}</span>
                        </div>
                      )}

                      {selectedUnit.buyer.city && (
                        <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-[#E6E2DA]">
                          <MapPin className="w-3.5 h-3.5 text-[#A02B2D] shrink-0" />
                          <span>{selectedUnit.buyer.city}</span>
                        </div>
                      )}

                      {selectedUnit.buyer.secondaryPhone && (
                        <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-[#E6E2DA]">
                          <Phone className="w-3.5 h-3.5 text-[#6E6F73] shrink-0" />
                          <span>Alt: {selectedUnit.buyer.secondaryPhone}</span>
                        </div>
                      )}
                    </div>

                    {selectedUnit.booking && (
                      <div className="pt-2 border-t border-[#D7E4F2] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5B5C60]">
                        <span>
                          Booking: <strong className="text-[#1D1E22] font-mono">{selectedUnit.booking.bookingCode}</strong> ({selectedUnit.booking.status})
                        </span>
                        <span>
                          Agreement: <strong className="text-[#1D1E22]">{selectedUnit.booking.agreementStatus}</strong>
                        </span>
                        {selectedUnit.booking.executiveName && (
                          <span>Executive: <strong>{selectedUnit.booking.executiveName}</strong></span>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#5B5C60]">
                    No buyer assigned to this unit yet. {canManageUnits ? 'You can assign a buyer or change status below.' : ''}
                  </p>
                )}
              </div>
            )}

            {canManageUnits && (
              <div className="pt-3 border-t border-[#EFECE6] space-y-3">
                <div className="text-xs font-semibold text-[#1D1E22]">Admin: Change Status &amp; Buyer</div>
                <div className="grid grid-cols-3 gap-2">
                  {Object.values(UnitStatus).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditStatus(st)}
                      className={`py-2 rounded-lg text-xs font-semibold border transition ${
                        editStatus === st
                          ? 'bg-[#A02B2D] text-white border-[#A02B2D]'
                          : 'bg-white hover:bg-[#FAF9F6] border-[#E6E2DA] text-[#1D1E22]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {editStatus !== UnitStatus.AVAILABLE && (
                  <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-3 space-y-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBuyerMode('existing')}
                        className={`px-2.5 py-1 rounded-md font-semibold ${
                          buyerMode === 'existing'
                            ? 'bg-[#1D1E22] text-white'
                            : 'bg-white border border-[#E6E2DA] text-[#6E6F73]'
                        }`}
                      >
                        Select Existing Customer
                      </button>
                      <button
                        type="button"
                        onClick={() => setBuyerMode('new')}
                        className={`px-2.5 py-1 rounded-md font-semibold ${
                          buyerMode === 'new'
                            ? 'bg-[#1D1E22] text-white'
                            : 'bg-white border border-[#E6E2DA] text-[#6E6F73]'
                        }`}
                      >
                        + New Buyer Details
                      </button>
                    </div>

                    {buyerMode === 'existing' ? (
                      <select
                        value={editCustomerId}
                        onChange={(e) => setEditCustomerId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                      >
                        <option value="">-- Keep current / Select customer --</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.fullName} ({c.primaryPhone})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={newBuyer.name}
                          onChange={(e) => setNewBuyer({ ...newBuyer, name: e.target.value })}
                          placeholder="Buyer Full Name *"
                          className="col-span-2 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                        />
                        <input
                          value={newBuyer.phone}
                          onChange={(e) => setNewBuyer({ ...newBuyer, phone: e.target.value })}
                          placeholder="Phone Number *"
                          className="px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                        />
                        <input
                          value={newBuyer.email}
                          onChange={(e) => setNewBuyer({ ...newBuyer, email: e.target.value })}
                          placeholder="Email (optional)"
                          className="px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={savingUnit}
                  onClick={() => handleSaveUnitChanges(selectedUnit.id)}
                  className="w-full py-2.5 rounded-lg btn-primary text-xs font-semibold disabled:opacity-50"
                >
                  {savingUnit ? 'Saving Changes...' : `Save Status as ${editStatus}`}
                </button>
              </div>
            )}

            {selectedUnit.status === UnitStatus.AVAILABLE && (
              <Link
                href={`/bookings?projectId=${project.id}&unitId=${selectedUnit.id}`}
                className="block w-full text-center py-2.5 rounded-lg btn-primary text-xs font-semibold"
              >
                Book This Unit Now →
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
                <label className="block font-semibold mb-1">Unit / Flat Name</label>
                <input
                  value={unitForm.unitName}
                  onChange={(e) => setUnitForm({ ...unitForm, unitName: e.target.value })}
                  placeholder="e.g. Corner 3BHK / Plot 1"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Dimensions (W x L ft)</label>
                <input
                  value={unitForm.dimensions}
                  onChange={(e) => setUnitForm({ ...unitForm, dimensions: e.target.value })}
                  placeholder="e.g. 30x40"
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
              <div>
                <label className="block font-semibold mb-1">GST Rate (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={unitForm.gstPercent}
                  onChange={(e) => setUnitForm({ ...unitForm, gstPercent: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tax Mode</label>
                <select
                  value={unitForm.taxMode}
                  onChange={(e) => setUnitForm({ ...unitForm, taxMode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value={TaxMode.EXCLUDED}>Excluding Tax (+GST Extra)</option>
                  <option value={TaxMode.INCLUDED}>Including Tax (All-Inclusive)</option>
                </select>
              </div>
              <div className="col-span-2 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-[#6E6F73]">Calculated Final Price:</span>
                <strong className="text-[#A02B2D]">
                  {formatCurrencyINR(
                    calculateUnitPricing({
                      basePrice: unitForm.basePrice,
                      floorRiseAmount: unitForm.floorRiseAmount,
                      plcAmount: unitForm.plcAmount,
                      gstPercent: unitForm.gstPercent,
                      taxMode: unitForm.taxMode,
                    }).totalPrice,
                  )}
                </strong>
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
      {/* Project Tax Settings Modal */}
      {showTaxModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <Percent className="w-4 h-4 text-[#A02B2D]" /> Project Tax Settings (GST)
              </h3>
              <button type="button" onClick={() => setShowTaxModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProjectTax} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold mb-1.5">GST Rate (%)</label>
                <div className="flex items-center gap-1.5 mb-2">
                  {[0, 5, 12, 18].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() =>
                        setProjectTaxForm((f) => ({ ...f, defaultGstPercent: rate }))
                      }
                      className={`px-3 py-1.5 rounded-lg font-semibold border ${
                        Number(projectTaxForm.defaultGstPercent) === rate
                          ? 'bg-[#A02B2D] text-white border-[#A02B2D]'
                          : 'bg-white border-[#E6E2DA] text-[#6E6F73]'
                      }`}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  required
                  value={projectTaxForm.defaultGstPercent}
                  onChange={(e) =>
                    setProjectTaxForm((f) => ({
                      ...f,
                      defaultGstPercent: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1.5">Price Calculation Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setProjectTaxForm((f) => ({ ...f, taxMode: TaxMode.EXCLUDED }))
                    }
                    className={`p-3 rounded-xl border text-left transition ${
                      projectTaxForm.taxMode === TaxMode.EXCLUDED
                        ? 'bg-[#FBF2F2] border-[#A02B2D] text-[#A02B2D]'
                        : 'bg-white border-[#E6E2DA] text-[#4B4B4D]'
                    }`}
                  >
                    <div className="font-bold">Excluding Tax</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      GST added extra on top of Base Price
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setProjectTaxForm((f) => ({ ...f, taxMode: TaxMode.INCLUDED }))
                    }
                    className={`p-3 rounded-xl border text-left transition ${
                      projectTaxForm.taxMode === TaxMode.INCLUDED
                        ? 'bg-[#FBF2F2] border-[#A02B2D] text-[#A02B2D]'
                        : 'bg-white border-[#E6E2DA] text-[#4B4B4D]'
                    }`}
                  >
                    <div className="font-bold">Including Tax</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      GST is already included in Base Price
                    </div>
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={projectTaxForm.applyToExistingUnits}
                  onChange={(e) =>
                    setProjectTaxForm((f) => ({
                      ...f,
                      applyToExistingUnits: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#A02B2D]"
                />
                <span className="font-medium text-[#1D1E22]">
                  Apply this GST % &amp; Tax Mode to all existing units in {project.name}
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTaxModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProjectTax}
                  className="px-4 py-2 rounded-lg btn-primary font-semibold disabled:opacity-50"
                >
                  {savingProjectTax ? 'Applying...' : 'Save Tax Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Plan Flats & Floor-Wise Cost Modal */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#A02B2D]" /> Plan Flats / Plots &amp; Floor-Wise Cost
              </h3>
              <button type="button" onClick={() => setShowPlanModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPlanTab('plan')}
                className={`px-3.5 py-2 rounded-lg font-semibold ${
                  planTab === 'plan'
                    ? 'bg-[#A02B2D] text-white'
                    : 'bg-[#FAF9F6] border border-[#E6E2DA] text-[#4B4B4D]'
                }`}
              >
                1. Plan &amp; Generate Flats / Plots
              </button>
              <button
                type="button"
                onClick={() => setPlanTab('floors')}
                className={`px-3.5 py-2 rounded-lg font-semibold ${
                  planTab === 'floors'
                    ? 'bg-[#A02B2D] text-white'
                    : 'bg-[#FAF9F6] border border-[#E6E2DA] text-[#4B4B4D]'
                }`}
              >
                2. Edit Floor-Wise Cost ({floorPricingRows.length} Floors)
              </button>
            </div>

            {planTab === 'plan' ? (
              <form onSubmit={handlePlanUnitsSubmit} className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Select Existing Tower</label>
                  <select
                    value={planForm.towerId}
                    onChange={(e) => {
                      const t = project.towers?.find((x: any) => x.id === e.target.value);
                      setPlanForm((pf) => ({
                        ...pf,
                        towerId: e.target.value,
                        towerName: t ? t.name : pf.towerName,
                        towerCode: t ? t.code : pf.towerCode,
                        unitPrefix: t ? `${t.code}-` : pf.unitPrefix,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    <option value="">+ Create New Tower / Block</option>
                    {project.towers?.map((t: any) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tower / Block Name *</label>
                  <input
                    required
                    value={planForm.towerName}
                    onChange={(e) => setPlanForm({ ...planForm, towerName: e.target.value })}
                    placeholder="e.g. Tower C / Sector A"
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Block Code *</label>
                  <input
                    required
                    value={planForm.towerCode}
                    onChange={(e) => setPlanForm({ ...planForm, towerCode: e.target.value })}
                    placeholder="e.g. C"
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Start Floor (0=Ground/Plot)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.startFloor}
                    onChange={(e) => setPlanForm({ ...planForm, startFloor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">End Floor</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.endFloor}
                    onChange={(e) => setPlanForm({ ...planForm, endFloor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Flats / Units Per Floor *</label>
                  <input
                    type="number"
                    min={1}
                    value={planForm.unitsPerFloor}
                    onChange={(e) => setPlanForm({ ...planForm, unitsPerFloor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Number Prefix</label>
                  <input
                    value={planForm.unitPrefix}
                    onChange={(e) => setPlanForm({ ...planForm, unitPrefix: e.target.value })}
                    placeholder="e.g. C- or PLOT-"
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Flat / Plot Name Prefix</label>
                  <input
                    value={planForm.unitNamePrefix}
                    onChange={(e) => setPlanForm({ ...planForm, unitNamePrefix: e.target.value })}
                    placeholder="e.g. Flat / Shop / Plot"
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Unit Type</label>
                  <select
                    value={planForm.unitType}
                    onChange={(e) => setPlanForm({ ...planForm, unitType: e.target.value })}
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
                  <label className="block font-semibold mb-1">Width (ft)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.widthFt}
                    onChange={(e) => {
                      const w = Number(e.target.value);
                      const area = w > 0 && planForm.lengthFt > 0 ? Math.round(w * planForm.lengthFt) : planForm.superBuiltUpSqFt;
                      setPlanForm((pf) => ({
                        ...pf,
                        widthFt: w,
                        dimensions: w > 0 && pf.lengthFt > 0 ? `${w}x${pf.lengthFt}` : pf.dimensions,
                        carpetAreaSqFt: area,
                        superBuiltUpSqFt: area,
                        basePrice: pf.ratePerSqFt > 0 ? Math.round(area * pf.ratePerSqFt) : pf.basePrice,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Length (ft)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.lengthFt}
                    onChange={(e) => {
                      const l = Number(e.target.value);
                      const area = planForm.widthFt > 0 && l > 0 ? Math.round(planForm.widthFt * l) : planForm.superBuiltUpSqFt;
                      setPlanForm((pf) => ({
                        ...pf,
                        lengthFt: l,
                        dimensions: pf.widthFt > 0 && l > 0 ? `${pf.widthFt}x${l}` : pf.dimensions,
                        carpetAreaSqFt: area,
                        superBuiltUpSqFt: area,
                        basePrice: pf.ratePerSqFt > 0 ? Math.round(area * pf.ratePerSqFt) : pf.basePrice,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Rate / Sq.Ft (optional)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.ratePerSqFt}
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      setPlanForm((pf) => ({
                        ...pf,
                        ratePerSqFt: r,
                        basePrice: r > 0 ? Math.round(pf.superBuiltUpSqFt * r) : pf.basePrice,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Base Cost (Starting Floor)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.basePrice}
                    onChange={(e) => setPlanForm({ ...planForm, basePrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Rise Per Floor (+INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.floorRiseIncrement}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, floorRiseIncrement: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">PLC (INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.plcAmount}
                    onChange={(e) => setPlanForm({ ...planForm, plcAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>

                <div className="col-span-2 sm:col-span-3 space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF9F6] border border-[#E6E2DA] rounded-lg p-2.5">
                    <span className="font-medium text-[#1D1E22]">
                      Total Planned Units:{' '}
                      <strong>
                        {Math.max(0, planForm.endFloor - planForm.startFloor + 1) * planForm.unitsPerFloor}
                      </strong>{' '}
                      ({planForm.dimensions || `${planForm.superBuiltUpSqFt} sq.ft`})
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-[#A02B2D]">
                      <input
                        type="checkbox"
                        checked={useCustomFloorPrices}
                        onChange={(e) => {
                          setUseCustomFloorPrices(e.target.checked);
                          if (e.target.checked) {
                            const init: Record<number, number> = {};
                            for (let fl = planForm.startFloor; fl <= planForm.endFloor; fl++) {
                              init[fl] =
                                planForm.basePrice +
                                (fl - planForm.startFloor) * planForm.floorRiseIncrement;
                            }
                            setCustomFloorPrices(init);
                          }
                        }}
                        className="accent-[#A02B2D]"
                      />
                      Set Custom Cost Per Floor (1st, 2nd...)
                    </label>
                  </div>

                  {useCustomFloorPrices && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2 border border-[#E6E2DA] rounded-lg bg-white">
                      {Array.from(
                        { length: Math.max(0, planForm.endFloor - planForm.startFloor + 1) },
                        (_, idx) => planForm.startFloor + idx,
                      ).map((fl) => (
                        <div key={fl}>
                          <label className="block text-[10px] font-semibold text-[#6E6F73] mb-0.5">
                            {fl === 0 ? 'Ground / Plot Cost' : `Floor ${fl} Cost (INR)`}
                          </label>
                          <input
                            type="number"
                            value={customFloorPrices[fl] ?? planForm.basePrice}
                            onChange={(e) =>
                              setCustomFloorPrices((prev) => ({
                                ...prev,
                                [fl]: Number(e.target.value),
                              }))
                            }
                            className="w-full px-2 py-1.5 rounded border border-[#E6E2DA]"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 cursor-pointer text-[#4B4B4D]">
                    <input
                      type="checkbox"
                      checked={planForm.overwriteExisting}
                      onChange={(e) =>
                        setPlanForm({ ...planForm, overwriteExisting: e.target.checked })
                      }
                      className="accent-[#A02B2D]"
                    />
                    Overwrite cost &amp; size if unit number already exists
                  </label>
                </div>

                <div className="col-span-2 sm:col-span-3 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPlanModal(false)}
                    className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPlan}
                    className="px-4 py-2 rounded-lg btn-primary font-semibold disabled:opacity-50"
                  >
                    {savingPlan ? 'Generating...' : 'Generate Planned Units'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSaveFloorPricing} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Apply Scope (Tower / All Towers)</label>
                  <select
                    value={floorScopeTowerId}
                    onChange={(e) => setFloorScopeTowerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    <option value="">All Towers in {project.name}</option>
                    {project.towers?.map((t: any) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.code})
                      </option>
                    ))}
                  </select>
                </div>

                {floorPricingRows.length === 0 ? (
                  <p className="py-6 text-center text-[#6E6F73]">
                    No units created yet. Use Tab 1 or Excel Upload first.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {floorPricingRows.map((row, idx) => (
                      <div
                        key={row.floorNumber}
                        className="grid grid-cols-3 gap-2 items-center p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA]"
                      >
                        <div>
                          <div className="font-bold text-[#1D1E22]">
                            {row.floorNumber === 0 ? 'Ground / Plot (0)' : `Floor ${row.floorNumber}`}
                          </div>
                          <div className="text-[10px] text-[#6E6F73]">{row.unitCount} units</div>
                        </div>
                        <div>
                          <label className="block text-[10px] text-[#6E6F73] mb-0.5">
                            Base Cost (INR)
                          </label>
                          <input
                            type="number"
                            value={row.basePrice}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setFloorPricingRows((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, basePrice: v } : item)),
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded border border-[#E6E2DA] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[#6E6F73] mb-0.5">
                            Floor Rise (INR)
                          </label>
                          <input
                            type="number"
                            value={row.floorRiseAmount}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setFloorPricingRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, floorRiseAmount: v } : item,
                                ),
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded border border-[#E6E2DA] bg-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPlanModal(false)}
                    className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPlan || floorPricingRows.length === 0}
                    className="px-4 py-2 rounded-lg btn-primary font-semibold disabled:opacity-50"
                  >
                    {savingPlan ? 'Updating...' : 'Apply Floor-Wise Costs'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ExcelInventoryModal
        open={showExcelModal}
        onClose={() => setShowExcelModal(false)}
        project={project}
        onUploaded={(res) => {
          if (res?.project) setProject(res.project);
          loadProject(true);
        }}
      />
    </div>
  );
}
