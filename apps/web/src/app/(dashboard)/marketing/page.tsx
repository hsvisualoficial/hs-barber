'use client';

import { useState, useEffect } from 'react';
import {
  Megaphone,
  Users,
  Star,
  Send,
  Plus,
  Crown,
  UserPlus,
  Clock,
  Gift,
  TrendingUp,
} from 'lucide-react';

interface Campaign {
  id: string;
  name: string;
  status: string;
  segmentType: string;
  totalRecipients: number;
  sentCount: number;
  createdAt: string;
}

interface SegmentOverview {
  all: number;
  new: number;
  loyal: number;
  inactive: number;
  vip: number;
  birthdayMonth: number;
}

const segmentInfo = {
  ALL: { name: 'Todos', icon: Users, color: 'bg-brand-bg text-brand-dark' },
  VIP: { name: 'VIP', icon: Crown, color: 'bg-brand-dark text-brand-gold' },
  NEW: { name: 'Novos', icon: UserPlus, color: 'bg-brand-goldSoft text-brand-dark' },
  LOYAL: { name: 'Fiéis', icon: Star, color: 'bg-brand-dark text-brand-gold' },
  INACTIVE: { name: 'Inativos', icon: Clock, color: 'bg-brand-bg text-brand-muted' },
  BIRTHDAY_MONTH: { name: 'Aniversariantes', icon: Gift, color: 'bg-brand-goldSoft text-brand-dark' },
};

const statusLabels: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Rascunho', color: 'bg-gray-100 text-gray-700' },
  SCHEDULED: { label: 'Agendada', color: 'bg-blue-100 text-blue-700' },
  SENDING: { label: 'Enviando', color: 'bg-yellow-100 text-yellow-700' },
  COMPLETED: { label: 'Concluída', color: 'bg-green-100 text-green-700' },
};

export default function MarketingPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [segments, setSegments] = useState<SegmentOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [ratingStats, setRatingStats] = useState({ average: 4.7, total: 156 });
  const [showNewCampaign, setShowNewCampaign] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    message: '',
    segmentType: 'ALL',
    scheduledDate: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Simulated data - replace with API call
    setCampaigns([
      {
        id: '1',
        name: 'Promoção de Janeiro',
        status: 'COMPLETED',
        segmentType: 'ALL',
        totalRecipients: 250,
        sentCount: 248,
        createdAt: '2026-01-02',
      },
      {
        id: '2',
        name: 'Reativação Clientes Inativos',
        status: 'SENDING',
        segmentType: 'INACTIVE',
        totalRecipients: 45,
        sentCount: 23,
        createdAt: '2026-01-04',
      },
      {
        id: '3',
        name: 'Aniversariantes do Mês',
        status: 'SCHEDULED',
        segmentType: 'BIRTHDAY_MONTH',
        totalRecipients: 12,
        sentCount: 0,
        createdAt: '2026-01-05',
      },
    ]);
    setSegments({
      all: 450,
      new: 32,
      loyal: 87,
      inactive: 45,
      vip: 23,
      birthdayMonth: 12,
    });
    setLoading(false);
  }, []);

  const handleCloseModal = () => {
    setShowNewCampaign(false);
    setFormData({ name: '', message: '', segmentType: 'ALL', scheduledDate: '' });
  };

  const getRecipientCount = (segmentType: string): number => {
    if (!segments) return 0;
    const segmentMap: Record<string, keyof SegmentOverview> = {
      ALL: 'all',
      NEW: 'new',
      LOYAL: 'loyal',
      INACTIVE: 'inactive',
      VIP: 'vip',
      BIRTHDAY_MONTH: 'birthdayMonth',
    };
    return segments[segmentMap[segmentType]] || 0;
  };

  const handleSubmitCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.message) {
      alert('Nome e mensagem sao obrigatorios');
      return;
    }

    setSaving(true);
    await new Promise(resolve => setTimeout(resolve, 500));

    const newCampaign: Campaign = {
      id: Date.now().toString(),
      name: formData.name,
      status: formData.scheduledDate ? 'SCHEDULED' : 'SENDING',
      segmentType: formData.segmentType,
      totalRecipients: getRecipientCount(formData.segmentType),
      sentCount: 0,
      createdAt: new Date().toISOString().split('T')[0],
    };

    setCampaigns(prev => [newCampaign, ...prev]);
    handleCloseModal();
    setSaving(false);
    alert(formData.scheduledDate ? 'Campanha agendada com sucesso!' : 'Campanha iniciada!');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark flex items-center gap-2">
            <Megaphone className="h-6 w-6 text-brand-dark shrink-0" />
            Marketing
          </h1>
          <p className="text-sm sm:text-base text-brand-muted">
            Campanhas, segmentação de clientes e avaliações
          </p>
        </div>

        <button
          onClick={() => setShowNewCampaign(true)}
          className="w-full sm:w-auto min-h-[44px] lg:min-h-0 flex items-center justify-center gap-2 px-5 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 font-medium"
        >
          <Plus className="h-4 w-4" />
          Nova Campanha
        </button>
      </div>

      {/* Rating Stats */}
      <div className="bg-brand-dark rounded-2xl p-6 text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-brand-gold text-sm font-medium">Avaliação Média</p>
            <div className="flex items-center gap-2 mt-1">
              <Star className="h-8 w-8 fill-brand-gold text-brand-gold" />
              <span className="text-4xl font-bold">{ratingStats.average}</span>
              <span className="text-white/70">/ 5.0</span>
            </div>
            <p className="text-sm text-white/75 mt-1">
              Baseado em {ratingStats.total} avaliações
            </p>
          </div>
          <div className="text-right">
            <TrendingUp className="h-12 w-12 text-brand-gold/40" />
          </div>
        </div>
      </div>

      {/* Segments */}
      <div>
        <h2 className="text-lg font-semibold text-brand-dark mb-4">Segmentos de Clientes</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          {Object.entries(segmentInfo).map(([key, info]) => {
            const Icon = info.icon;
            const count = segments?.[key.toLowerCase() as keyof SegmentOverview] ||
                         (key === 'BIRTHDAY_MONTH' ? segments?.birthdayMonth : 0);

            return (
              <div key={key} className="bg-brand-card rounded-2xl border border-brand-border p-4 text-center">
                <div className={`inline-flex p-3 rounded-xl ${info.color} mb-2`}>
                  <Icon className="h-5 w-5" />
                </div>
                <p className="text-2xl font-bold text-brand-dark">{count}</p>
                <p className="text-sm text-brand-muted">{info.name}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Campaigns */}
      <div>
        <h2 className="text-lg font-semibold text-brand-dark mb-4">Campanhas Recentes</h2>

        {/* Mobile Campaigns Cards */}
        <div className="md:hidden space-y-3">
          {campaigns.map((campaign) => {
            const segment = segmentInfo[campaign.segmentType as keyof typeof segmentInfo];
            const SegmentIcon = segment?.icon || Users;
            const status = statusLabels[campaign.status];
            const progress = campaign.totalRecipients > 0
              ? (campaign.sentCount / campaign.totalRecipients) * 100
              : 0;

            return (
              <div key={campaign.id} className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-brand-dark truncate">{campaign.name}</p>
                    <p className="text-xs text-brand-muted">
                      {new Date(campaign.createdAt).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${status?.color}`}>
                    {status?.label}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded-lg ${segment?.color}`}>
                      <SegmentIcon className="h-4 w-4" />
                    </div>
                    <span className="text-brand-dark">{segment?.name}</span>
                  </div>
                  <span className="text-brand-muted">
                    {campaign.sentCount} / {campaign.totalRecipients}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-brand-muted mb-1">
                    <span>Progresso</span>
                    <span>{progress.toFixed(0)}%</span>
                  </div>
                  <div className="h-2 bg-brand-bg rounded-full overflow-hidden">
                    <div
                      className="h-full bg-brand-dark rounded-full transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {campaigns.length === 0 && (
            <div className="bg-brand-card rounded-2xl border border-brand-border p-8 text-center text-brand-muted">
              Nenhuma campanha criada ainda
            </div>
          )}
        </div>

        {/* Desktop Campaigns Table */}
        <div className="hidden md:block bg-brand-card rounded-2xl border border-brand-border overflow-hidden">
          <table className="w-full">
            <thead className="bg-brand-bg border-b border-brand-border">
              <tr>
                <th className="text-left p-4 font-medium text-brand-muted">Campanha</th>
                <th className="text-left p-4 font-medium text-brand-muted">Segmento</th>
                <th className="text-left p-4 font-medium text-brand-muted">Destinatários</th>
                <th className="text-left p-4 font-medium text-brand-muted">Progresso</th>
                <th className="text-left p-4 font-medium text-brand-muted">Status</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((campaign) => {
                const segment = segmentInfo[campaign.segmentType as keyof typeof segmentInfo];
                const SegmentIcon = segment?.icon || Users;
                const status = statusLabels[campaign.status];
                const progress = campaign.totalRecipients > 0
                  ? (campaign.sentCount / campaign.totalRecipients) * 100
                  : 0;

                return (
                  <tr key={campaign.id} className="border-t border-brand-border hover:bg-brand-bg/50">
                    <td className="p-4">
                      <p className="font-medium text-brand-dark">{campaign.name}</p>
                      <p className="text-sm text-brand-muted">
                        {new Date(campaign.createdAt).toLocaleDateString('pt-BR')}
                      </p>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg ${segment?.color}`}>
                          <SegmentIcon className="h-4 w-4" />
                        </div>
                        <span className="text-sm text-brand-dark">{segment?.name}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="text-sm text-brand-dark">
                        {campaign.sentCount} / {campaign.totalRecipients}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="w-24">
                        <div className="h-2 bg-brand-bg rounded-full overflow-hidden">
                          <div
                            className="h-full bg-brand-dark rounded-full transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <p className="text-xs text-brand-muted mt-1">
                          {progress.toFixed(0)}%
                        </p>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${status?.color}`}>
                        {status?.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {campaigns.length === 0 && (
            <div className="p-8 text-center text-brand-muted">
              Nenhuma campanha criada ainda
            </div>
          )}
        </div>
      </div>

      {/* New Campaign Modal */}
      {showNewCampaign && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-brand-card border border-brand-border rounded-2xl p-5 sm:p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-brand-dark mb-4">Nova Campanha</h2>
            <form onSubmit={handleSubmitCampaign} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-1">Nome da campanha *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Ex: Promocao de Verao"
                  required
                  className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-1">Segmento de clientes</label>
                <select
                  value={formData.segmentType}
                  onChange={(e) => setFormData(prev => ({ ...prev, segmentType: e.target.value }))}
                  className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                >
                  {Object.entries(segmentInfo).map(([key, info]) => (
                    <option key={key} value={key}>
                      {info.name} ({getRecipientCount(key)} clientes)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-1">Mensagem *</label>
                <textarea
                  value={formData.message}
                  onChange={(e) => setFormData(prev => ({ ...prev, message: e.target.value }))}
                  placeholder="Digite a mensagem que sera enviada aos clientes..."
                  rows={4}
                  required
                  className="w-full px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
                <p className="text-xs text-brand-muted mt-1">
                  Use {'{nome}'} para personalizar com o nome do cliente
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-1">Agendar envio (opcional)</label>
                <input
                  type="datetime-local"
                  value={formData.scheduledDate}
                  onChange={(e) => setFormData(prev => ({ ...prev, scheduledDate: e.target.value }))}
                  className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
                <p className="text-xs text-brand-muted mt-1">
                  Deixe vazio para enviar imediatamente
                </p>
              </div>
              <div className="p-4 bg-brand-bg rounded-xl">
                <p className="text-sm font-medium text-brand-dark">Resumo da campanha:</p>
                <p className="text-sm text-brand-muted mt-1">
                  Sera enviada para <span className="font-bold text-brand-dark">{getRecipientCount(formData.segmentType)}</span> clientes
                  do segmento <span className="font-bold text-brand-dark">{segmentInfo[formData.segmentType as keyof typeof segmentInfo]?.name}</span>
                </p>
              </div>
              <div className="flex gap-3 sm:gap-4 pt-4">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={saving}
                  className="flex-1 min-h-[44px] px-4 py-2 border border-brand-border text-brand-dark rounded-full hover:bg-brand-bg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[44px] px-4 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 disabled:opacity-50"
                >
                  {saving ? 'Criando...' : formData.scheduledDate ? 'Agendar Campanha' : 'Enviar Agora'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
