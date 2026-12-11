'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import MobileNav from '@/components/MobileNav';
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
} from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: BarChart3 },
  { name: 'Agenda', href: '/agenda', icon: Calendar },
  { name: 'Clientes', href: '/clientes', icon: Users },
  { name: 'Serviços', href: '/servicos', icon: Scissors },
  { name: 'Lista de Espera', href: '/lista-espera', icon: Clock },
  { name: 'Financeiro', href: '/financeiro', icon: DollarSign },
  { name: 'Marketing', href: '/marketing', icon: Megaphone },
  { name: 'WhatsApp', href: '/whatsapp', icon: MessageSquare },
  { name: 'Configurações', href: '/configuracoes', icon: Settings },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isDesktop, setIsDesktop] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const checkDesktop = () => {
      setIsDesktop(typeof window !== 'undefined' && window.innerWidth >= 1024);
    };

    checkDesktop();
    window.addEventListener('resize', checkDesktop);
    return () => window.removeEventListener('resize', checkDesktop);
  }, []);

  return (
    <>
      {/* Mobile Navigation */}
      <MobileNav />

      {/* Desktop Sidebar */}
      {isDesktop && (
        <aside className="fixed inset-y-0 left-0 z-40 w-64 bg-card border-r hidden lg:block">
          <div className="flex h-16 items-center justify-between px-6 border-b">
            <Link href="/dashboard" className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-bela-purple to-bela-pink" />
              <span className="text-xl font-bold bg-gradient-to-r from-bela-purple to-bela-pink bg-clip-text text-transparent">
                bela360
              </span>
            </Link>
          </div>

          <nav className="flex flex-col gap-1 p-4">
            {navigation.map(item => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <item.icon className="h-5 w-5" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </aside>
      )}

      {/* Main content */}
      <div className={cn('min-h-screen bg-background', isDesktop ? 'lg:pl-64' : '')}>
        <main className="p-4 lg:p-6">{children}</main>
      </div>
    </>
  );
}