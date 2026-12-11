'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import {
  BarChart3,
  Calendar,
  Users,
  Scissors,
  Clock,
  DollarSign,
  Megaphone,
  MessageSquare,
  Settings,
  Menu,
  X,
  PlusCircle,
  ChevronDown,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const mainNavigation = [
  { name: 'Dashboard', href: '/dashboard', icon: BarChart3 },
  { name: 'Agenda', href: '/agenda', icon: Calendar },
  { name: 'Clientes', href: '/clientes', icon: Users },
  { name: 'Serviços', href: '/servicos', icon: Scissors },
];

const secondaryNavigation = [
  { name: 'Lista de Espera', href: '/lista-espera', icon: Clock },
  { name: 'Financeiro', href: '/financeiro', icon: DollarSign },
  { name: 'Marketing', href: '/marketing', icon: Megaphone },
  { name: 'WhatsApp', href: '/whatsapp', icon: MessageSquare },
  { name: 'Configurações', href: '/configuracoes', icon: Settings },
];

export default function MobileNav() {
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

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');

  // Don't render anything on desktop
  if (!isMobile) {
    return null;
  }

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b bg-background px-4">
        <button
          onClick={() => setSidebarOpen(true)}
          className="p-2 rounded-md hover:bg-muted"
          aria-label="Abrir menu"
        >
          <Menu className="h-6 w-6" />
        </button>

        <div className="flex-1 text-center">
          <h1 className="text-lg font-bold text-primary">bela360</h1>
        </div>
      </header>

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Mobile sidebar - slide in from left */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 transform bg-card border-r transition-transform duration-300 ease-in-out',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-bela-purple to-bela-pink" />
            <span className="text-xl font-bold bg-gradient-to-r from-bela-purple to-bela-pink bg-clip-text text-transparent">
              bela360
            </span>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-2 rounded-md hover:bg-muted"
            aria-label="Fechar menu"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <nav className="flex flex-col gap-1 p-3">
          {/* Main Navigation */}
          {mainNavigation.map(item => (
            <Link
              key={item.name}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive(item.href)
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.name}</span>
            </Link>
          ))}

          <div className="my-2 border-t border-border" />

          {/* Secondary Navigation - collapsed by default */}
          {secondaryNavigation.map(item => (
            <Link
              key={item.name}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive(item.href)
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.name}</span>
            </Link>
          ))}
        </nav>
      </aside>

      {/* Bottom action bar - mobile only */}
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-background p-3">
        <div className="flex gap-2">
          {/* Primary action - Nova ação rápida */}
          <Link
            href="/agendar"
            className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <PlusCircle className="h-5 w-5" />
            <span>Novo</span>
          </Link>

          {/* Menu dropdown toggle */}
          <button
            onClick={() => setSidebarOpen(true)}
            className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-2 text-muted-foreground text-sm hover:bg-muted transition-colors"
          >
            <Menu className="h-5 w-5" />
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );
}