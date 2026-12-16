'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { dinheiroDe } from '@/lib/formatos';
import type { VisaoCaixa } from '@/components/comanda/Caixa';
import type { VisaoComissoes } from '@/components/comanda/Comissoes';
import type { VisaoReceber } from '@/components/comanda/Receber';
import estilos from './Dashboard.module.css';

const reais = (v: number) => `R$ ${dinheiroDe(v)}`;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Faixa do Início com o dinheiro de agora (não depende do período escolhido). Só o dono vê. */
export function ResumoDinheiro() {
  const [caixa, setCaixa] = useState<VisaoCaixa | null>(null);
  const [rec, setRec] = useState<VisaoReceber | null>(null);
  const [com, setCom] = useState<VisaoComissoes | null>(null);
  const [abertas, setAbertas] = useState<Array<{ total: number }> | null>(null);

  useEffect(() => {
    chamar<VisaoCaixa>('/api/comandas/cash').then(setCaixa).catch(() => {});
    chamar<VisaoReceber>('/api/comandas/receivables').then(setRec).catch(() => {});
    chamar<VisaoComissoes>('/api/comandas/commissions').then(setCom).catch(() => {});
    chamar<Array<{ total: number }>>('/api/comandas?status=OPEN').then(setAbertas).catch(() => {});
  }, []);

  if (!caixa && !rec && !com && !abertas) return null;
  return (
    <div className={estilos.numeros}>
      <Link href="/comandas/caixa">
        <span>Caixa de hoje</span>
        <strong>{caixa ? reais(caixa.cash.expected) : '–'}</strong>
        <small>{caixa ? `na gaveta · ${caixa.closed ? 'fechado' : caixa.opened ? 'aberto' : 'não aberto'}` : ' '}</small>
      </Link>
      <Link href="/comandas/receber">
        <span>A receber</span>
        <strong>{rec ? reais(rec.total) : '–'}</strong>
        <small className={rec && rec.late.length ? estilos.caiu : undefined}>{rec ? (rec.late.length ? plural(rec.late.length, 'atrasado', 'atrasados') : rec.total > 0 ? 'tudo no prazo' : 'nada a receber') : ' '}</small>
      </Link>
      <Link href="/comandas/comissoes">
        <span>Comissões a pagar</span>
        <strong>{com ? reais(com.total) : '–'}</strong>
        <small>{com ? (com.total > 0 ? plural(com.people.length, 'profissional', 'profissionais') : 'tudo em dia') : ' '}</small>
      </Link>
      <Link href="/comandas">
        <span>Contas abertas</span>
        <strong>{abertas ? reais(abertas.reduce((t, a) => t + a.total, 0)) : '–'}</strong>
        <small>{abertas ? (abertas.length ? plural(abertas.length, 'cobrança', 'cobranças') : 'nenhuma aberta') : ' '}</small>
      </Link>
    </div>
  );
}
