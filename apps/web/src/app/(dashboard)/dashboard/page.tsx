'use client';

import { Dashboard } from '@/components/dashboard/Dashboard';
import { MeuDia } from '@/components/dashboard/MeuDia';
import { usePapel } from '@/lib/papel';

export default function DashboardPage() {
  return usePapel().colaborador ? <MeuDia /> : <Dashboard />;
}
