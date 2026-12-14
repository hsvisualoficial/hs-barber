import type { Situacao } from '@/components/agenda/tipos';

export interface Meus {
  from: string;
  to: string;
  revenue: number;
  appointments: number;
  averageTicket: number;
  commissionPercent: number | null;
  commission: number | null;
  name: string;
  email: string | null;
  hours: { day: string; open: boolean; startTime: string; endTime: string }[];
  today: { id: string; time: string; client: string; services: string[]; status: Situacao }[];
}

export const dinheiro = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
