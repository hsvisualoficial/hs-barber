/**
 * Datas e horas da agenda em horário de Brasília. O Brasil não tem horário de verão
 * desde 2019, então o fuso é fixo; o servidor roda em UTC.
 */
const OFFSET = '-03:00';
const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;
export type Day = (typeof DAYS)[number];

export const at = (date: string, time: string) => new Date(`${date}T${time}:00${OFFSET}`);
export const weekday = (date: string): Day => DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
const shift = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString();
export const dateOf = (d: Date) => shift(d).slice(0, 10);
export const timeOf = (d: Date) => shift(d).slice(11, 16);
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const clock = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const isDate = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
export const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
