'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { chamar, useDados } from '@/components/cadastro/comum';
import { hoje, porExtenso, somar } from '@/components/agenda/datas';
import { SITUACAO } from '@/components/agenda/tipos';
import agenda from '@/components/agenda/Agenda.module.css';
import base from '../clientes/Clientes.module.css';
import estilos from './MeuDia.module.css';
import { Meus, dinheiro } from './meus';

type Periodo = 'hoje' | 'semana' | 'mes';

function intervalo(p: Periodo): [string, string] {
  const dia = hoje();
  if (p === 'hoje') return [dia, dia];
  if (p === 'mes') return [`${dia.slice(0, 7)}-01`, dia];
  const semana = (new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7;
  return [somar(dia, -semana), dia];
}

export function MeuDia() {
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [de, ate] = intervalo(periodo);
  const buscar = useCallback(() => chamar<Meus>(`/api/analytics/me?from=${de}&to=${ate}`), [de, ate]);
  const { dados, erro, carregar } = useDados(buscar);
  const n = dados?.from === de && dados.to === ate ? dados : null;

  const cartoes: [string, string, string, string][] = [
    ['Meu faturamento', n ? dinheiro(n.revenue) : '–', 'só os meus', estilos.azul],
    [
      'Minha comissão',
      n ? (n.commission === null ? '—' : dinheiro(n.commission)) : '–',
      n?.commissionPercent == null ? 'toque para ver o que falta receber' : `${String(n.commissionPercent).replace('.', ',')}% · toque para ver`,
      estilos.verde,
    ],
    ['Atendimentos', n ? String(n.appointments) : '–', 'concluídos', estilos.amarelo],
    ['Ticket médio', n ? dinheiro(n.averageTicket) : '–', 'por atendimento', estilos.roxo],
  ];

  return (
    <div className={base.pagina}>
      <div className={estilos.titulo}>
        <h1>Meu dia</h1>
        <p>{porExtenso(hoje())}</p>
      </div>

      <div className={estilos.periodos} role="group" aria-label="Período">
        {(['hoje', 'semana', 'mes'] as const).map((p) => (
          <button key={p} type="button" aria-pressed={periodo === p} onClick={() => setPeriodo(p)}>
            {p === 'hoje' ? 'Hoje' : p === 'semana' ? 'Semana' : 'Mês'}
          </button>
        ))}
      </div>

      {erro && (
        <div className={base.falha} role="alert">
          <p>{erro}</p>
          <button type="button" className={base.secundario} onClick={carregar}>
            Tentar de novo
          </button>
        </div>
      )}

      <div className={estilos.cartoes}>
        {cartoes.map(([rotulo, valor, nota, cor]) => {
          const conteudo = (
            <>
              <span>{rotulo}</span>
              <strong>{valor}</strong>
              <span>{nota}</span>
            </>
          );
          // A comissão leva para a tela do que já foi pago e do que falta receber.
          return rotulo === 'Minha comissão' ? (
            <Link key={rotulo} href="/comandas/comissoes" className={cor}>{conteudo}</Link>
          ) : (
            <div key={rotulo} className={cor}>{conteudo}</div>
          );
        })}
      </div>

      <section className={estilos.quadro}>
        <h2>Meus horários de hoje</h2>
        {!dados && !erro && <p>Carregando…</p>}
        {dados && !dados.today.length && <p>Nenhum horário marcado para hoje.</p>}
        <ul>
          {dados?.today.map((h) => (
            <li key={h.id}>
              <div>
                <strong>
                  {h.time} · {h.client}
                </strong>
                <span>{h.services.join(' + ')}</span>
              </div>
              <span className={`${agenda.etiqueta} ${agenda[SITUACAO[h.status].classe]}`}>{SITUACAO[h.status].nome}</span>
            </li>
          ))}
        </ul>
      </section>

      <Link className={`${base.primario} ${estilos.marcar}`} href="/agenda?novo=1">
        Marcar horário
      </Link>
    </div>
  );
}
