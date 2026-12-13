'use client';

import { useState, useEffect, useCallback } from 'react';
import { X, Loader2, CheckCircle, XCircle, RefreshCw, QrCode } from 'lucide-react';
import { whatsappApi, WhatsAppStatus } from '@/lib/api';

interface WhatsAppConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  businessId: string;
  onStatusChange?: (connected: boolean) => void;
}

type ConnectionState = 'checking' | 'disconnected' | 'connecting' | 'connected' | 'error';

export function WhatsAppConfigModal({
  isOpen,
  onClose,
  businessId,
  onStatusChange,
}: WhatsAppConfigModalProps) {
  const [state, setState] = useState<ConnectionState>('checking');
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      setState('checking');
      setError(null);
      const result = await whatsappApi.getStatus(businessId);
      setStatus(result);
      setState(result.connected ? 'connected' : 'disconnected');
      onStatusChange?.(result.connected);
    } catch (err) {
      // If not configured yet, show as disconnected
      setState('disconnected');
      setStatus(null);
    }
  }, [businessId, onStatusChange]);

  useEffect(() => {
    if (isOpen && businessId) {
      checkStatus();
    }
  }, [isOpen, businessId, checkStatus]);

  // Poll for status while connecting
  useEffect(() => {
    if (state !== 'connecting') return;

    const interval = setInterval(async () => {
      try {
        const result = await whatsappApi.getStatus(businessId);
        if (result.connected) {
          setState('connected');
          setStatus(result);
          setQrCode(null);
          onStatusChange?.(true);
        }
      } catch {
        // Continue polling
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [state, businessId, onStatusChange]);

  const handleConnect = async () => {
    try {
      setState('connecting');
      setError(null);
      const result = await whatsappApi.connect(businessId);
      setQrCode(result.qrcode);
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Erro ao conectar');
    }
  };

  const handleDisconnect = async () => {
    try {
      setState('checking');
      await whatsappApi.disconnect(businessId);
      setState('disconnected');
      setStatus(null);
      setQrCode(null);
      onStatusChange?.(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao desconectar');
      setState('connected');
    }
  };

  const handleRefreshQR = async () => {
    try {
      const result = await whatsappApi.getQRCode(businessId);
      setQrCode(result.qrcode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar QR Code');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-brand-card border border-brand-border rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-brand-border shrink-0">
          <h2 className="text-lg font-semibold text-brand-dark">
            Configurar WhatsApp
          </h2>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 flex items-center justify-center p-1 hover:bg-brand-bg rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-brand-muted" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto">
          {/* Checking status */}
          {state === 'checking' && (
            <div className="flex flex-col items-center py-8">
              <Loader2 className="w-12 h-12 text-brand-dark animate-spin" />
              <p className="mt-4 text-brand-muted">Verificando conexao...</p>
            </div>
          )}

          {/* Disconnected - Show connect button */}
          {state === 'disconnected' && (
            <div className="flex flex-col items-center py-8">
              <div className="w-16 h-16 bg-brand-bg rounded-full flex items-center justify-center mb-4">
                <QrCode className="w-8 h-8 text-brand-muted" />
              </div>
              <h3 className="text-lg font-medium text-brand-dark mb-2">
                WhatsApp Desconectado
              </h3>
              <p className="text-brand-muted text-center mb-6">
                Conecte seu WhatsApp para receber e enviar mensagens automaticamente.
              </p>
              <button
                onClick={handleConnect}
                className="min-h-[44px] px-6 py-3 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 transition-colors font-medium"
              >
                Conectar WhatsApp
              </button>
            </div>
          )}

          {/* Connecting - Show QR Code */}
          {state === 'connecting' && (
            <div className="flex flex-col items-center py-4">
              <h3 className="text-lg font-medium text-brand-dark mb-2">
                Escaneie o QR Code
              </h3>
              <p className="text-brand-muted text-center text-sm mb-4">
                Abra o WhatsApp no seu celular, va em Dispositivos conectados e escaneie o codigo abaixo.
              </p>

              {qrCode ? (
                <div className="relative">
                  <div className="bg-brand-card p-4 rounded-2xl border-2 border-brand-border">
                    <img
                      src={qrCode}
                      alt="QR Code WhatsApp"
                      className="w-64 h-64"
                    />
                  </div>
                  <button
                    onClick={handleRefreshQR}
                    className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-brand-card border border-brand-border rounded-full text-sm text-brand-dark hover:bg-brand-bg flex items-center gap-2 shadow-sm"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Atualizar QR
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center w-64 h-64 bg-brand-bg rounded-2xl">
                  <Loader2 className="w-8 h-8 text-brand-dark animate-spin" />
                </div>
              )}

              <p className="mt-8 text-sm text-brand-muted flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Aguardando leitura do QR Code...
              </p>
            </div>
          )}

          {/* Connected */}
          {state === 'connected' && (
            <div className="flex flex-col items-center py-8">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <h3 className="text-lg font-medium text-brand-dark mb-2">
                WhatsApp Conectado
              </h3>
              <p className="text-brand-muted text-center text-sm mb-2">
                Seu WhatsApp esta conectado e pronto para uso.
              </p>
              {status?.connectedAt && (
                <p className="text-xs text-brand-muted mb-6">
                  Conectado desde: {new Date(status.connectedAt).toLocaleString('pt-BR')}
                </p>
              )}
              <button
                onClick={handleDisconnect}
                className="min-h-[44px] px-6 py-2 border border-red-300 text-red-600 rounded-full hover:bg-red-50 transition-colors text-sm font-medium"
              >
                Desconectar
              </button>
            </div>
          )}

          {/* Error */}
          {state === 'error' && (
            <div className="flex flex-col items-center py-8">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
                <XCircle className="w-8 h-8 text-red-600" />
              </div>
              <h3 className="text-lg font-medium text-brand-dark mb-2">
                Erro na Conexao
              </h3>
              <p className="text-red-500 text-center text-sm mb-6">
                {error || 'Ocorreu um erro ao conectar. Tente novamente.'}
              </p>
              <button
                onClick={handleConnect}
                className="min-h-[44px] px-6 py-3 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 transition-colors font-medium"
              >
                Tentar Novamente
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
