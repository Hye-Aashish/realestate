'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Building2, MapPin, ArrowRight, Tag, Plus, Search, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ExcelUploadPanel, ProjectSummary } from '@/components/ExcelInventoryModal';
import { PermissionCode, PropertyType, PROPERTY_TYPE_LABELS, TaxMode } from '@/shared';

export default function ProjectsPage() {
  const { hasPermission } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [search, setSearch] = useState('');
  const [propertyTypeFilter, setPropertyTypeFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [createdProject, setCreatedProject] = useState<ProjectSummary | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: '',
    location: '',
    village: '',
    city: 'Surat',
    zone: '',
    reraNumber: '',
    propertyType: PropertyType.RESIDENTIAL as string,
    status: 'ONGOING',
    expectedCompletion: '2027-12',
    description: '',
    defaultGstPercent: 5,
    taxMode: TaxMode.EXCLUDED as string,
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<any[]>('/projects');
      setProjects(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load projects');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setCreating(true);
    try {
      const created = await apiFetch<ProjectSummary>('/projects', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          defaultGstPercent: Number(form.defaultGstPercent),
        }),
      });
      setForm({
        name: '',
        location: '',
        village: '',
        city: 'Surat',
        zone: '',
        reraNumber: '',
        propertyType: PropertyType.RESIDENTIAL,
        status: 'ONGOING',
        expectedCompletion: '2027-12',
        description: '',
        defaultGstPercent: 5,
        taxMode: TaxMode.EXCLUDED,
      });
      setCreatedProject(created);
      loadProjects();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create project');
    } finally {
      setCreating(false);
    }
  };

  const filtered = projects.filter((p) => {
    const normalizedType = p.propertyType === 'PLOTTED' ? PropertyType.PLOT : p.propertyType;
    if (propertyTypeFilter && normalizedType !== propertyTypeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q) ||
      (p.village || '').toLowerCase().includes(q) ||
      p.city.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      (PROPERTY_TYPE_LABELS[normalizedType] || normalizedType).toLowerCase().includes(q)
    );
  });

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
          <h1 className="text-2xl font-semibold tracking-tight text-[#1D1E22]">
            Projects & Property Inventory ({projects.length} Sites)
          </h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Live multi-site inventory backed by MongoDB Atlas, scoped by your assigned projects.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={propertyTypeFilter}
            onChange={(e) => setPropertyTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white text-xs outline-none focus:border-[#A02B2D]"
          >
            <option value="">All Property Types</option>
            {Object.values(PropertyType).map((pt) => (
              <option key={pt} value={pt}>
                {PROPERTY_TYPE_LABELS[pt]}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-[#6E6F73] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter site or city..."
              className="pl-9 pr-3 py-2 rounded-lg border border-[#E6E2DA] bg-white text-xs outline-none focus:border-[#A02B2D]"
            />
          </div>

          {hasPermission(PermissionCode.PROJECTS_MANAGE) && (
            <button
              type="button"
              onClick={() => {
                setCreatedProject(null);
                setShowCreate(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-primary text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add New Site
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#6E6F73]">Loading sites...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((p) => (
            <div key={p.id} className="card-surface rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] font-semibold text-[#A02B2D]">
                      {p.code}
                    </span>
                    <h2 className="text-lg font-semibold mt-0.5">{p.name}</h2>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FAF9F6] border border-[#E6E2DA] text-[#1D1E22]">
                    {p.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-1.5 text-xs text-[#6E6F73]">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    {p.location}
                    {p.village ? `, ${p.village}` : ''}, {p.city} •{' '}
                    {PROPERTY_TYPE_LABELS[p.propertyType] || p.propertyType}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E6E2DA] text-[11px] font-medium text-[#4B4B4D]">
                    GST {p.defaultGstPercent ?? 5}% •{' '}
                    {p.taxMode === TaxMode.INCLUDED ? 'Including Tax' : 'Excluding Tax'}
                  </span>
                </div>

                {p.offers?.length > 0 && (
                  <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FDF6EA] text-[#8A530F] text-[11px] font-semibold">
                    <Tag className="w-3 h-3" />
                    {p.offers[0].title}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 mt-4 text-center tabular-nums">
                  <div className="p-2 rounded-lg bg-[#EEF7F2]">
                    <div className="text-sm font-bold text-[#1E6B4B]">{p.unitStats.available}</div>
                    <div className="text-[10px] text-[#1E6B4B] font-medium">Available</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#EEF4FA]">
                    <div className="text-sm font-bold text-[#25537B]">{p.unitStats.booked}</div>
                    <div className="text-[10px] text-[#25537B] font-medium">Booked</div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#F1F0ED]">
                    <div className="text-sm font-bold text-[#5B5C60]">{p.unitStats.sold}</div>
                    <div className="text-[10px] text-[#5B5C60] font-medium">Sold</div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#EFECE6] flex items-center justify-between text-xs">
                <span className="text-[#6E6F73] flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" />
                  {p._count.towers} Towers • {p.unitStats.total} Units • {p._count.leads} Leads
                </span>
                <Link
                  href={`/projects/${p.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#A02B2D] hover:underline"
                >
                  Manage Site <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create New Site 2-Step Wizard Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <div>
                <h3 className="text-base font-semibold">
                  {createdProject
                    ? 'Step 2 of 2: Bulk Upload Inventory (Excel)'
                    : 'Step 1 of 2: Add New Project / Site'}
                </h3>
                <p className="text-[11px] text-[#6E6F73]">
                  {createdProject
                    ? `Property saved! Upload flats/plots/units directly into ${createdProject.name}.`
                    : 'First create the property, then download its matching Excel sample & upload units.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setCreatedProject(null);
                }}
                className="p-1 rounded hover:bg-[#F8F6F2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdProject ? (
              <ExcelUploadPanel
                project={createdProject}
                onUploaded={() => loadProjects()}
                actionFooter={
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreate(false);
                        setCreatedProject(null);
                      }}
                      className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                    >
                      Done
                    </button>
                    <Link
                      href={`/projects/${createdProject.id}`}
                      className="px-4 py-2 rounded-lg border border-[#A02B2D] text-[#A02B2D] font-semibold hover:bg-[#FBF2F2]"
                    >
                      Open {createdProject.name} →
                    </Link>
                  </>
                }
              />
            ) : (
            <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Project Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Shyam Imperial"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Area *</label>
                <input
                  required
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="e.g. Vesu, Pal, Gota"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Village</label>
                <input
                  value={form.village}
                  onChange={(e) => setForm({ ...form, village: e.target.value })}
                  placeholder="e.g. Rundh, Magdalla, Gaviyer"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">City *</label>
                <input
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Zone</label>
                <input
                  value={form.zone}
                  onChange={(e) => setForm({ ...form, zone: e.target.value })}
                  placeholder="e.g. South Surat, West"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Property Type</label>
                <select
                  value={form.propertyType}
                  onChange={(e) => setForm({ ...form, propertyType: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {Object.values(PropertyType).map((pt) => (
                    <option key={pt} value={pt}>
                      {PROPERTY_TYPE_LABELS[pt]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Project Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value="UPCOMING">Upcoming</option>
                  <option value="ONGOING">Ongoing</option>
                  <option value="READY_TO_MOVE">Ready to Move</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">RERA Number</label>
                <input
                  value={form.reraNumber}
                  onChange={(e) => setForm({ ...form, reraNumber: e.target.value })}
                  placeholder="PR/GJ/..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Expected Completion</label>
                <input
                  value={form.expectedCompletion}
                  onChange={(e) => setForm({ ...form, expectedCompletion: e.target.value })}
                  placeholder="2027-12"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Default GST Rate (%)</label>
                <div className="flex items-center gap-1.5 mb-1.5">
                  {[0, 5, 12, 18].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setForm({ ...form, defaultGstPercent: rate })}
                      className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                        Number(form.defaultGstPercent) === rate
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
                  value={form.defaultGstPercent}
                  onChange={(e) => setForm({ ...form, defaultGstPercent: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tax Mode</label>
                <select
                  value={form.taxMode}
                  onChange={(e) => setForm({ ...form, taxMode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value={TaxMode.EXCLUDED}>Excluding Tax (+GST Extra)</option>
                  <option value={TaxMode.INCLUDED}>Including Tax (All-Inclusive)</option>
                </select>
                <p className="text-[10px] text-[#6E6F73] mt-1">
                  {form.taxMode === TaxMode.INCLUDED
                    ? 'Base price already includes GST.'
                    : 'GST will be added on top of base price.'}
                </p>
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-lg btn-primary font-semibold disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Project & Add Inventory →'}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
