'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { hoje } from '@/components/agenda/datas';
import { dinheiroDe } from '@/lib/formatos';
import type { VisaoReceber } from '@/components/comanda/Receber';
import estilos from './Sino.module.css';

interface Horario { id: string; time: string; client: string; services: string; professional?: string; status: string }

const SITUACAO: Record<string, string> = { PENDING: 'Aguardando', CONFIRMED: 'Confirmado', COMPLETED: 'Concluído', NO_SHOW: 'Faltou' };
const PENDENTES = new Set(['PENDING', 'CONFIRMED']);

/** Sininho do topo: o que pede atenção hoje. Profissional vê os próprios horários; o dono vê todos e as contas atrasadas. */
export function Sino({ colaborador }: { colaborador: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [horarios, setHorarios] = useState<Horario[] | null>(null);
  const [atrasadas, setAtrasadas] = useState<{ qtd: number; total: number }>({ qtd: 0, total: 0 });
  const raiz = useRef<HTMLDivElement>(null);

  const carregar = useCallback(async () => {
    const dia = hoje();
    try {
      if (colaborador) {
        const eu = await chamar<{ today: Array<{ id: string; time: string; client: string; services: string[]; status: string }> }>(`/api/analytics/me?from=${dia}&to=${dia}`);
        setHorarios(eu.today.map((h) => ({ ...h, services: h.services.join(' + ') })));
      } else {
        const [res, rec] = await Promise.all([
          chamar<{ agenda: Horario[] }>(`/api/analytics/overview?from=${dia}&to=${dia}`),
          chamar<VisaoReceber>('/api/comandas/receivables').catch(() => null),
        ]);
        setHorarios(res.agenda);
        setAtrasadas(rec ? { qtd: rec.late.length, total: rec.totalLate } : { qtd: 0, total: 0 });
      }
    } catch {
      setHorarios((h) => h ?? []);
    }
  }, [colaborador]);

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 60000);
    return () => clearInterval(t);
  }, [carregar]);

  useEffect(() => {
    if (!aberto) return;
    carregar();
    const fora = (e: MouseEvent) => { if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', tecla); };
  }, [aberto, carregar]);

  const faltam = (horarios ?? []).filter((h) => PENDENTES.has(h.status)).length;
  const total = faltam + (atrasadas.qtd > 0 ? 1 : 0);
  const fechar = () => setAberto(false);

  return (
    <div className={estilos.raiz} ref={raiz}>
      <button type="button" className={estilos.sino} aria-label={total ? `Avisos: ${total}` : 'Avisos'} aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {total > 0 && <i className={estilos.bolinha}>{total > 9 ? '9+' : total}</i>}
      </button>

      {aberto && (
        <div className={estilos.painel} role="dialog" aria-label="Avisos de hoje">
          <h2>Hoje</h2>
          {!horarios && <p className={estilos.nada}>Carregando…</p>}
          {horarios && !horarios.length && <p className={estilos.nada}>Nenhum horário marcado para hoje.</p>}
          <ul>
            {(horarios ?? []).map((h) => (
              <li key={h.id}>
                <Link href="/agenda" onClick={fechar} className={PENDENTES.has(h.status) ? undefined : estilos.feito}>
                  <span className={estilos.hora}>{h.time}</span>
                  <span className={estilos.texto}>
                    <strong>{h.client}</strong>
                    <small>{h.services}{!colaborador && h.professional ? ` · ${h.professional}` : ''}</small>
                  </span>
                  <em>{SITUACAO[h.status] ?? h.status}</em>
                </Link>
              </li>
            ))}
          </ul>
          {!colaborador && atrasadas.qtd > 0 && (
            <>
              <h2>Atenção</h2>
              <ul>
                <li>
                  <Link href="/comandas/receber" onClick={fechar} className={estilos.alerta}>
                    <span className={estilos.texto}>
                      <strong>{atrasadas.qtd === 1 ? '1 conta a receber atrasada' : `${atrasadas.qtd} contas a receber atrasadas`}</strong>
                      <small>R$ {dinheiroDe(atrasadas.total)} para cobrar</small>
                    </span>
                  </Link>
                </li>
              </ul>
            </>
          )}
          <Link href="/agenda" onClick={fechar} className={estilos.ver}>Ver a agenda completa</Link>
        </div>
      )}
    </div>
  );
}
