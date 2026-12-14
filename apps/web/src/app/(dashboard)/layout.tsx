'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Aguarde } from '@/components/auth/Aguarde';
import { useSessao } from '@/lib/useSessao';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
  { name: 'Agenda', href: '/agenda', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
  { name: 'Clientes', href: '/clientes', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
  { name: 'Servicos', href: '/servicos', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
  { name: 'Lista de Espera', href: '/lista-espera', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  { name: 'Fidelidade', href: '/fidelidade', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  { name: 'Estoque', href: '/estoque', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
  { name: 'Financeiro', href: '/financeiro', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  { name: 'Marketing', href: '/marketing', icon: 'M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z' },
  { name: 'Automacao', href: '/automacao', icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
  { name: 'WhatsApp', href: '/whatsapp', icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
  { name: 'Analiticos', href: '/analiticos', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  { name: 'Notificações', href: '/notificacoes', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
  { name: 'Meu Perfil', href: '/perfil', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  { name: 'Configuracoes', href: '/configuracoes', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z' },
];

const bottomBarItems = [
  { name: 'Início', href: '/dashboard', icon: navigation[0].icon },
  { name: 'Agenda', href: '/agenda', icon: navigation[1].icon },
  { name: 'Clientes', href: '/clientes', icon: navigation[2].icon },
  { name: 'Financeiro', href: '/financeiro', icon: navigation[7].icon },
];

const bottomBarHrefs = new Set(bottomBarItems.map((item) => item.href));
const moreItems = navigation.filter((item) => !bottomBarHrefs.has(item.href));

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const { sessao, falhou, conferir, sair } = useSessao('painel');

  if (!sessao) return <Aguarde falhou={falhou} tentar={conferir} />;
  const inicial = sessao.user.name.trim().charAt(0).toUpperCase();

  const currentNav = navigation.find(
    (item) => pathname === item.href || pathname.startsWith(item.href + '/')
  );
  const currentTitle = currentNav?.name || 'Dashboard';
  const isMoreRouteActive = moreItems.some(
    (item) => pathname === item.href || pathname.startsWith(item.href + '/')
  );

  return (
    <div className="min-h-screen bg-brand-bg text-brand-dark">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col fixed inset-y-0 left-0 w-64 bg-brand-card border-r border-brand-border">
        <div className="flex items-center gap-2.5 h-16 px-6 border-b border-brand-border shrink-0">
          <div className="w-8 h-8 rounded-xl bg-brand-dark flex items-center justify-center">
            <span className="text-xs font-bold text-brand-gold">HS</span>
          </div>
          <h1 className="text-xl font-bold text-brand-dark tracking-tight">HS Barber</h1>
        </div>
        <nav className="flex-1 overflow-y-auto p-4 space-y-1">
          {navigation.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center px-4 py-3 text-sm font-medium rounded-xl transition-colors ${
                  isActive
                    ? 'bg-brand-dark text-white'
                    : 'text-brand-muted hover:bg-brand-bg hover:text-brand-dark'
                }`}
              >
                <svg
                  className={`w-5 h-5 mr-3 shrink-0 ${isActive ? 'text-brand-gold' : 'text-brand-muted'}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                </svg>
                {item.name}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main content */}
      <div className="lg:pl-64 min-h-screen flex flex-col">
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-brand-card/95 backdrop-blur border-b border-brand-border flex items-center justify-between px-4 lg:px-8 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-7 h-7 rounded-lg bg-brand-dark flex items-center justify-center shrink-0">
              <span className="text-[11px] font-bold text-brand-gold">HS</span>
            </div>
            <h2 className="text-base lg:text-lg font-semibold text-brand-dark truncate">
              {currentTitle}
            </h2>
          </div>
          <div className="hidden lg:flex items-center gap-4 min-w-0">
          <span className="text-sm text-brand-muted truncate max-w-xs">{sessao.business.name}</span>
          <button type="button" onClick={sair} className="flex items-center text-sm text-brand-muted hover:text-brand-dark transition-colors">
            <span className="w-8 h-8 bg-brand-dark rounded-full flex items-center justify-center text-brand-gold font-medium mr-2">
              {inicial}
            </span>
            Sair
          </button>
          </div>
        </header>
        <main className="flex-1 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:p-8 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <div
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-3 pt-1 pointer-events-none"
        style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
      >
        <nav
          aria-label="Navegação principal"
          className="pointer-events-auto bg-brand-dark rounded-2xl shadow-lg overflow-hidden"
        >
          <div className="grid grid-cols-5">
            {bottomBarItems.map((item) => {
              const isActive =
                !moreOpen &&
                (pathname === item.href || pathname.startsWith(item.href + '/'));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex flex-col items-center justify-center min-h-[58px] py-2 px-1 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-brand-gold' : 'text-white/65 hover:text-white'
                  }`}
                >
                  <svg
                    className={`w-5 h-5 mb-1 ${isActive ? 'text-brand-gold' : 'text-white/65'}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                  </svg>
                  <span className="truncate max-w-full">{item.name}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              className={`flex flex-col items-center justify-center min-h-[58px] py-2 px-1 text-[11px] font-medium transition-colors ${
                moreOpen || isMoreRouteActive ? 'text-brand-gold' : 'text-white/65 hover:text-white'
              }`}
            >
              <svg
                className={`w-5 h-5 mb-1 ${
                  moreOpen || isMoreRouteActive ? 'text-brand-gold' : 'text-white/65'
                }`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                />
              </svg>
              <span className="truncate max-w-full">Mais</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Mobile "Mais" Full-screen Panel */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-brand-bg flex flex-col"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="flex items-center justify-between h-14 px-4 bg-brand-card border-b border-brand-border shrink-0">
            <h2 className="text-base font-semibold text-brand-dark">Mais</h2>
            <button
              type="button"
              onClick={() => setMoreOpen(false)}
              aria-label="Fechar"
              className="flex items-center justify-center w-11 h-11 rounded-full text-brand-dark hover:bg-brand-bg"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-3 gap-3">
              {moreItems.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={`flex flex-col items-center justify-center text-center p-3 rounded-2xl border min-h-[96px] transition-colors ${
                      isActive
                        ? 'bg-brand-dark border-brand-dark text-white'
                        : 'bg-brand-card border-brand-border text-brand-dark hover:bg-brand-goldSoft/40'
                    }`}
                  >
                    <svg
                      className={`w-6 h-6 mb-2 shrink-0 ${
                        isActive ? 'text-brand-gold' : 'text-brand-dark'
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                    </svg>
                    <span className="text-xs font-medium leading-tight">{item.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="p-4 bg-brand-card border-t border-brand-border shrink-0">
            <button
              type="button"
              onClick={sair}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-brand-dark text-sm font-medium text-white hover:bg-brand-dark/90"
            >
              <span className="w-6 h-6 bg-white/15 rounded-full flex items-center justify-center text-brand-gold font-medium text-xs">
                {inicial}
              </span>
              Sair
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
