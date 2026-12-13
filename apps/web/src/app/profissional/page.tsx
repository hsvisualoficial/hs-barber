'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ProfessionalLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const formatPhone = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    if (numbers.length <= 2) return numbers;
    if (numbers.length <= 7) return `(${numbers.slice(0, 2)}) ${numbers.slice(2)}`;
    return `(${numbers.slice(0, 2)}) ${numbers.slice(2, 7)}-${numbers.slice(7, 11)}`;
  };

  const handleRequestOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.replace(/\D/g, '') }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Erro ao enviar codigo');
      }

      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar codigo');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.replace(/\D/g, ''),
          otp,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Codigo invalido');
      }

      const data = await res.json();

      // Check if user is a professional
      if (data.data.user.role !== 'PROFESSIONAL') {
        throw new Error('Esta area e exclusiva para profissionais');
      }

      localStorage.setItem('accessToken', data.data.accessToken);
      localStorage.setItem('refreshToken', data.data.refreshToken);
      localStorage.setItem('userRole', data.data.user.role);
      router.push('/profissional/meu-painel');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Codigo invalido');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-brand-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-brand-dark rounded-2xl mb-4">
            <svg className="w-8 h-8 text-brand-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-brand-dark mb-2">Area do Profissional</h1>
          <p className="text-brand-muted">Acesse sua agenda e comissoes na HS Barber</p>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border shadow-sm p-6 sm:p-8">
          {step === 'phone' ? (
            <form onSubmit={handleRequestOTP}>
              <h2 className="text-xl font-semibold text-brand-dark mb-6">
                Entrar como profissional
              </h2>

              <div className="mb-4">
                <label className="block text-sm font-medium text-brand-dark mb-2">
                  Seu telefone cadastrado
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full min-h-[44px] px-4 py-3 text-base border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                  maxLength={15}
                  required
                />
              </div>

              {error && (
                <p className="text-red-600 text-sm mb-4">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading || phone.replace(/\D/g, '').length < 10}
                className="w-full min-h-[44px] bg-brand-dark text-white py-3 rounded-full font-medium hover:bg-brand-dark/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? 'Enviando...' : 'Receber codigo'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOTP}>
              <h2 className="text-xl font-semibold text-brand-dark mb-2">
                Digite o codigo
              </h2>
              <p className="text-brand-muted text-sm mb-6">
                Enviamos um codigo para {phone}
              </p>

              <div className="mb-4">
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-4 py-3 border border-brand-border rounded-xl text-center text-2xl tracking-widest focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                  maxLength={6}
                  required
                />
              </div>

              {error && (
                <p className="text-red-600 text-sm mb-4">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full min-h-[44px] bg-brand-dark text-white py-3 rounded-full font-medium hover:bg-brand-dark/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors mb-4"
              >
                {loading ? 'Verificando...' : 'Entrar'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setError('');
                }}
                className="w-full min-h-[44px] text-brand-dark py-2 font-medium hover:underline"
              >
                Usar outro numero
              </button>
            </form>
          )}
        </div>

        <div className="text-center mt-8 space-y-4">
          <p className="text-brand-muted text-sm">
            E dono do negocio?{' '}
            <a href="/" className="text-brand-dark font-semibold hover:underline">
              Acesse aqui
            </a>
          </p>
          <p className="text-brand-muted text-xs">
            Seu acesso deve ser criado pelo administrador do salao
          </p>
        </div>
      </div>
    </main>
  );
}
