'use client';

import { useState } from 'react';
import { ExportButton } from '@/components/ExportButton';
import { exportData, ExportFormat } from '@/lib/export';

interface Service {
  id: string;
  name: string;
  description?: string;
  duration: number;
  price: number;
  professionals: string[];
  active: boolean;
}

const availableProfessionals = ['Ana', 'Carlos', 'Julia'];

const initialServices: Service[] = [
  { id: '1', name: 'Corte Feminino', duration: 60, price: 80, professionals: ['Ana', 'Julia'], active: true },
  { id: '2', name: 'Corte Masculino', duration: 30, price: 45, professionals: ['Carlos'], active: true },
  { id: '3', name: 'Escova', duration: 45, price: 60, professionals: ['Ana', 'Julia'], active: true },
  { id: '4', name: 'Coloracao', duration: 120, price: 180, professionals: ['Ana'], active: true },
  { id: '5', name: 'Barba', duration: 30, price: 35, professionals: ['Carlos'], active: true },
  { id: '6', name: 'Hidratacao', duration: 60, price: 90, professionals: ['Ana', 'Julia'], active: true },
  { id: '7', name: 'Progressiva', duration: 180, price: 250, professionals: ['Ana'], active: false },
];

export default function ServicosPage() {
  const [services, setServices] = useState<Service[]>(initialServices);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    duration: 60,
    price: 0,
    professionals: [] as string[],
  });
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const filteredServices = services.filter(
    service => showInactive || service.active
  );

  const handleExport = (format: ExportFormat) => {
    setExporting(true);
    try {
      const data = {
        headers: ['Nome', 'Descrição', 'Duração', 'Preço', 'Profissionais', 'Status'],
        rows: filteredServices.map(s => [
          s.name,
          s.description || '-',
          formatDuration(s.duration),
          formatCurrency(s.price),
          s.professionals.join(', '),
          s.active ? 'Ativo' : 'Inativo',
        ]),
      };

      exportData(data, format, {
        filename: `servicos-${new Date().toISOString().split('T')[0]}`,
        title: 'Lista de Serviços',
        subtitle: `${filteredServices.length} serviços`,
      });
    } finally {
      setExporting(false);
    }
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0 && mins > 0) return `${hours}h ${mins}min`;
    if (hours > 0) return `${hours}h`;
    return `${mins}min`;
  };

  const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const resetForm = () => {
    setFormData({ name: '', description: '', duration: 60, price: 0, professionals: [] });
    setSelectedService(null);
  };

  const handleCloseModals = () => {
    setShowNewModal(false);
    setShowEditModal(false);
    resetForm();
  };

  const handleEdit = (service: Service) => {
    setSelectedService(service);
    setFormData({
      name: service.name,
      description: service.description || '',
      duration: service.duration,
      price: service.price,
      professionals: service.professionals,
    });
    setShowEditModal(true);
  };

  const handleProfessionalToggle = (prof: string) => {
    setFormData(prev => ({
      ...prev,
      professionals: prev.professionals.includes(prof)
        ? prev.professionals.filter(p => p !== prof)
        : [...prev.professionals, prof],
    }));
  };

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || formData.price <= 0) {
      alert('Nome e preco sao obrigatorios');
      return;
    }

    setSaving(true);
    await new Promise(resolve => setTimeout(resolve, 500));

    const newService: Service = {
      id: Date.now().toString(),
      name: formData.name,
      description: formData.description,
      duration: formData.duration,
      price: formData.price,
      professionals: formData.professionals,
      active: true,
    };

    setServices(prev => [...prev, newService]);
    handleCloseModals();
    setSaving(false);
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || !formData.name) return;

    setSaving(true);
    await new Promise(resolve => setTimeout(resolve, 500));

    setServices(prev => prev.map(s =>
      s.id === selectedService.id
        ? { ...s, ...formData }
        : s
    ));
    handleCloseModals();
    setSaving(false);
  };

  const handleToggleActive = async (service: Service) => {
    setServices(prev => prev.map(s =>
      s.id === service.id ? { ...s, active: !s.active } : s
    ));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Servicos</h1>
          <p className="text-brand-muted">{services.filter(s => s.active).length} servicos ativos</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 w-full sm:w-auto">
          <label className="flex items-center gap-2 text-sm text-brand-muted min-h-[44px] lg:min-h-0">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="w-4 h-4 rounded border-brand-border text-brand-dark focus:ring-brand-dark"
            />
            Mostrar inativos
          </label>
          <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
            <ExportButton onExport={handleExport} loading={exporting} />
            <button
              onClick={() => setShowNewModal(true)}
              className="min-h-[44px] lg:min-h-0 px-4 py-2 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 transition-colors text-sm font-medium flex items-center justify-center"
            >
              + Novo Servico
            </button>
          </div>
        </div>
      </div>

      {/* Services Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredServices.map((service) => (
          <div
            key={service.id}
            className={`bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 ${
              service.active ? '' : 'opacity-60'
            }`}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-semibold text-brand-dark">{service.name}</h3>
                <p className="text-sm text-brand-muted">{formatDuration(service.duration)}</p>
              </div>
              <span className="text-lg font-bold text-brand-dark">
                {formatCurrency(service.price)}
              </span>
            </div>

            <div className="mb-4">
              <p className="text-xs text-brand-muted mb-2">Profissionais:</p>
              <div className="flex flex-wrap gap-2">
                {service.professionals.map((prof) => (
                  <span
                    key={prof}
                    className="px-2.5 py-1 bg-brand-bg text-brand-dark text-xs rounded-full border border-brand-border"
                  >
                    {prof}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-brand-border">
              <button
                onClick={() => handleToggleActive(service)}
                className={`min-h-[44px] lg:min-h-0 px-2 -ml-2 text-xs font-medium cursor-pointer hover:underline ${
                  service.active ? 'text-green-700' : 'text-brand-muted'
                }`}
              >
                {service.active ? 'Ativo' : 'Inativo'}
              </button>
              <button
                onClick={() => handleEdit(service)}
                className="min-h-[44px] lg:min-h-0 px-3 text-brand-dark hover:underline text-sm font-semibold"
              >
                Editar
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* New Service Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-brand-card border border-brand-border rounded-2xl p-5 sm:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-brand-dark mb-4">Novo Servico</h2>
            <form onSubmit={handleSubmitNew} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-1">
                  Nome do servico *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Ex: Corte Feminino"
                  required
                  className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-1">
                  Descricao (opcional)
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Descricao do servico..."
                  rows={2}
                  className="w-full px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-sm font-medium text-brand-dark mb-1">
                    Duracao (minutos)
                  </label>
                  <input
                    type="number"
                    value={formData.duration}
                    onChange={(e) => setFormData(prev => ({ ...prev, duration: parseInt(e.target.value) || 60 }))}
                    min="15"
                    step="15"
                    className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-brand-dark mb-1">
                    Preco (R$) *
                  </label>
                  <input
                    type="number"
                    value={formData.price || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                    placeholder="80.00"
                    min="0"
                    step="0.01"
                    required
                    className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-2">
                  Profissionais que realizam
                </label>
                <div className="space-y-2">
                  {availableProfessionals.map((prof) => (
                    <label key={prof} className="flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.professionals.includes(prof)}
                        onChange={() => handleProfessionalToggle(prof)}
                        className="w-4 h-4 rounded border-brand-border text-brand-dark focus:ring-brand-dark"
                      />
                      <span className="text-sm text-brand-dark">{prof}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex gap-3 sm:gap-4 pt-4">
                <button
                  type="button"
                  onClick={handleCloseModals}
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
                  {saving ? 'Salvando...' : 'Criar Servico'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Service Modal */}
      {showEditModal && selectedService && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-brand-card border border-brand-border rounded-2xl p-5 sm:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-brand-dark mb-4">Editar Servico</h2>
            <form onSubmit={handleSubmitEdit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-1">
                  Nome do servico *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  required
                  className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-1">
                  Descricao
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  rows={2}
                  className="w-full px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-sm font-medium text-brand-dark mb-1">
                    Duracao (minutos)
                  </label>
                  <input
                    type="number"
                    value={formData.duration}
                    onChange={(e) => setFormData(prev => ({ ...prev, duration: parseInt(e.target.value) || 60 }))}
                    min="15"
                    step="15"
                    className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-brand-dark mb-1">
                    Preco (R$) *
                  </label>
                  <input
                    type="number"
                    value={formData.price}
                    onChange={(e) => setFormData(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                    min="0"
                    step="0.01"
                    required
                    className="w-full min-h-[44px] px-4 py-2 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-dark mb-2">
                  Profissionais que realizam
                </label>
                <div className="space-y-2">
                  {availableProfessionals.map((prof) => (
                    <label key={prof} className="flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.professionals.includes(prof)}
                        onChange={() => handleProfessionalToggle(prof)}
                        className="w-4 h-4 rounded border-brand-border text-brand-dark focus:ring-brand-dark"
                      />
                      <span className="text-sm text-brand-dark">{prof}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex gap-3 sm:gap-4 pt-4">
                <button
                  type="button"
                  onClick={handleCloseModals}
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
                  {saving ? 'Salvando...' : 'Salvar Alteracoes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
