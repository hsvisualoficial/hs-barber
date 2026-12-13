'use client';

import { useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Users,
  Calendar,
  BarChart3,
  PieChart,
  UserCheck,
  UserX,
  Gift,
  Send,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  analyticsApi,
  DashboardStats,
  ServiceReport,
  ProfessionalReport,
  RetentionReport,
} from '@/lib/api';
import { ExportButton } from '@/components/ExportButton';
import {
  exportData,
  ExportFormat,
  prepareDashboardExport,
  prepareServiceExport,
  prepareProfessionalExport,
} from '@/lib/export';

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendValue,
  loading,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ElementType;
  trend?: 'up' | 'down';
  trendValue?: string;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <div className="bg-brand-card rounded-2xl border border-brand-border p-6 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-4 bg-brand-bg rounded w-20"></div>
          <div className="w-10 h-10 bg-brand-bg rounded-xl"></div>
        </div>
        <div className="mt-4">
          <div className="h-8 bg-brand-bg rounded w-24 mb-2"></div>
          <div className="h-3 bg-brand-bg rounded w-16"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-brand-card rounded-2xl border border-brand-border p-4 sm:p-6 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs sm:text-sm font-medium text-brand-muted">{title}</span>
        <div className="w-9 h-9 sm:w-10 sm:h-10 bg-brand-goldSoft rounded-xl flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-brand-dark" />
        </div>
      </div>
      <div className="mt-3 sm:mt-4">
        <span className="text-xl sm:text-3xl font-bold text-brand-dark break-words">{value}</span>
        {subtitle && <p className="text-xs sm:text-sm text-brand-muted mt-1">{subtitle}</p>}
        {trend && trendValue && (
          <div className={`flex items-center gap-1 mt-2 text-xs sm:text-sm ${
            trend === 'up' ? 'text-green-600' : 'text-red-600'
          }`}>
            {trend === 'up' ? (
              <TrendingUp className="w-4 h-4" />
            ) : (
              <TrendingDown className="w-4 h-4" />
            )}
            {trendValue}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AnaliticosPage() {
  const [selectedPeriod, setSelectedPeriod] = useState<'today' | 'week' | 'month'>('month');
  const [sendingCampaign, setSendingCampaign] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [services, setServices] = useState<ServiceReport[]>([]);
  const [professionals, setProfessionals] = useState<ProfessionalReport[]>([]);
  const [retention, setRetention] = useState<RetentionReport | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        setError(null);

        const endDate = new Date().toISOString().split('T')[0];
        const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
          .toISOString()
          .split('T')[0];

        const [dashboardStats, serviceData, professionalData, retentionData] = await Promise.all([
          analyticsApi.getDashboard().catch(() => null),
          analyticsApi.getServiceReport(monthStart, endDate).catch(() => []),
          analyticsApi.getProfessionalReport(monthStart, endDate).catch(() => []),
          analyticsApi.getRetention().catch(() => null),
        ]);

        setStats(dashboardStats);
        setServices(serviceData || []);
        setProfessionals(professionalData || []);
        setRetention(retentionData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar dados');
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  const handleSendBirthdayCampaign = async () => {
    setSendingCampaign('birthday');
    try {
      const result = await analyticsApi.sendBirthdayMessages();
      alert(`${result.sentCount} mensagens de aniversario enviadas!`);
    } catch {
      alert('Erro ao enviar mensagens de aniversario');
    } finally {
      setSendingCampaign(null);
    }
  };

  const handleSendReactivationCampaign = async () => {
    setSendingCampaign('reactivation');
    try {
      const result = await analyticsApi.sendReactivationCampaign(60);
      alert(`${result.sentCount} mensagens de reativacao enviadas!`);
    } catch {
      alert('Erro ao enviar campanha de reativacao');
    } finally {
      setSendingCampaign(null);
    }
  };

  const handleExport = (format: ExportFormat) => {
    if (!stats) return;
    const data = prepareDashboardExport(stats);
    exportData(data, format, {
      filename: `analiticos-${new Date().toISOString().split('T')[0]}`,
      title: 'Relatório Analítico',
      subtitle: `Período: ${selectedPeriod === 'today' ? 'Hoje' : selectedPeriod === 'week' ? 'Semana' : 'Mês'}`,
    });
  };

  const handleExportServices = (format: ExportFormat) => {
    if (!services.length) return;
    const data = prepareServiceExport(services);
    exportData(data, format, {
      filename: `servicos-${new Date().toISOString().split('T')[0]}`,
      title: 'Relatório de Serviços',
      subtitle: 'Serviços mais realizados do mês',
    });
  };

  const handleExportProfessionals = (format: ExportFormat) => {
    if (!professionals.length) return;
    const data = prepareProfessionalExport(professionals);
    exportData(data, format, {
      filename: `profissionais-${new Date().toISOString().split('T')[0]}`,
      title: 'Desempenho por Profissional',
      subtitle: 'Métricas do mês atual',
    });
  };

  // Get current period stats
  const currentStats = stats ? {
    revenue: stats[selectedPeriod].revenue,
    appointments: stats[selectedPeriod].appointments,
    confirmationRate: stats.confirmationRate,
    averageTicket: stats.averageTicket,
    completed: selectedPeriod === 'today' ? stats.today.completed : undefined,
  } : null;

  // Top services from stats
  const topServices = stats?.month.topServices || [];

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Analíticos</h1>
          <p className="text-brand-muted">Acompanhe o desempenho do seu negócio</p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
          <div className="flex items-center gap-2 text-red-700">
            <AlertCircle className="h-5 w-5" />
            <span className="font-medium">Erro ao carregar dados</span>
          </div>
          <p className="mt-2 text-sm text-red-600">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-red-100 text-red-700 rounded-full text-sm font-medium hover:bg-red-200"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Analíticos</h1>
          <p className="text-brand-muted">Acompanhe o desempenho do seu negócio</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 w-full sm:w-auto">
          <div className="grid grid-cols-3 sm:flex gap-2 w-full sm:w-auto">
            {(['today', 'week', 'month'] as const).map((period) => (
              <button
                key={period}
                onClick={() => setSelectedPeriod(period)}
                className={`min-h-[44px] lg:min-h-0 px-3 sm:px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                  selectedPeriod === period
                    ? 'bg-brand-dark text-white'
                    : 'bg-brand-card border border-brand-border text-brand-dark hover:bg-brand-goldSoft/60'
                }`}
              >
                {period === 'today' ? 'Hoje' : period === 'week' ? 'Semana' : 'Mês'}
              </button>
            ))}
          </div>
          <ExportButton onExport={handleExport} disabled={loading || !stats} />
        </div>
      </div>

      {/* Main Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          title="Receita"
          value={currentStats ? formatCurrency(currentStats.revenue) : '-'}
          icon={DollarSign}
          loading={loading}
        />
        <StatCard
          title="Agendamentos"
          value={currentStats?.appointments || 0}
          subtitle={currentStats?.completed ? `${currentStats.completed} concluídos` : undefined}
          icon={Calendar}
          loading={loading}
        />
        <StatCard
          title="Taxa de Confirmação"
          value={currentStats ? `${currentStats.confirmationRate}%` : '-'}
          icon={UserCheck}
          trend={currentStats && currentStats.confirmationRate >= 80 ? 'up' : 'down'}
          trendValue={currentStats && currentStats.confirmationRate >= 80 ? 'Boa taxa' : 'Melhorar'}
          loading={loading}
        />
        <StatCard
          title="Ticket Médio"
          value={currentStats ? formatCurrency(currentStats.averageTicket) : '-'}
          icon={BarChart3}
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Services */}
        <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <PieChart className="w-5 h-5 text-brand-dark" />
              <h2 className="text-lg font-semibold text-brand-dark">Serviços Mais Realizados</h2>
            </div>
            {services.length > 0 && (
              <button
                onClick={() => handleExportServices('xlsx')}
                className="text-sm text-brand-dark hover:underline font-medium"
              >
                Exportar
              </button>
            )}
          </div>
          {loading ? (
            <div className="space-y-4">
              {Array(5).fill(0).map((_, i) => (
                <div key={i} className="animate-pulse">
                  <div className="flex justify-between mb-1">
                    <div className="h-4 bg-brand-bg rounded w-24"></div>
                    <div className="h-4 bg-brand-bg rounded w-16"></div>
                  </div>
                  <div className="h-2 bg-brand-bg rounded-full"></div>
                </div>
              ))}
            </div>
          ) : topServices.length > 0 ? (
            <div className="space-y-4">
              {topServices.map((service) => {
                const maxCount = topServices[0].count;
                const percentage = (service.count / maxCount) * 100;
                return (
                  <div key={service.name}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-brand-dark">{service.name}</span>
                      <span className="text-sm text-brand-muted">{service.count} atendimentos</span>
                    </div>
                    <div className="h-2 bg-brand-bg rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-dark rounded-full transition-all duration-500"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-brand-muted">
              Sem dados de serviços no período
            </div>
          )}
        </div>

        {/* Professional Performance */}
        <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-dark" />
              <h2 className="text-lg font-semibold text-brand-dark">Desempenho por Profissional</h2>
            </div>
            {professionals.length > 0 && (
              <button
                onClick={() => handleExportProfessionals('xlsx')}
                className="text-sm text-brand-dark hover:underline font-medium"
              >
                Exportar
              </button>
            )}
          </div>
          {loading ? (
            <div className="space-y-4">
              {Array(3).fill(0).map((_, i) => (
                <div key={i} className="flex items-center justify-between p-3 bg-brand-bg rounded-xl animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-brand-border rounded-full"></div>
                    <div>
                      <div className="h-4 bg-brand-border rounded w-24 mb-1"></div>
                      <div className="h-3 bg-brand-border rounded w-16"></div>
                    </div>
                  </div>
                  <div className="h-4 bg-brand-border rounded w-20"></div>
                </div>
              ))}
            </div>
          ) : professionals.length > 0 ? (
            <div className="space-y-4">
              {professionals.map((prof, index) => (
                <div key={prof.id} className="flex items-center justify-between p-3 bg-brand-bg rounded-xl">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-medium ${
                      index === 0 ? 'bg-brand-dark text-brand-gold' : index === 1 ? 'bg-brand-gold text-brand-dark' : 'bg-brand-muted text-white'
                    }`}>
                      {index + 1}
                    </div>
                    <div>
                      <p className="font-medium text-brand-dark">{prof.name}</p>
                      <p className="text-sm text-brand-muted">{prof.appointments} atendimentos</p>
                    </div>
                  </div>
                  <span className="font-semibold text-brand-dark">{formatCurrency(prof.revenue)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-brand-muted">
              Sem dados de profissionais no período
            </div>
          )}
        </div>
      </div>

      {/* Retention & Campaigns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Client Retention */}
        <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-6">
            <UserCheck className="w-5 h-5 text-brand-dark" />
            <h2 className="text-lg font-semibold text-brand-dark">Retenção de Clientes</h2>
          </div>
          {loading ? (
            <div className="grid grid-cols-2 gap-4">
              {Array(4).fill(0).map((_, i) => (
                <div key={i} className="text-center p-4 bg-brand-bg rounded-2xl animate-pulse">
                  <div className="h-8 bg-brand-border rounded w-12 mx-auto mb-2"></div>
                  <div className="h-4 bg-brand-border rounded w-20 mx-auto"></div>
                </div>
              ))}
            </div>
          ) : retention ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center p-4 bg-brand-bg rounded-2xl">
                  <p className="text-3xl font-bold text-brand-dark">{retention.totalClients}</p>
                  <p className="text-sm text-brand-muted mt-1">Total de Clientes</p>
                </div>
                <div className="text-center p-4 bg-green-50 rounded-2xl">
                  <p className="text-3xl font-bold text-green-700">{retention.activeClients}</p>
                  <p className="text-sm text-brand-muted mt-1">Clientes Ativos</p>
                </div>
                <div className="text-center p-4 bg-yellow-50 rounded-2xl">
                  <p className="text-3xl font-bold text-yellow-700">{retention.newThisMonth}</p>
                  <p className="text-sm text-brand-muted mt-1">Novos este Mês</p>
                </div>
                <div className="text-center p-4 bg-red-50 rounded-2xl">
                  <p className="text-3xl font-bold text-red-600">{retention.inactiveClients}</p>
                  <p className="text-sm text-brand-muted mt-1">Inativos (+60 dias)</p>
                </div>
              </div>
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-brand-muted">Taxa de Retenção</span>
                  <span className="text-sm font-bold text-brand-dark">{retention.retentionRate}%</span>
                </div>
                <div className="h-3 bg-brand-bg rounded-full overflow-hidden">
                  <div
                    className="h-full bg-brand-dark rounded-full"
                    style={{ width: `${retention.retentionRate}%` }}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-8 text-brand-muted">
              Sem dados de retenção disponíveis
            </div>
          )}
        </div>

        {/* Campaigns */}
        <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-6">
            <Send className="w-5 h-5 text-brand-dark" />
            <h2 className="text-lg font-semibold text-brand-dark">Campanhas</h2>
          </div>
          <div className="space-y-4">
            <div className="p-4 border border-brand-border rounded-2xl">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-brand-dark rounded-2xl flex items-center justify-center shrink-0">
                  <Gift className="w-6 h-6 text-brand-gold" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-brand-dark">Aniversariantes do Dia</h3>
                  <p className="text-sm text-brand-muted mt-1">
                    Envie mensagens de parabéns com desconto especial para aniversariantes de hoje.
                  </p>
                  <button
                    onClick={handleSendBirthdayCampaign}
                    disabled={sendingCampaign === 'birthday'}
                    className="mt-3 w-full sm:w-auto min-h-[44px] lg:min-h-0 px-5 py-2 bg-brand-dark text-white rounded-full text-sm font-medium hover:bg-brand-dark/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {sendingCampaign === 'birthday' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Enviando...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Enviar Campanha
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 border border-brand-border rounded-2xl">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-brand-goldSoft rounded-2xl flex items-center justify-center shrink-0">
                  <UserX className="w-6 h-6 text-brand-dark" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-brand-dark">Reativar Clientes Inativos</h3>
                  <p className="text-sm text-brand-muted mt-1">
                    Envie mensagens para {retention?.inactiveClients || 0} clientes que não visitam há mais de 60 dias.
                  </p>
                  <button
                    onClick={handleSendReactivationCampaign}
                    disabled={sendingCampaign === 'reactivation'}
                    className="mt-3 w-full sm:w-auto min-h-[44px] lg:min-h-0 px-5 py-2 bg-brand-dark text-white rounded-full text-sm font-medium hover:bg-brand-dark/90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {sendingCampaign === 'reactivation' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Enviando...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Enviar Campanha
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
