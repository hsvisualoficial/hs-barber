'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { dinheiroDe } from '@/lib/formatos';
import estilos from './Comanda.module.css';

interface Dia { date: string; in: number; out: number; planIn: number; planOut: number; balance: number }
interface VisaoFluxo {
  month: string; today: string;
  in: number; out: number; balance: number;
  planIn: number; planOut: number; planBalance: number; projected: number;
  days: Dia[];
}

const CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const reais = (v: number) => `${v < 0 ? '−' : ''}R$ ${dinheiroDe(Math.abs(v))}`;
const dia = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const vizinho = (ym: string, n: number) => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

/** Fluxo de caixa: o que entrou, o que saiu e o que ainda vai entrar e sair, dia a dia. */
export function Fluxo() {
  const [mes, setMes] = useState('');
  const [v, setV] = useState<VisaoFluxo | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    setErro('');
    chamar<VisaoFluxo>(`/api/comandas/cash-flow${mes ? `?month=${mes}` : ''}`).then((r) => { setV(r); if (!mes) setMes(r.month); }).catch((e: Error) => setErro(e.message));
  }, [mes]);

  if (!v) return <div className={estilos.pagina}><h1>Fluxo de caixa</h1>{erro ? <p className={estilos.erro} role="alert">{erro}</p> : <p className={estilos.aviso}>Carregando…</p>}</div>;

  const atual = v.today.slice(0, 7);
  const titulo = `${MESES[Number(v.month.slice(5, 7)) - 1]} de ${v.month.slice(0, 4)}`;
  const temPrevisto = v.planIn > 0 || v.planOut > 0;

  return (
    <div className={estilos.pagina}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Link href="/financeiro" className={estilos.voltar} aria-label="Voltar">‹</Link>
        <h1>Fluxo de caixa</h1>
      </div>
      {erro && <p className={estilos.erro} role="alert">{erro}</p>}

      <div className={`${estilos.grade} ${estilos.g3}`}>
        <button type="button" className={estilos.bt} onClick={() => setMes(vizinho(v.month, -1))} aria-label="Mês anterior">‹ Anterior</button>
        <button type="button" className={`${estilos.bt} ${estilos.ligado}`} aria-pressed aria-label={titulo} onClick={() => setMes(atual)}>{CURTO[Number(v.month.slice(5, 7)) - 1]} {v.month.slice(0, 4)}</button>
        <button type="button" className={estilos.bt} onClick={() => setMes(vizinho(v.month, 1))} aria-label="Próximo mês">Próximo ›</button>
      </div>

      <div className={estilos.resumo}>
        <div className={estilos.quadro}><span>Entrou</span><strong>{reais(v.in)}</strong><small>vendas e recebimentos</small></div>
        <div className={estilos.quadro}><span>Saiu</span><strong>{reais(v.out)}</strong><small>contas e comissões pagas</small></div>
        <div className={estilos.quadro}><span>Saldo do mês</span><strong>{reais(v.balance)}</strong><small>entrou menos saiu</small></div>
        <div className={estilos.quadro}><span>Ainda vai entrar</span><strong>{reais(v.planIn)}</strong><small>contas a receber</small></div>
        <div className={estilos.quadro}><span>Ainda vai sair</span><strong>{reais(v.planOut)}</strong><small>contas a pagar</small></div>
        <div className={estilos.quadro}><span>Previsto no fim</span><strong>{reais(v.projected)}</strong><small>com o que falta</small></div>
      </div>

      <div className={estilos.card}>
        <h3>Dia a dia</h3>
        {!v.days.length && <p className={estilos.aviso}>Nada movimentado em {titulo}.</p>}
        {v.days.map((d) => (
          <div key={d.date} className={estilos.item}>
            <div className={estilos.nome}>
              <strong>{dia(d.date)}{d.date === v.today ? ' · hoje' : ''}</strong>
              <small>
                {d.in > 0 && `entrou ${reais(d.in)}`}{d.in > 0 && d.out > 0 && ' · '}{d.out > 0 && `saiu ${reais(d.out)}`}
                {(d.in > 0 || d.out > 0) && (d.planIn > 0 || d.planOut > 0) && ' · '}
                {d.planIn > 0 && `vai entrar ${reais(d.planIn)}`}{d.planIn > 0 && d.planOut > 0 && ' · '}{d.planOut > 0 && `vai sair ${reais(d.planOut)}`}
              </small>
            </div>
            <b>{d.in > 0 || d.out > 0 ? reais(d.balance) : '–'}</b>
          </div>
        ))}
        {v.month === atual && temPrevisto && <p className={estilos.aviso}>“Vai entrar” e “vai sair” são contas ainda abertas com vencimento neste mês.</p>}
      </div>
    </div>
  );
}
