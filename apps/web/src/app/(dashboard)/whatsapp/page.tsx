'use client';

import { useState } from 'react';
import { WhatsAppConfigModal } from '@/components/WhatsAppConfigModal';

// TODO: Get from auth context
const MOCK_BUSINESS_ID = 'demo-business-id';

const mockConversations = [
  { id: '1', clientName: 'Maria Silva', lastMessage: 'Quero agendar um corte para amanha', time: '10:30', unread: 2, status: 'waiting' },
  { id: '2', clientName: 'Joao Santos', lastMessage: 'Confirmado! Ate amanha as 14h', time: '10:15', unread: 0, status: 'resolved' },
  { id: '3', clientName: 'Carla Oliveira', lastMessage: 'Qual horario tem disponivel?', time: '09:45', unread: 1, status: 'waiting' },
  { id: '4', clientName: 'Pedro Costa', lastMessage: 'Ok, vou remarcar entao', time: '09:30', unread: 0, status: 'resolved' },
  { id: '5', clientName: 'Ana Souza', lastMessage: 'Boa tarde! Gostaria de saber o preco da coloracao', time: 'Ontem', unread: 1, status: 'waiting' },
];

const mockMessages = [
  { id: '1', content: 'Ola! Gostaria de agendar um horario', direction: 'inbound', time: '10:25' },
  { id: '2', content: 'Ola Maria! Claro, qual servico voce gostaria?', direction: 'outbound', time: '10:26' },
  { id: '3', content: 'Quero fazer um corte', direction: 'inbound', time: '10:28' },
  { id: '4', content: 'Otimo! Temos horarios disponiveis amanha. Qual horario seria melhor para voce?', direction: 'outbound', time: '10:29' },
  { id: '5', content: 'Quero agendar um corte para amanha', direction: 'inbound', time: '10:30' },
];

export default function WhatsAppPage() {
  const [selectedConversation, setSelectedConversation] = useState<string | null>('1');
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [message, setMessage] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);

  const selectedConv = mockConversations.find(c => c.id === selectedConversation);

  const handleSelectConversation = (id: string) => {
    setSelectedConversation(id);
    setMobileShowChat(true);
  };

  return (
    <div className="h-[calc(100vh-11.5rem)] lg:h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 lg:mb-6 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">WhatsApp</h1>
          <p className="text-brand-muted">Gerencie suas conversas</p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
            isConnected ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
          }`}>
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
            {isConnected ? 'Conectado' : 'Desconectado'}
          </div>
          <button
            onClick={() => setIsConfigModalOpen(true)}
            className="min-h-[44px] lg:min-h-0 px-4 py-2 bg-brand-card border border-brand-border rounded-full hover:bg-brand-bg text-sm font-medium text-brand-dark"
          >
            Configurar
          </button>
        </div>
      </div>

      <div className="bg-brand-card rounded-2xl border border-brand-border flex-1 min-h-0 flex overflow-hidden">
        {/* Conversations List */}
        <div className={`${mobileShowChat ? 'hidden lg:flex' : 'flex'} w-full lg:w-80 border-r border-brand-border flex-col min-w-0`}>
          <div className="p-3 sm:p-4 border-b border-brand-border">
            <input
              type="text"
              placeholder="Buscar conversa..."
              className="w-full min-h-[44px] lg:min-h-0 px-4 py-2 border border-brand-border rounded-xl text-base sm:text-sm focus:ring-2 focus:ring-brand-dark focus:border-transparent"
            />
          </div>
          <div className="flex-1 overflow-y-auto">
            {mockConversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => handleSelectConversation(conv.id)}
                className={`w-full min-h-[44px] p-4 text-left hover:bg-brand-bg/60 border-b border-brand-border ${
                  selectedConversation === conv.id ? 'bg-brand-goldSoft/60' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-brand-dark rounded-full flex items-center justify-center text-brand-gold font-medium shrink-0">
                    {conv.clientName.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-brand-dark truncate">{conv.clientName}</p>
                      <span className="text-xs text-brand-muted shrink-0">{conv.time}</span>
                    </div>
                    <p className="text-sm text-brand-muted truncate">{conv.lastMessage}</p>
                  </div>
                  {conv.unread > 0 && (
                    <span className="w-5 h-5 bg-brand-dark text-brand-gold text-xs font-semibold rounded-full flex items-center justify-center shrink-0">
                      {conv.unread}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Chat Area */}
        {selectedConv ? (
          <div className={`${mobileShowChat ? 'flex' : 'hidden lg:flex'} flex-1 flex-col min-w-0`}>
            {/* Chat Header */}
            <div className="p-3 sm:p-4 border-b border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowChat(false)}
                  className="lg:hidden min-h-[44px] px-2.5 py-2 text-sm font-medium text-brand-dark hover:bg-brand-bg rounded-full shrink-0 flex items-center gap-1"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                  Voltar
                </button>
                <div className="w-10 h-10 bg-brand-dark rounded-full flex items-center justify-center text-brand-gold font-medium shrink-0">
                  {selectedConv.clientName.split(' ').map(n => n[0]).join('')}
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-brand-dark truncate">{selectedConv.clientName}</p>
                  <p className="text-xs text-brand-muted truncate">Ultima mensagem: {selectedConv.time}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0 w-full sm:w-auto">
                <button className="min-h-[44px] lg:min-h-0 px-3 py-1.5 text-sm border border-brand-border text-brand-dark hover:bg-brand-bg rounded-full font-medium">
                  Ver perfil
                </button>
                <button className="min-h-[44px] lg:min-h-0 px-3 py-1.5 text-sm bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 font-medium">
                  Agendar
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4 bg-brand-bg">
              {mockMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[70%] px-4 py-2.5 rounded-2xl ${
                      msg.direction === 'outbound'
                        ? 'bg-brand-dark text-white rounded-br-md'
                        : 'bg-brand-card text-brand-dark rounded-bl-md border border-brand-border'
                    }`}
                  >
                    <p className="text-sm sm:text-base">{msg.content}</p>
                    <p className={`text-xs mt-1 ${
                      msg.direction === 'outbound' ? 'text-brand-gold' : 'text-brand-muted'
                    }`}>
                      {msg.time}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Input */}
            <div className="p-3 sm:p-4 border-t border-brand-border bg-brand-card">
              <div className="flex items-center gap-2 sm:gap-4">
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Digite sua mensagem..."
                  className="flex-1 min-w-0 min-h-[44px] px-4 py-2 sm:py-3 text-base sm:text-sm border border-brand-border rounded-xl focus:ring-2 focus:ring-brand-dark focus:border-transparent"
                />
                <button
                  disabled={!message.trim()}
                  className="min-h-[44px] px-4 sm:px-6 py-2 sm:py-3 bg-brand-dark text-white rounded-full hover:bg-brand-dark/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 font-medium"
                >
                  Enviar
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex flex-1 items-center justify-center text-brand-muted">
            Selecione uma conversa
          </div>
        )}
      </div>

      <WhatsAppConfigModal
        isOpen={isConfigModalOpen}
        onClose={() => setIsConfigModalOpen(false)}
        businessId={MOCK_BUSINESS_ID}
        onStatusChange={setIsConnected}
      />
    </div>
  );
}
