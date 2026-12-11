import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api-client';
import { LotStatus } from '../types/api';

interface AdminLotRow {
  id: string;
  name: string;
  type: string;
  status: LotStatus;
  capacity: number;
  address: string;
  city: string;
  state: string | null;
  source: string;
}

interface CsvPreviewResult {
  totalRows: number;
  validCount: number;
  errorCount: number;
  duplicateCount: number;
  canConfirm: boolean;
  errors: Array<{ rowNumber: number; message: string }>;
  duplicates: Array<{
    rowNumber: number;
    name: string;
    reason: string;
  }>;
}

export const AdminPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string>('pending');
  const [csvText, setCsvText] = useState(
    'name,type,lat,lng,capacity,spots_free,address,city,state,country_code,hourly_ngn\nSagamu Interchange Hub,lot,6.8432,3.6358,120,90,Expressway Junction,Sagamu,Ogun,NG,500',
  );
  const [preview, setPreview] = useState<CsvPreviewResult | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [rateInput, setRateInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin';

  const { data: lots } = useQuery({
    queryKey: ['admin-lots', statusFilter],
    enabled: Boolean(isAdmin),
    queryFn: () =>
      apiRequest<AdminLotRow[]>(
        statusFilter ? `/admin/lots?status=${statusFilter}` : '/admin/lots',
      ),
  });

  const { data: rateData } = useQuery({
    queryKey: ['admin-espees-rate'],
    enabled: Boolean(isAdmin),
    queryFn: () =>
      apiRequest<{ espeesPerNgn: number }>('/admin/settings/espees-rate'),
  });

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-navy">Admin Access Required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Only accounts with role <strong>admin</strong> can access moderation,
          bulk CSV import, and Espees exchange rate settings.
        </p>
        <Link
          to="/explore"
          className="mt-5 inline-block rounded-xl bg-navy px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to Map
        </Link>
      </div>
    );
  }

  const handleModerate = async (
    lotId: string,
    action: 'approve' | 'reject',
  ) => {
    setError(null);
    setNotice(null);
    await apiRequest(`/admin/lots/${lotId}/${action}`, {
      method: 'POST',
      body: {
        reason:
          action === 'approve'
            ? 'Approved via Admin Console'
            : 'Rejected via Admin Console',
      },
    });
    setNotice(`Lot ${action}d.`);
    await queryClient.invalidateQueries({ queryKey: ['admin-lots'] });
  };

  const handlePreviewCsv = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<CsvPreviewResult>(
        '/admin/lots/import/preview',
        {
          method: 'POST',
          body: { csv: csvText },
        },
      );
      setPreview(res);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'CSV preview failed.',
      );
    }
  };

  const handleConfirmCsv = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        importedCount: number;
        skippedDuplicates: number;
      }>('/admin/lots/import/confirm', {
        method: 'POST',
        body: { csv: csvText, skipDuplicates },
      });
      setNotice(
        `Imported ${res.importedCount} lot(s) atomically (skipped ${res.skippedDuplicates} duplicates).`,
      );
      setPreview(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-lots'] });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'CSV import failed.',
      );
    }
  };

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ espeesPerNgn: number }>(
        '/admin/settings/espees-rate',
        {
          method: 'PUT',
          body: { espeesPerNgn: Number(rateInput) },
        },
      );
      setNotice(`Updated global rate to 1 NGN = ${res.espeesPerNgn} ESP.`);
      setRateInput('');
      await queryClient.invalidateQueries({ queryKey: ['admin-espees-rate'] });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Rate update failed.',
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="h-7 w-7 text-emerald-600" />
        <div>
          <h1 className="text-2xl font-extrabold text-navy">Admin Console</h1>
          <p className="text-sm text-slate-600">
            Moderate pending lots, run validate-then-confirm CSV imports, and
            set the Espees conversion rate.
          </p>
        </div>
      </div>

      {notice && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Moderation Queue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-navy">Lot Moderation</h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="pending">Pending</option>
              <option value="active">Active</option>
              <option value="rejected">Rejected</option>
              <option value="">All</option>
            </select>
          </div>

          <div className="mt-4 space-y-2.5">
            {(lots ?? []).length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No lots matching filter.
              </p>
            ) : (
              (lots ?? []).map((lot) => (
                <div
                  key={lot.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5"
                >
                  <div>
                    <p className="text-sm font-bold text-navy">{lot.name}</p>
                    <p className="text-xs text-slate-500">
                      {lot.address}, {lot.city} • {lot.capacity} bays ({lot.status})
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleModerate(lot.id, 'approve')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleModerate(lot.id, 'reject')}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right 5 cols: Espees Rate + CSV Bulk Import */}
        <div className="space-y-6 lg:col-span-5">
          <form
            onSubmit={handleSaveRate}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card"
          >
            <h2 className="text-base font-bold text-navy">
              Global Espees Rate (`espees_per_ngn`)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Current rate: <strong>1 NGN = {rateData?.espeesPerNgn ?? '—'} ESP</strong>
            </p>
            <div className="mt-3 flex gap-2">
              <input
                type="number"
                step="0.0001"
                required
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                placeholder="e.g. 0.0012"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white"
              >
                Update Rate
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <h2 className="flex items-center gap-2 text-base font-bold text-navy">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              CSV Bulk Import (Validate → Confirm)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Detects row errors and same-name duplicates within 50 m before
              inserting atomically.
            </p>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="mt-3 w-full rounded-xl border border-slate-200 p-2.5 font-mono text-[11px]"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handlePreviewCsv()}
                className="rounded-xl border border-navy px-4 py-2 text-xs font-bold text-navy hover:bg-slate-50"
              >
                1. Preview & Validate
              </button>
              {preview && preview.validCount > 0 && preview.errorCount === 0 && (
                <button
                  type="button"
                  onClick={() => void handleConfirmCsv()}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                >
                  2. Confirm Import ({preview.validCount})
                </button>
              )}
            </div>

            {preview && (
              <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
                <p className="font-bold text-navy">
                  Valid: {preview.validCount} • Errors: {preview.errorCount} •
                  50m Duplicates: {preview.duplicateCount}
                </p>
                {preview.duplicateCount > 0 && (
                  <label className="flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                    />
                    Skip 50 m duplicate rows on confirm
                  </label>
                )}
                {preview.errors.map((err) => (
                  <p key={err.rowNumber} className="text-red-600">
                    Row {err.rowNumber}: {err.message}
                  </p>
                ))}
                {preview.duplicates.map((dup) => (
                  <p key={dup.rowNumber} className="text-amber-700">
                    Row {dup.rowNumber} ({dup.name}): {dup.reason}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
