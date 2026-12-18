'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, FileSpreadsheet, Upload, X, CheckCircle2 } from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '@/lib/api';
import { PropertyType, PROPERTY_TYPE_LABELS } from '@/shared';

export interface ProjectSummary {
  id: string;
  code: string;
  name: string;
  propertyType?: string;
}

function normalizePt(pt?: string): string {
  if (!pt) return PropertyType.RESIDENTIAL;
  return pt === 'PLOTTED' ? PropertyType.PLOT : pt;
}

export function ExcelUploadPanel({
  project,
  onUploaded,
  actionFooter,
}: {
  project: ProjectSummary;
  onUploaded?: (res: any) => void;
  actionFooter?: React.ReactNode;
}) {
  const projectPt = normalizePt(project.propertyType);
  const [templateType, setTemplateType] = useState<string>(projectPt);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setTemplateType(normalizePt(project.propertyType));
    setSummary(null);
    setErrorMsg('');
    setExcelFile(null);
  }, [project.id, project.propertyType]);

  const ptLabel = PROPERTY_TYPE_LABELS[templateType] || templateType;

  const handleDownloadSample = async () => {
    setErrorMsg('');
    try {
      const blob = await apiDownloadBlob(
        `/projects/units/sample-excel?propertyType=${encodeURIComponent(templateType)}`,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.code.toLowerCase()}-sample-${templateType.toLowerCase()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not download sample Excel file');
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excelFile) return;
    setErrorMsg('');
    setUploading(true);
    setSummary(null);
    try {
      const fd = new FormData();
      fd.append('file', excelFile);
      const res = await apiFetch<any>(`/projects/${project.id}/units/import-excel`, {
        method: 'POST',
        body: fd,
      });
      setSummary(res);
      setExcelFile(null);
      if (onUploaded) onUploaded(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Excel upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#BBDCCB] bg-[#EEF7F2] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="text-[#1E6B4B] font-semibold">Target Property: </span>
          <strong className="font-mono text-[#1D1E22]">{project.code}</strong>{' '}
          <strong className="text-[#1D1E22]">— {project.name}</strong>
        </div>
        <span className="px-2 py-0.5 rounded bg-white border border-[#BBDCCB] text-[#1E6B4B] font-semibold">
          {PROPERTY_TYPE_LABELS[projectPt] || projectPt}
        </span>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6] text-xs text-[#A02B2D]">
          {errorMsg}
        </div>
      )}

      <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-2.5 text-xs">
        <div className="font-semibold text-[#1D1E22]">
          Step 1: Download {ptLabel} Sample Excel (.xlsx)
        </div>
        <p className="text-[#6E6F73]">
          Download the ready-made Excel template for <strong>{ptLabel}</strong> inventory (Tower/Block, Unit Name/Number, Floor, Dimensions W×L, Rate/Sq.Ft, Base Cost, GST).
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {projectPt === PropertyType.MIXED && (
            <select
              value={templateType}
              onChange={(e) => setTemplateType(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white font-semibold"
            >
              {Object.values(PropertyType).map((pt) => (
                <option key={pt} value={pt}>
                  {PROPERTY_TYPE_LABELS[pt]} Rows
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#1E6B4B] bg-white text-[#1E6B4B] font-semibold hover:bg-[#EEF7F2]"
          >
            <Download className="w-3.5 h-3.5" /> Download {ptLabel} Sample (.xlsx)
          </button>
        </div>
      </div>

      <form onSubmit={handleUpload} className="space-y-3 text-xs">
        <div className="font-semibold text-[#1D1E22]">
          Step 2: Upload Filled Excel into {project.name}
        </div>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
          className="w-full px-3 py-2.5 rounded-lg border border-dashed border-[#A02B2D] bg-[#FBF2F2]/40 text-xs"
        />

        {summary && (
          <div className="rounded-xl bg-[#EEF7F2] border border-[#BBDCCB] p-3 text-[#1E6B4B] space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Uploaded into {project.name}: {summary.created} Created, {summary.updated} Updated
              {summary.towersCreated ? `, ${summary.towersCreated} New Blocks` : ''}
            </div>
            <Link
              href={`/projects/${project.id}`}
              className="inline-block font-semibold underline text-[#1E6B4B]"
            >
              View {project.name} Inventory →
            </Link>
            {summary.errors?.length > 0 && (
              <div className="text-[#A02B2D] text-[11px]">
                Warnings: {summary.errors.join(' | ')}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          {actionFooter}
          <button
            type="submit"
            disabled={!excelFile || uploading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-primary font-semibold disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading...' : `Upload into ${project.name}`}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ExcelInventoryModal({
  open,
  onClose,
  project,
  onUploaded,
}: {
  open: boolean;
  onClose: () => void;
  project: ProjectSummary | null;
  onUploaded?: (res: any) => void;
}) {
  if (!open || !project) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 border border-[#E6E2DA] shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#1E6B4B]" /> Excel Bulk Upload &amp; Sample
          </h3>
          <button type="button" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <ExcelUploadPanel
          project={project}
          onUploaded={onUploaded}
          actionFooter={
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
            >
              Close
            </button>
          }
        />
      </div>
    </div>
  );
}
