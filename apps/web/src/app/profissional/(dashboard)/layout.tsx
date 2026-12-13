'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Calendar,
  DollarSign,
  User,
  LogOut,
  TrendingUp,
  Star,
  Clock,
} from 'lucide-react';

interface UserInfo {
  user: {
    id: string;
    name: string;
    role: string;
  };
  business: {
    name: string;
  };
}

const navigation = [
  { name: 'Meu Painel', href: '/profissional/meu-painel', icon: TrendingUp },
  { name: 'Minha Agenda', href: '/profissional/agenda', icon: Calendar },
  { name: 'Comissoes', href: '/profissional/comissoes', icon: DollarSign },
  { name: 'Historico', href: '/profissional/historico', icon: Clock },
  { name: 'Avaliacoes', href: '/profissional/avaliacoes', icon: Star },
  { name: 'Meu Perfil', href: '/profissional/perfil', icon: User },
];

const mobileBottomItems = [
  { name: 'Meu Painel', href: '/profissional/meu-painel', icon: TrendingUp },
  { name: 'Agenda', href: '/profissional/agenda', icon: Calendar },
  { name: 'Comissões', href: '/profissional/comissoes', icon: DollarSign },
];

export default function ProfessionalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserInfo | null>(null);

  useEffect(() => {
    // Check authentication
    const token = localStorage.getItem('accessToken');
    const role = localStorage.getItem('userRole');

    if (!token || role !== 'PROFESSIONAL') {
      router.push('/profissional');
      return;
    }

    // Get user info
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Unauthorized');
        return res.json();
      })
      .then((data) => setUser(data.data))
      .catch(() => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('userRole');
        router.push('/profissional');
      });
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('userRole');
    router.push('/profissional');
  };

  const currentNav = navigation.find(
    (item) => pathname === item.href || pathname.startsWith(item.href + '/')
  );
  const currentTitle = currentNav?.name || 'Meu Painel';

  return (
    <div className="min-h-screen bg-brand-bg text-brand-dark">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-50 w-64 bg-brand-dark text-white">
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-6 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-white/10 rounded-xl flex items-center justify-center">
                <User className="w-5 h-5 text-brand-gold" />
              </div>
              <span className="text-lg font-bold text-white">HS Barber</span>
            </div>
          </div>

          {/* User info */}
          <div className="px-6 py-4 border-b border-white/10">
            <p className="text-white font-medium truncate">{user?.user?.name || 'Carregando...'}</p>
            <p className="text-brand-gold text-sm truncate">{user?.business?.name}</p>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
            {navigation.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${
                    isActive
                      ? 'bg-white/15 text-brand-gold font-medium'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* Logout */}
          <div className="p-4 border-t border-white/10">
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 w-full px-4 py-3 text-white/75 hover:bg-white/10 hover:text-white rounded-xl transition-colors"
            >
              <LogOut className="w-5 h-5" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="lg:pl-64 min-h-screen flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-brand-card/95 backdrop-blur border-b border-brand-border shrink-0">
          <div className="flex items-center justify-between h-14 lg:h-16 px-4 lg:px-8">
            <h2 className="lg:hidden text-base font-semibold text-brand-dark truncate">
              {currentTitle}
            </h2>

            <div className="flex items-center gap-4">
              <span className="text-xs lg:text-sm text-brand-muted truncate">
                {new Date().toLocaleDateString('pt-BR', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </span>
            </div>
          </div>
        </header>

        {/* Page content */}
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
          aria-label="Navegação do profissional"
          className="pointer-events-auto bg-brand-dark rounded-2xl shadow-lg overflow-hidden"
        >
          <div className="grid grid-cols-4">
            {mobileBottomItems.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center min-h-[58px] py-2 px-1 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-brand-gold' : 'text-white/65 hover:text-white'
                  }`}
                >
                  <item.icon
                    className={`w-5 h-5 mb-1 ${
                      isActive ? 'text-brand-gold' : 'text-white/65'
                    }`}
                  />
                  <span className="truncate max-w-full">{item.name}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={handleLogout}
              className="flex flex-col items-center justify-center min-h-[58px] py-2 px-1 text-[11px] font-medium text-white/65 hover:text-white transition-colors"
            >
              <LogOut className="w-5 h-5 mb-1 text-white/65" />
              <span className="truncate max-w-full">Sair</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
