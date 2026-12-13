'use client';

import { useState, useEffect, useCallback } from 'react';
import { TrendingUp, ChevronDown, CheckCircle, Clock } from 'lucide-react';

interface CommissionEntry {
  id: string;
  paidAt: string;
  client: { id: string; name: string };
  appointment: {
    startTime: string;
    service: { id: string; name: string };
  };
  finalAmount: number;
  commissionRate: number;
  commissionAmount: number;
  commissionPayoutId: string | null;
}

interface CommissionSummary {
  pending: { amount: number; paymentCount: number; totalServicesValue: number };
  paid: { amount: number; payoutCount: number };
  awaitingPayout: { amount: number; payoutCount: number };
  total: { earned: number };
}

export default function ProfessionalComissoesPage() {
  const [period, setPeriod] = useState('current');
  const [summary, setSummary] = useState<CommissionSummary | null>(null);
  const [pendingEntries, setPendingEntries] = useState<CommissionEntry[]>([]);
  const [paidEntries, setPaidEntries] = useState<CommissionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const getDateRange = useCallback(() => {
    const now = new Date();
    let startDate: Date;
    const endDate = new Date();

    switch (period) {
      case 'last':
        startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        endDate.setDate(0); // Last day of previous month
        break;
      case 'last3':
        startDate = new Date(now.getFullYear(), now.getMonth() - 3, 1);
        break;
      default: // current
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
    }

    return {
      startDate: startDate.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
    };
  }, [period]);

  useEffect(() => {
    const fetchCommissions = async () => {
      setLoading(true);
      setError('');

      try {
        const token = localStorage.getItem('accessToken');
        if (!token) return;

        const { startDate, endDate } = getDateRange();

        // Fetch summary and entries in parallel
        const [summaryRes, entriesRes] = await Promise.all([
          fetch(`/api/finance/my/commissions?startDate=${startDate}&endDate=${endDate}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`/api/finance/my/commission-entries?startDate=${startDate}&endDate=${endDate}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        if (summaryRes.ok) {
          const summaryData = await summaryRes.json();
          setSummary(summaryData.data);
        }

        if (entriesRes.ok) {
          const entriesData = await entriesRes.json();
          setPendingEntries(entriesData.data.pending || []);
          setPaidEntries(entriesData.data.paid || []);
        }
      } catch {
        setError('Erro ao carregar comissoes');
      } finally {
        setLoading(false);
      }
    };

    fetchCommissions();
  }, [period, getDateRange]);

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Minhas Comissoes</h1>
          <p className="text-brand-muted">Acompanhe seus ganhos</p>
        </div>

        <div className="relative w-full sm:w-auto">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="w-full sm:w-auto min-h-[44px] lg:min-h-0 appearance-none bg-brand-card border border-brand-border rounded-full px-4 py-2 pr-10 text-base sm:text-sm focus:ring-2 focus:ring-brand-dark focus:border-transparent"
          >
            <option value="current">Este mes</option>
            <option value="last">Mes passado</option>
            <option value="last3">Ultimos 3 meses</option>
          </select>
          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-muted pointer-events-none" />
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-red-600">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-brand-dark rounded-2xl p-6 text-white">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-white/10 rounded-xl">
              <TrendingUp className="w-6 h-6 text-brand-gold" />
            </div>
            <span className="text-brand-gold">Total Ganho</span>
          </div>
          <p className="text-3xl font-bold">{formatCurrency(summary?.total.earned || 0)}</p>
          <p className="text-white/70 text-sm mt-1">No periodo selecionado</p>
        </div>

        <div className="bg-brand-card rounded-2xl p-6 border border-brand-border">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-yellow-100 rounded-xl">
              <Clock className="w-6 h-6 text-yellow-700" />
            </div>
            <span className="text-brand-muted">A Receber</span>
          </div>
          <p className="text-3xl font-bold text-brand-dark">{formatCurrency(summary?.pending.amount || 0)}</p>
          <p className="text-brand-muted text-sm mt-1">{summary?.pending.paymentCount || 0} atendimentos</p>
        </div>

        <div className="bg-brand-card rounded-2xl p-6 border border-brand-border">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-green-100 rounded-xl">
              <CheckCircle className="w-6 h-6 text-green-700" />
            </div>
            <span className="text-brand-muted">Pago</span>
          </div>
          <p className="text-3xl font-bold text-brand-dark">{formatCurrency(summary?.paid.amount || 0)}</p>
          <p className="text-brand-muted text-sm mt-1">{summary?.paid.payoutCount || 0} repasses</p>
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <div className="w-8 h-8 border-4 border-brand-border border-t-brand-dark rounded-full animate-spin" />
        </div>
      )}

      {/* Pending Commissions */}
      {!loading && pendingEntries.length > 0 && (
        <div className="bg-brand-card rounded-2xl border border-brand-border overflow-hidden">
          <div className="p-4 border-b border-brand-border">
            <h2 className="font-semibold text-brand-dark flex items-center gap-2">
              <Clock className="w-5 h-5 text-yellow-600" />
              A Receber
            </h2>
          </div>
          <div className="divide-y divide-brand-border">
            {pendingEntries.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between p-4">
                <div className="flex items-center gap-4">
                  <div className="text-center">
                    <p className="text-sm font-medium text-brand-dark">{formatDate(entry.paidAt)}</p>
                  </div>
                  <div>
                    <p className="font-medium text-brand-dark">{entry.client?.name || 'Cliente'}</p>
                    <p className="text-sm text-brand-muted">{entry.appointment?.service?.name || 'Servico'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-brand-muted">{formatCurrency(Number(entry.finalAmount))} x {Number(entry.commissionRate)}%</p>
                  <p className="font-bold text-brand-dark">{formatCurrency(Number(entry.commissionAmount))}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="p-4 bg-yellow-50 border-t border-yellow-100 flex items-center justify-between">
            <span className="font-medium text-yellow-800">Total a receber</span>
            <span className="font-bold text-yellow-800">
              {formatCurrency(pendingEntries.reduce((sum, e) => sum + Number(e.commissionAmount), 0))}
            </span>
          </div>
        </div>
      )}

      {/* Paid Commissions */}
      {!loading && paidEntries.length > 0 && (
        <div className="bg-brand-card rounded-2xl border border-brand-border overflow-hidden">
          <div className="p-4 border-b border-brand-border">
            <h2 className="font-semibold text-brand-dark flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-600" />
              Pagos
            </h2>
          </div>
          <div className="divide-y divide-brand-border">
            {paidEntries.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between p-4 opacity-75">
                <div className="flex items-center gap-4">
                  <div className="text-center">
                    <p className="text-sm font-medium text-brand-dark">{formatDate(entry.paidAt)}</p>
                  </div>
                  <div>
                    <p className="font-medium text-brand-dark">{entry.client?.name || 'Cliente'}</p>
                    <p className="text-sm text-brand-muted">{entry.appointment?.service?.name || 'Servico'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-brand-muted">Incluido em repasse</p>
                  <p className="font-bold text-green-700">{formatCurrency(Number(entry.commissionAmount))}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {!loading && pendingEntries.length === 0 && paidEntries.length === 0 && (
        <div className="bg-brand-card rounded-2xl border border-brand-border p-12 text-center">
          <TrendingUp className="w-12 h-12 text-brand-muted/50 mx-auto mb-4" />
          <p className="text-brand-muted">Nenhuma comissao encontrada no periodo</p>
        </div>
      )}
    </div>
  );
}
