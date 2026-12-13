'use client';

import { useState } from 'react';

export default function ConfiguracoesPage() {
  const [activeTab, setActiveTab] = useState<'negocio' | 'horarios' | 'profissionais' | 'whatsapp'>('negocio');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">Configuracoes</h1>
        <p className="text-brand-muted">Gerencie as configuracoes do seu negocio</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-brand-border">
        <nav className="grid grid-cols-2 sm:flex sm:gap-8 gap-2 pb-3 sm:pb-0">
          {[
            { id: 'negocio', label: 'Negocio' },
            { id: 'horarios', label: 'Horarios' },
            { id: 'profissionais', label: 'Profissionais' },
            { id: 'whatsapp', label: 'WhatsApp' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`min-h-[44px] sm:min-h-0 px-3 sm:px-0 py-2 sm:py-0 sm:pb-4 rounded-full sm:rounded-none text-sm font-medium border sm:border-0 sm:border-b-2 sm:-mb-px transition-colors ${
                activeTab === tab.id
                  ? 'border-brand-dark bg-brand-dark text-white sm:bg-transparent sm:text-brand-dark'
                  : 'border-brand-border bg-brand-card sm:bg-transparent sm:border-transparent text-brand-muted hover:text-brand-dark'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Content */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-4 sm:p-6">
        {activeTab === 'negocio' && (
          <form className="space-y-6 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-brand-dark mb-2">
                Nome do estabelecimento
              </label>
              <input
                type="text"
                defaultValue="Salao Exemplo"
                className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-brand-dark mb-2">
                Telefone
              </label>
              <input
                type="tel"
                defaultValue="(11) 99999-9999"
                className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-brand-dark mb-2">
                Email
              </label>
              <input
                type="email"
                defaultValue="contato@salao.com"
                className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-brand-dark mb-2">
                Endereco
              </label>
              <input
                type="text"
                defaultValue="Rua Exemplo, 123 - Centro"
                className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-2">
                  Cidade
                </label>
                <input
                  type="text"
                  defaultValue="Sao Paulo"
                  className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-2">
                  Estado
                </label>
                <input
                  type="text"
                  defaultValue="SP"
                  className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-2">
                  CEP
                </label>
                <input
                  type="text"
                  defaultValue="01234-567"
                  className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-6 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 font-medium"
            >
              Salvar alteracoes
            </button>
          </form>
        )}

        {activeTab === 'horarios' && (
          <div className="space-y-4 sm:space-y-6 max-w-2xl">
            <p className="text-brand-muted">Configure os horarios de funcionamento do seu negocio.</p>
            {[
              { day: 'Segunda-feira', open: '09:00', close: '18:00', active: true },
              { day: 'Terca-feira', open: '09:00', close: '18:00', active: true },
              { day: 'Quarta-feira', open: '09:00', close: '18:00', active: true },
              { day: 'Quinta-feira', open: '09:00', close: '18:00', active: true },
              { day: 'Sexta-feira', open: '09:00', close: '18:00', active: true },
              { day: 'Sabado', open: '09:00', close: '14:00', active: true },
              { day: 'Domingo', open: '', close: '', active: false },
            ].map((schedule) => (
              <div key={schedule.day} className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4 border border-brand-border rounded-2xl">
                <label className="flex items-center gap-2 sm:w-40 min-h-[36px]">
                  <input
                    type="checkbox"
                    defaultChecked={schedule.active}
                    className="w-4 h-4 rounded border-brand-border text-brand-dark focus:ring-brand-dark"
                  />
                  <span className="text-sm font-medium text-brand-dark">{schedule.day}</span>
                </label>
                {schedule.active && (
                  <>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <input
                        type="time"
                        defaultValue={schedule.open}
                        className="flex-1 sm:flex-initial min-h-[44px] lg:min-h-0 px-3 py-1.5 border border-brand-border rounded-xl text-base sm:text-sm focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                      />
                      <span className="text-brand-muted text-sm shrink-0">ate</span>
                      <input
                        type="time"
                        defaultValue={schedule.close}
                        className="flex-1 sm:flex-initial min-h-[44px] lg:min-h-0 px-3 py-1.5 border border-brand-border rounded-xl text-base sm:text-sm focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                      />
                    </div>
                  </>
                )}
              </div>
            ))}
            <button className="w-full sm:w-auto min-h-[44px] px-6 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 font-medium">
              Salvar horarios
            </button>
          </div>
        )}

        {activeTab === 'profissionais' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-brand-muted">Gerencie os profissionais do seu negocio.</p>
              <button className="w-full sm:w-auto min-h-[44px] lg:min-h-0 px-5 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 text-sm font-medium">
                + Adicionar profissional
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { name: 'Ana Silva', role: 'Cabeleireira', color: '#1A1A1A', active: true },
                { name: 'Carlos Santos', role: 'Barbeiro', color: '#C9AD74', active: true },
                { name: 'Julia Oliveira', role: 'Cabeleireira', color: '#6F6C66', active: true },
              ].map((prof) => (
                <div key={prof.name} className="p-4 border border-brand-border rounded-2xl bg-brand-bg/40">
                  <div className="flex items-center gap-3 mb-4">
                    <div
                      className="w-12 h-12 rounded-full flex items-center justify-center text-white font-medium"
                      style={{ backgroundColor: prof.color }}
                    >
                      {prof.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <p className="font-medium text-brand-dark">{prof.name}</p>
                      <p className="text-sm text-brand-muted">{prof.role}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-medium ${prof.active ? 'text-green-700' : 'text-brand-muted'}`}>
                      {prof.active ? 'Ativo' : 'Inativo'}
                    </span>
                    <button className="min-h-[44px] lg:min-h-0 px-2 -mr-2 text-brand-dark hover:underline text-sm font-medium">
                      Editar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'whatsapp' && (
          <div className="space-y-6 max-w-2xl">
            <div className="p-6 bg-green-50 border border-green-200 rounded-2xl">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-green-600 rounded-full flex items-center justify-center shrink-0">
                  <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                  </svg>
                </div>
                <div>
                  <h3 className="font-semibold text-green-800">WhatsApp Conectado</h3>
                  <p className="text-sm text-green-600">+55 11 99999-9999</p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="font-medium text-brand-dark">Configuracoes do Bot</h3>

              <label className="flex items-center justify-between gap-3 p-4 border border-brand-border rounded-2xl">
                <div>
                  <p className="font-medium text-brand-dark">Respostas automaticas</p>
                  <p className="text-sm text-brand-muted">Responder automaticamente mensagens fora do horario</p>
                </div>
                <input
                  type="checkbox"
                  defaultChecked
                  className="w-5 h-5 rounded border-brand-border text-brand-dark focus:ring-brand-dark shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-4 border border-brand-border rounded-2xl">
                <div>
                  <p className="font-medium text-brand-dark">Lembretes automaticos</p>
                  <p className="text-sm text-brand-muted">Enviar lembrete 24h antes do agendamento</p>
                </div>
                <input
                  type="checkbox"
                  defaultChecked
                  className="w-5 h-5 rounded border-brand-border text-brand-dark focus:ring-brand-dark shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-4 border border-brand-border rounded-2xl">
                <div>
                  <p className="font-medium text-brand-dark">Confirmacao automatica</p>
                  <p className="text-sm text-brand-muted">Confirmar agendamentos automaticamente</p>
                </div>
                <input
                  type="checkbox"
                  className="w-5 h-5 rounded border-brand-border text-brand-dark focus:ring-brand-dark shrink-0"
                />
              </label>
            </div>

            <button className="w-full sm:w-auto min-h-[44px] px-6 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 font-medium">
              Salvar configuracoes
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
