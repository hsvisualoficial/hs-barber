'use client';

import { useState, useEffect } from 'react';
import {
  User,
  Trophy,
  Target,
  Star,
  TrendingUp,
  Award,
  Users,
  DollarSign,
  Calendar,
  Medal,
  Share2,
  Instagram,
} from 'lucide-react';

interface ProfileStats {
  thisMonth: {
    appointments: number;
    revenue: number;
    commission: number;
    uniqueClients: number;
  };
  ratings: {
    average: number;
    total: number;
  };
  ranking: {
    position: number;
    totalProfessionals: number;
  } | null;
}

interface Goal {
  id: string;
  type: string;
  targetValue: number;
  currentValue: number;
  bonusAmount?: number;
}

interface Badge {
  id: string;
  type: string;
  name: string;
  description: string;
  iconUrl?: string;
  earnedAt: string;
}

interface LoyalClient {
  id: string;
  name: string;
  visits: number;
}

export default function PerfilPage() {
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [loyalClients, setLoyalClients] = useState<LoyalClient[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulated data - replace with API call
    setStats({
      thisMonth: {
        appointments: 42,
        revenue: 8750.00,
        commission: 2625.00,
        uniqueClients: 28,
      },
      ratings: {
        average: 4.8,
        total: 156,
      },
      ranking: {
        position: 2,
        totalProfessionals: 8,
      },
    });
    setGoals([
      { id: '1', type: 'REVENUE', targetValue: 10000, currentValue: 8750, bonusAmount: 200 },
      { id: '2', type: 'APPOINTMENTS', targetValue: 50, currentValue: 42 },
      { id: '3', type: 'NEW_CLIENTS', targetValue: 10, currentValue: 6 },
    ]);
    setBadges([
      { id: '1', type: 'TOP_RATED', name: 'Avaliacao Perfeita', description: '5 estrelas em 10 avaliacoes consecutivas', earnedAt: '2026-01-01' },
      { id: '2', type: 'HIGH_EARNER', name: 'Top Vendedor', description: 'Maior faturamento do mes', earnedAt: '2025-12-01' },
      { id: '3', type: 'LOYALTY_MASTER', name: 'Fidelizador', description: '20 clientes que retornaram 3x ou mais', earnedAt: '2025-11-15' },
    ]);
    setLoyalClients([
      { id: '1', name: 'Maria Silva', visits: 12 },
      { id: '2', name: 'Ana Costa', visits: 8 },
      { id: '3', name: 'Julia Santos', visits: 7 },
      { id: '4', name: 'Carla Oliveira', visits: 6 },
    ]);
    setLoading(false);
  }, []);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  };

  const goalLabels: Record<string, string> = {
    REVENUE: 'Faturamento',
    APPOINTMENTS: 'Atendimentos',
    NEW_CLIENTS: 'Novos Clientes',
    RATING: 'Avaliacao Media',
  };

  const getProgressColor = (current: number, target: number) => {
    const percentage = (current / target) * 100;
    if (percentage >= 100) return 'bg-green-600';
    if (percentage >= 75) return 'bg-brand-dark';
    if (percentage >= 50) return 'bg-brand-gold';
    return 'bg-red-500';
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
            <User className="h-6 w-6 text-brand-dark shrink-0" />
            Meu Perfil Profissional
          </h1>
          <p className="text-sm sm:text-base text-brand-muted">
            Acompanhe seu desempenho, metas e conquistas
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
          <button className="min-h-[44px] lg:min-h-0 flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-brand-card border border-brand-border rounded-full hover:bg-brand-bg text-sm font-medium text-brand-dark">
            <Share2 className="h-4 w-4 shrink-0" />
            <span className="truncate">Compartilhar Perfil</span>
          </button>
          <button className="min-h-[44px] lg:min-h-0 flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 text-sm font-medium">
            <Instagram className="h-4 w-4 shrink-0" />
            <span className="truncate">Editar Perfil</span>
          </button>
        </div>
      </div>

      {/* Ranking Banner */}
      {stats?.ranking && (
        <div className="bg-brand-dark text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 sm:p-4 bg-white/10 rounded-full shrink-0">
              <Trophy className="h-8 w-8 sm:h-10 sm:w-10 text-brand-gold" />
            </div>
            <div>
              <p className="text-base sm:text-lg text-brand-gold">Ranking do Mes</p>
              <p className="text-3xl sm:text-4xl font-bold">#{stats.ranking.position}</p>
            </div>
          </div>
          <div className="sm:text-right flex sm:block items-center justify-between gap-2">
            <p className="text-sm text-white/75">de {stats.ranking.totalProfessionals} profissionais</p>
            {stats.ranking.position <= 3 && (
              <div className="sm:mt-2 inline-flex items-center gap-1 bg-brand-gold text-brand-dark px-3 py-1 rounded-full">
                <Medal className="h-4 w-4" />
                <span className="text-sm font-semibold">Top 3 do Salao!</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-brand-card rounded-2xl border border-brand-border p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-brand-muted">Atendimentos</p>
            <Calendar className="h-4 w-4 text-brand-dark" />
          </div>
          <p className="text-2xl font-bold text-brand-dark">{stats?.thisMonth.appointments}</p>
          <p className="text-xs text-brand-muted mt-1">este mes</p>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-brand-muted">Faturamento</p>
            <DollarSign className="h-4 w-4 text-brand-dark" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-brand-dark break-words">
            {formatCurrency(stats?.thisMonth.revenue || 0)}
          </p>
          <p className="text-xs text-brand-muted mt-1">este mes</p>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-brand-muted">Comissao</p>
            <TrendingUp className="h-4 w-4 text-brand-dark" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-brand-dark break-words">
            {formatCurrency(stats?.thisMonth.commission || 0)}
          </p>
          <p className="text-xs text-brand-muted mt-1">a receber</p>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-brand-muted">Avaliacao</p>
            <Star className="h-4 w-4 text-brand-dark" />
          </div>
          <p className="text-2xl font-bold text-brand-dark">
            {stats?.ratings.average.toFixed(1)} <span className="text-sm font-normal text-brand-muted">/ 5</span>
          </p>
          <p className="text-xs text-brand-muted mt-1">{stats?.ratings.total} avaliacoes</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Goals */}
        <div className="lg:col-span-2 bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-brand-dark mb-4 flex items-center gap-2">
            <Target className="h-5 w-5" />
            Metas do Mes
          </h2>
          <div className="space-y-4">
            {goals.map((goal) => {
              const percentage = Math.min((goal.currentValue / goal.targetValue) * 100, 100);
              const isMonetary = goal.type === 'REVENUE';

              return (
                <div key={goal.id} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-brand-dark">{goalLabels[goal.type]}</span>
                      {goal.bonusAmount && (
                        <span className="ml-2 text-xs bg-brand-goldSoft text-brand-dark px-2 py-0.5 rounded-full font-medium">
                          +{formatCurrency(goal.bonusAmount)} bonus
                        </span>
                      )}
                    </div>
                    <span className="text-xs sm:text-sm text-brand-dark">
                      {isMonetary ? formatCurrency(goal.currentValue) : goal.currentValue} / {isMonetary ? formatCurrency(goal.targetValue) : goal.targetValue}
                    </span>
                  </div>
                  <div className="h-3 bg-brand-bg rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${getProgressColor(goal.currentValue, goal.targetValue)}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <p className="text-xs text-brand-muted text-right">
                    {percentage.toFixed(0)}% concluido
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Loyal Clients */}
        <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-brand-dark mb-4 flex items-center gap-2">
            <Users className="h-5 w-5" />
            Clientes Fieis
          </h2>
          <div className="space-y-3">
            {loyalClients.map((client, index) => (
              <div key={client.id} className="flex items-center justify-between p-3 bg-brand-bg rounded-xl">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                    index === 0 ? 'bg-brand-dark text-brand-gold' :
                    index === 1 ? 'bg-brand-gold text-brand-dark' :
                    index === 2 ? 'bg-brand-goldSoft text-brand-dark' :
                    'bg-brand-card border border-brand-border text-brand-muted'
                  }`}>
                    {index + 1}
                  </div>
                  <span className="font-medium text-brand-dark">{client.name}</span>
                </div>
                <span className="text-sm text-brand-muted">{client.visits} visitas</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Badges */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-brand-dark mb-4 flex items-center gap-2">
          <Award className="h-5 w-5" />
          Minhas Conquistas
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className="flex flex-col items-center p-4 bg-brand-bg rounded-2xl text-center"
            >
              <div className="p-3 bg-brand-dark rounded-full mb-2">
                <Award className="h-6 w-6 text-brand-gold" />
              </div>
              <p className="font-medium text-sm text-brand-dark">{badge.name}</p>
              <p className="text-xs text-brand-muted mt-1">{badge.description}</p>
            </div>
          ))}

          {/* Placeholder for locked badges */}
          {[1, 2, 3].map((i) => (
            <div
              key={`locked-${i}`}
              className="flex flex-col items-center p-4 bg-brand-bg/50 rounded-2xl text-center opacity-50"
            >
              <div className="p-3 bg-brand-border rounded-full mb-2">
                <Award className="h-6 w-6 text-brand-muted" />
              </div>
              <p className="font-medium text-sm text-brand-muted">???</p>
              <p className="text-xs text-brand-muted mt-1">Continue trabalhando!</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
