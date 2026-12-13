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
    <div className="min-h-screen bg-gray-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-50 w-64 bg-indigo-700">
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-6 bg-indigo-800">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
                <User className="w-5 h-5 text-white" />
              </div>
              <span className="text-lg font-bold text-white">Profissional</span>
            </div>
          </div>

          {/* User info */}
          <div className="px-6 py-4 border-b border-indigo-600">
            <p className="text-white font-medium truncate">{user?.user?.name || 'Carregando...'}</p>
            <p className="text-indigo-200 text-sm truncate">{user?.business?.name}</p>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
            {navigation.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                    isActive
                      ? 'bg-indigo-800 text-white'
                      : 'text-indigo-100 hover:bg-indigo-600'
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* Logout */}
          <div className="p-4 border-t border-indigo-600">
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 w-full px-4 py-3 text-indigo-100 hover:bg-indigo-600 rounded-lg transition-colors"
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
        <header className="sticky top-0 z-30 bg-white border-b border-gray-200 shrink-0">
          <div className="flex items-center justify-between h-14 lg:h-16 px-4 lg:px-8">
            <h2 className="lg:hidden text-base font-semibold text-gray-800 truncate">
              {currentTitle}
            </h2>

            <div className="flex items-center gap-4">
              <span className="text-xs lg:text-sm text-gray-600 truncate">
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
        <main className="flex-1 p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:p-8 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação do profissional"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-4">
          {mobileBottomItems.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center min-h-[56px] py-1.5 px-1 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-indigo-600' : 'text-gray-500'
                }`}
              >
                <item.icon
                  className={`w-6 h-6 mb-0.5 ${
                    isActive ? 'text-indigo-600' : 'text-gray-400'
                  }`}
                />
                <span className="truncate max-w-full">{item.name}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={handleLogout}
            className="flex flex-col items-center justify-center min-h-[56px] py-1.5 px-1 text-[11px] font-medium text-gray-500 hover:text-gray-700 transition-colors"
          >
            <LogOut className="w-6 h-6 mb-0.5 text-gray-400" />
            <span className="truncate max-w-full">Sair</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
