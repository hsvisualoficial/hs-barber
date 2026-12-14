export type Situacao = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'NO_SHOW';

export interface Profissional {
  id: string;
  name: string;
  active: boolean;
  photo: string | null;
  serviceIds: string[];
}

export interface Servico {
  id: string;
  name: string;
  duration: number;
  price: number;
  returnDays: number | null;
  active: boolean;
}

export interface Horario {
  id: string;
  professionalId: string;
  time: string;
  end: string;
  status: Situacao;
  notes: string;
  price: number;
  serviceIds: string[];
  services: string[];
  walkIn: boolean;
  client: { id: string; name: string; phone: string | null; visits: number; lastVisit: string | null };
}

export interface Bloqueio {
  id: string;
  professionalId: string | null;
  time: string;
  end: string;
  reason: string;
  weekly: boolean;
}

export interface Dia {
  date: string;
  hours: { open: boolean; openDays: string[]; startTime: string; endTime: string; breakStart: string | null; breakEnd: string | null };
  professionals: Profissional[];
  services: Servico[];
  appointments: Horario[];
  blocks: Bloqueio[];
}

export const SITUACAO: Record<Situacao, { nome: string; classe: 'aguardando' | 'confirmado' | 'concluido' | 'faltou' }> = {
  PENDING: { nome: 'Aguardando', classe: 'aguardando' },
  CONFIRMED: { nome: 'Confirmado', classe: 'confirmado' },
  COMPLETED: { nome: 'Concluído', classe: 'concluido' },
  NO_SHOW: { nome: 'Faltou', classe: 'faltou' },
};
