const BRASILIA = 'America/Sao_Paulo';

export const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: BRASILIA }).format(new Date());
export const agora = () =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: BRASILIA, hour: '2-digit', minute: '2-digit' }).format(new Date());

export function somar(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const DIAS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

/** A partir de uma data, o primeiro dia em que o estabelecimento abre. */
export function proximoAberto(data: string, abertos: string[]) {
  for (let i = 0; i < 7; i++) {
    const d = somar(data, i);
    if (abertos.includes(DIAS[new Date(`${d}T12:00:00Z`).getUTCDay()])) return d;
  }
  return data;
}

const formatar = (data: string, opcoes: Intl.DateTimeFormatOptions) =>
  new Date(`${data}T12:00:00Z`).toLocaleDateString('pt-BR', { ...opcoes, timeZone: 'UTC' });

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export const diaDaSemana = (data: string) => maiuscula(formatar(data, { weekday: 'long' }).replace('-feira', ''));
export const porExtenso = (data: string) => `${diaDaSemana(data)}, ${formatar(data, { day: 'numeric', month: 'long' })}`;
export const curta = (data: string) => formatar(data, { day: '2-digit', month: '2-digit' });
export const completa = (data: string) => formatar(data, { day: '2-digit', month: '2-digit', year: 'numeric' });

export const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const relogio = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function duracao(m: number) {
  const h = Math.floor(m / 60);
  const resto = m % 60;
  if (!h) return `${resto} min`;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
