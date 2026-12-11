'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import {
  Calendar,
  DollarSign,
  Clock,
  Star,
  User,
  Menu,
  X,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const navigation = [
  { name: 'Meu Painel', href: '/profissional/meu-painel', icon: User }, // usando User como placeholder
  { name: 'Minha Agenda', href: '/profissional/agenda', icon: Calendar },
  { name: 'Comissoes', href: '/profissional/comissoes', icon: DollarSign },
  { name: 'Historico', href: '/profissional/historico', icon: Clock },
  { name: 'Avaliacoes', href: '/profissional/avaliacoes', icon: Star },
  { name: 'Meu Perfil', href: '/profissional/perfil', icon: User },
];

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

const TrendingUpIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l4.707-4.707a2 2 0 012.828 0L20 14V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h8z" />
  </svg>
);

export default function MobileNavProfissional({
  user,
  onLogout,
}: {
  user: UserInfo | null;
  onLogout: () => void;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(typeof window !== 'undefined' && window.innerWidth < 1024);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const isActive = (href: string) => pathname === href;

  // Don't render on desktop
  if (!isMobile) {
    return null;
  }

  const navItems = [
    { name: 'Meu Painel', href: '/profissional/meu-painel', icon: TrendingUpIcon },
    { name: 'Minha Agenda', href: '/profissional/agenda', icon: Calendar },
    { name: 'Comissoes', href: '/profissional/comissoes', icon: DollarSign },
    { name: 'Historico', href: '/profissional/historico', icon: Clock },
    { name: 'Avaliacoes', href: '/profissional/avaliacoes', icon: Star },
    { name: 'Meu Perfil', href: '/profissional/perfil', icon: User },
  ];

  return (
    <>
      {/* Mobile bottom navigation */}
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-card p-3">
        <div className="flex justify-between items-center">
          <button
            onClick={() => setSidebarOpen(true)}
            className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-2 text-muted-foreground text-sm"
          >
            <Menu className="h-5 w-5" />
            <span>Menu</span>
          </button>
          <button
            onClick={onLogout}
            className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-2 text-muted-foreground text-sm hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="h-5 w-5" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Mobile sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 transform bg-indigo-700 border-r transition-transform duration-300 ease-in-out',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b border-indigo-600">
          <Link href="/profissional/meu-painel" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
              <User className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-bold text-white">Profissional</span>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-2 rounded-md hover:bg-indigo-600"
            aria-label="Fechar menu"
          >
            <X className="h-6 w-6 text-white" />
          </button>
        </div>

        {/* User info */}
        <div className="px-4 py-3 border-b border-indigo-600">
          <p className="text-white font-medium truncate">{user?.user?.name || 'Carregando...'}</p>
          <p className="text-indigo-200 text-sm truncate">{user?.business?.name}</p>
        </div>

        {/* Navigation */}
        <nav className="flex flex-col gap-1 p-3">
          {navItems.map(item => {
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive(item.href)
                    ? 'bg-indigo-800 text-white'
                    : 'text-indigo-100 hover:bg-indigo-600'
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}