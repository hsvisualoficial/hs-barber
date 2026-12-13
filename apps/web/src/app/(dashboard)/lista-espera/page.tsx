'use client';

import { useState, useEffect } from 'react';
import { Clock, UserPlus, Phone, Calendar, Sun, Sunset, Moon, Check, X } from 'lucide-react';

interface WaitlistEntry {
  id: string;
  client: { name: string; phone: string };
  service: { name: string };
  professional?: { name: string };
  desiredDate: string;
  desiredPeriod: string;
  status: string;
  priority: number;
  createdAt: string;
}

const periodIcons = {
  MORNING: Sun,
  AFTERNOON: Sunset,
  EVENING: Moon,
  ANY: Clock,
};

const periodLabels = {
  MORNING: 'Manhã',
  AFTERNOON: 'Tarde',
  EVENING: 'Noite',
  ANY: 'Qualquer',
};

export default function ListaEsperaPage() {
  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    // Simulated data - replace with API call
    setEntries([
      {
        id: '1',
        client: { name: 'Maria Silva', phone: '(11) 99999-0001' },
        service: { name: 'Corte Feminino' },
        professional: { name: 'Ana Paula' },
        desiredDate: '2026-01-10',
        desiredPeriod: 'MORNING',
        status: 'WAITING',
        priority: 1,
        createdAt: '2026-01-03',
      },
      {
        id: '2',
        client: { name: 'João Santos', phone: '(11) 99999-0002' },
        service: { name: 'Barba' },
        desiredDate: '2026-01-08',
        desiredPeriod: 'AFTERNOON',
        status: 'WAITING',
        priority: 2,
        createdAt: '2026-01-04',
      },
      {
        id: '3',
        client: { name: 'Carla Oliveira', phone: '(11) 99999-0003' },
        service: { name: 'Manicure' },
        desiredDate: '2026-01-07',
        desiredPeriod: 'ANY',
        status: 'NOTIFIED',
        priority: 3,
        createdAt: '2026-01-02',
      },
    ]);
    setLoading(false);
  }, []);

  const handleNotify = (id: string) => {
    setEntries(prev =>
      prev.map(e => (e.id === id ? { ...e, status: 'NOTIFIED' } : e))
    );
  };

  const handleRemove = (id: string) => {
    setEntries(prev => prev.filter(e => e.id !== id));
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
            <Clock className="h-6 w-6 text-brand-dark shrink-0" />
            Lista de Espera
          </h1>
          <p className="text-sm sm:text-base text-brand-muted">
            Gerencie clientes aguardando horários disponíveis
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="w-full sm:w-auto min-h-[44px] lg:min-h-0 flex items-center justify-center gap-2 px-5 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 font-medium"
        >
          <UserPlus className="h-4 w-4" />
          Adicionar
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-brand-card rounded-2xl border border-brand-border p-3 sm:p-4">
          <p className="text-xs sm:text-sm text-brand-muted">Aguardando</p>
          <p className="text-xl sm:text-2xl font-bold text-yellow-600">
            {entries.filter(e => e.status === 'WAITING').length}
          </p>
        </div>
        <div className="bg-brand-card rounded-2xl border border-brand-border p-3 sm:p-4">
          <p className="text-xs sm:text-sm text-brand-muted">Notificados</p>
          <p className="text-xl sm:text-2xl font-bold text-brand-dark">
            {entries.filter(e => e.status === 'NOTIFIED').length}
          </p>
        </div>
        <div className="bg-brand-card rounded-2xl border border-brand-border p-3 sm:p-4">
          <p className="text-xs sm:text-sm text-brand-muted">Total na Lista</p>
          <p className="text-xl sm:text-2xl font-bold text-brand-dark">{entries.length}</p>
        </div>
      </div>

      {/* Mobile Waitlist Cards */}
      <div className="md:hidden space-y-3">
        {entries.map((entry, index) => {
          const PeriodIcon = periodIcons[entry.desiredPeriod as keyof typeof periodIcons] || Clock;
          return (
            <div key={entry.id} className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-brand-muted">#{index + 1}</span>
                    <p className="font-medium text-brand-dark truncate">{entry.client.name}</p>
                  </div>
                  <p className="text-sm text-brand-muted flex items-center gap-1 mt-0.5">
                    <Phone className="h-3 w-3 shrink-0" />
                    {entry.client.phone}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${
                    entry.status === 'WAITING'
                      ? 'bg-yellow-100 text-yellow-800'
                      : entry.status === 'NOTIFIED'
                      ? 'bg-brand-goldSoft text-brand-dark'
                      : 'bg-green-100 text-green-800'
                  }`}
                >
                  {entry.status === 'WAITING' ? 'Aguardando' :
                   entry.status === 'NOTIFIED' ? 'Notificado' : 'Convertido'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm pt-2 border-t border-brand-border">
                <div>
                  <p className="text-xs text-brand-muted">Serviço</p>
                  <p className="font-medium text-brand-dark">{entry.service.name}</p>
                  {entry.professional && (
                    <p className="text-xs text-brand-muted">c/ {entry.professional.name}</p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-brand-muted">Data e Período</p>
                  <p className="flex items-center gap-1 text-brand-dark">
                    <Calendar className="h-3.5 w-3.5 text-brand-muted shrink-0" />
                    {new Date(entry.desiredDate).toLocaleDateString('pt-BR')}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-brand-muted mt-0.5">
                    <PeriodIcon className="h-3.5 w-3.5 shrink-0" />
                    {periodLabels[entry.desiredPeriod as keyof typeof periodLabels]}
                  </p>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                {entry.status === 'WAITING' && (
                  <button
                    onClick={() => handleNotify(entry.id)}
                    className="flex-1 min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 bg-brand-dark text-white rounded-full text-sm font-medium hover:bg-brand-dark/90"
                  >
                    <Phone className="h-4 w-4" />
                    Notificar
                  </button>
                )}
                <button
                  onClick={() => handleRemove(entry.id)}
                  className="flex-1 min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 border border-red-200 bg-red-50 text-red-600 rounded-full text-sm font-medium"
                >
                  <X className="h-4 w-4" />
                  Remover
                </button>
              </div>
            </div>
          );
        })}

        {entries.length === 0 && (
          <div className="bg-brand-card rounded-2xl border border-brand-border p-8 text-center text-brand-muted">
            Nenhum cliente na lista de espera
          </div>
        )}
      </div>

      {/* Desktop Waitlist Table */}
      <div className="hidden md:block bg-brand-card rounded-2xl border border-brand-border overflow-hidden">
        <table className="w-full">
          <thead className="bg-brand-bg border-b border-brand-border">
            <tr>
              <th className="text-left p-4 font-medium text-brand-muted">#</th>
              <th className="text-left p-4 font-medium text-brand-muted">Cliente</th>
              <th className="text-left p-4 font-medium text-brand-muted">Serviço</th>
              <th className="text-left p-4 font-medium text-brand-muted">Data Desejada</th>
              <th className="text-left p-4 font-medium text-brand-muted">Período</th>
              <th className="text-left p-4 font-medium text-brand-muted">Status</th>
              <th className="text-left p-4 font-medium text-brand-muted">Ações</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, index) => {
              const PeriodIcon = periodIcons[entry.desiredPeriod as keyof typeof periodIcons] || Clock;
              return (
                <tr key={entry.id} className="border-t border-brand-border hover:bg-brand-bg/50">
                  <td className="p-4 text-brand-muted">{index + 1}</td>
                  <td className="p-4">
                    <div>
                      <p className="font-medium text-brand-dark">{entry.client.name}</p>
                      <p className="text-sm text-brand-muted flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {entry.client.phone}
                      </p>
                    </div>
                  </td>
                  <td className="p-4">
                    <p className="text-brand-dark">{entry.service.name}</p>
                    {entry.professional && (
                      <p className="text-sm text-brand-muted">
                        c/ {entry.professional.name}
                      </p>
                    )}
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2 text-brand-dark">
                      <Calendar className="h-4 w-4 text-brand-muted" />
                      {new Date(entry.desiredDate).toLocaleDateString('pt-BR')}
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2 text-brand-dark">
                      <PeriodIcon className="h-4 w-4 text-brand-muted" />
                      {periodLabels[entry.desiredPeriod as keyof typeof periodLabels]}
                    </div>
                  </td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        entry.status === 'WAITING'
                          ? 'bg-yellow-100 text-yellow-800'
                          : entry.status === 'NOTIFIED'
                          ? 'bg-brand-goldSoft text-brand-dark'
                          : 'bg-green-100 text-green-800'
                      }`}
                    >
                      {entry.status === 'WAITING' ? 'Aguardando' :
                       entry.status === 'NOTIFIED' ? 'Notificado' : 'Convertido'}
                    </span>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      {entry.status === 'WAITING' && (
                        <button
                          onClick={() => handleNotify(entry.id)}
                          className="p-2 hover:bg-brand-bg rounded-lg text-brand-dark"
                          title="Notificar"
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleRemove(entry.id)}
                        className="p-2 hover:bg-red-50 rounded-lg text-red-600"
                        title="Remover"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {entries.length === 0 && (
          <div className="p-8 text-center text-brand-muted">
            Nenhum cliente na lista de espera
          </div>
        )}
      </div>
    </div>
  );
}
