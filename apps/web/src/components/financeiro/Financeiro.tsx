'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { hoje } from '@/components/agenda/datas';
import { dinheiroDe } from '@/lib/formatos';
import type { VisaoCaixa } from '@/components/comanda/Caixa';
import type { VisaoComissoes } from '@/components/comanda/Comissoes';
import type { VisaoReceber } from '@/components/comanda/Receber';
import type { VisaoPagar } from '@/components/comanda/Pagar';
import type { Forma } from '@/components/comanda/Comanda';
import estilos from '@/components/comanda/Comanda.module.css';

const reais = (v: number) => `R$ ${dinheiroDe(v)}`;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

interface Aberta { total: number }

/** Financeiro: visão geral do dinheiro do estabelecimento. Cada quadro leva à tela do assunto. */
export function Financeiro() {
  const [faturado, setFaturado] = useState<number | null>(null);
  const [caixa, setCaixa] = useState<VisaoCaixa | null>(null);
  const [rec, setRec] = useState<VisaoReceber | null>(null);
  const [fluxo, setFluxo] = useState<number | null>(null);
  const [pag, setPag] = useState<VisaoPagar | null>(null);
  const [com, setCom] = useState<VisaoComissoes | null>(null);
  const [abertas, setAbertas] = useState<Aberta[] | null>(null);
  const [formas, setFormas] = useState<Forma[] | null>(null);

  useEffect(() => {
    const ate = hoje();
    chamar<{ totals: { revenue: number } }>(`/api/analytics/overview?from=${ate.slice(0, 7)}-01&to=${ate}`).then((r) => setFaturado(r.totals.revenue)).catch(() => {});
    chamar<VisaoCaixa>('/api/comandas/cash').then(setCaixa).catch(() => {});
    chamar<VisaoReceber>('/api/comandas/receivables').then(setRec).catch(() => {});
    chamar<{ balance: number }>('/api/comandas/cash-flow').then((r) => setFluxo(r.balance)).catch(() => {});
    chamar<VisaoPagar>('/api/comandas/payables').then(setPag).catch(() => {});
    chamar<VisaoComissoes>('/api/comandas/commissions').then(setCom).catch(() => {});
    chamar<Aberta[]>('/api/comandas?status=OPEN').then(setAbertas).catch(() => {});
    chamar<Forma[]>('/api/comandas/forms').then(setFormas).catch(() => {});
  }, []);

  const mes = MESES[Number(hoje().slice(5, 7)) - 1];
  const emAberto = abertas ? abertas.reduce((t, a) => t + a.total, 0) : 0;

  return (
    <div className={estilos.pagina}>
      <h1>Financeiro</h1>
      <p className={estilos.aviso}>Tudo sobre o dinheiro do seu negócio num lugar só. Toque em um quadro para abrir.</p>

      <div className={estilos.resumo}>
        <Link href="/analiticos" className={estilos.quadro}>
          <span>Faturado no mês</span>
          <strong>{faturado === null ? '–' : reais(faturado)}</strong>
          <small>{mes} · ver relatórios</small>
        </Link>
        <Link href="/comandas/caixa" className={estilos.quadro}>
          <span>Caixa de hoje</span>
          <strong>{caixa ? reais(caixa.cash.expected) : '–'}</strong>
          <small>{caixa ? `na gaveta · ${caixa.closed ? 'fechado' : caixa.opened ? 'aberto' : 'não aberto'}` : ' '}</small>
        </Link>
        <Link href="/comandas/receber" className={`${estilos.quadro} ${rec && rec.late.length ? estilos.alerta : ''}`}>
          <span>A receber</span>
          <strong>{rec ? reais(rec.total) : '–'}</strong>
          <small>{rec ? (rec.late.length ? plural(rec.late.length, 'atrasado', 'atrasados') : rec.total > 0 ? 'tudo no prazo' : 'nada a receber') : ' '}</small>
        </Link>
        <Link href="/comandas/pagar" className={`${estilos.quadro} ${pag && pag.late.length ? estilos.alerta : ''}`}>
          <span>A pagar</span>
          <strong>{pag ? reais(pag.total) : '–'}</strong>
          <small>{pag ? (pag.late.length ? plural(pag.late.length, 'atrasada', 'atrasadas') : pag.total > 0 ? 'tudo no prazo' : 'nenhuma conta') : ' '}</small>
        </Link>
        <Link href="/comandas/fluxo" className={estilos.quadro}>
          <span>Fluxo de caixa</span>
          <strong>{fluxo === null ? '–' : reais(fluxo)}</strong>
          <small>{mes} · entrou menos saiu</small>
        </Link>
        <Link href="/comandas/comissoes" className={estilos.quadro}>
          <span>Comissões a pagar</span>
          <strong>{com ? reais(com.total) : '–'}</strong>
          <small>{com ? (com.total > 0 ? plural(com.people.length, 'profissional', 'profissionais') : 'tudo em dia') : ' '}</small>
        </Link>
        <Link href="/comandas" className={estilos.quadro}>
          <span>Contas abertas</span>
          <strong>{abertas ? reais(emAberto) : '–'}</strong>
          <small>{abertas ? (abertas.length ? plural(abertas.length, 'cobrança', 'cobranças') : 'nenhuma aberta') : ' '}</small>
        </Link>
        <Link href="/comandas/formas" className={estilos.quadro}>
          <span>Formas de pagamento</span>
          <strong>{formas ? formas.length : '–'}</strong>
          <small>ligadas</small>
        </Link>
      </div>
    </div>
  );
}
