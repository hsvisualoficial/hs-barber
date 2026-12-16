'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { dinheiroDe } from '@/lib/formatos';
import { usePapel } from '@/lib/papel';
import { VendaRapida } from './VendaRapida';
import estilos from './Comanda.module.css';

interface Linha { id: string; status?: string; appointmentId: string | null; quick?: boolean; client: string; summary: string; total: number; startTime: string; paidAt: string | null }

const hora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', ' ·');

export function Comandas() {
  const { colaborador } = usePapel();
  const [aba, setAba] = useState<'OPEN' | 'PAID' | 'ALL'>('OPEN');
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [erro, setErro] = useState('');
  const [rapida, setRapida] = useState(false);

  const carregar = useCallback(() => {
    setLinhas(null);
    chamar<Linha[]>(`/api/comandas?status=${aba}`).then(setLinhas).catch((e: Error) => setErro(e.message));
  }, [aba]);
  useEffect(carregar, [carregar]);

  return (
    <div className={estilos.pagina}>
      <h1>Pagamentos</h1>
      {rapida && <VendaRapida colaborador={colaborador} aoFechar={() => setRapida(false)} />}
      {erro && <p className={estilos.erro} role="alert">{erro}</p>}
      <div className={estilos.abas}>
        <button type="button" className={`${estilos.bt} ${estilos.ligado}`} onClick={() => setRapida(true)}>Vender</button>
        <button type="button" className={`${estilos.bt} ${aba === 'OPEN' ? estilos.abaAtiva : ''}`} onClick={() => setAba('OPEN')}>Abertas</button>
        <button type="button" className={`${estilos.bt} ${aba === 'PAID' ? estilos.abaAtiva : ''}`} onClick={() => setAba('PAID')}>Pagas</button>
        <button type="button" className={`${estilos.bt} ${aba === 'ALL' ? estilos.abaAtiva : ''}`} onClick={() => setAba('ALL')}>Todas</button>
      </div>

      {!linhas ? (
        <p className={estilos.aviso}>Carregando…</p>
      ) : !linhas.length ? (
        <p className={estilos.vazio}>{aba === 'PAID' ? 'Nenhum pagamento feito ainda. Conclua um horário na Agenda ou toque em Vender.' : aba === 'OPEN' ? 'Nenhum pagamento em aberto.' : 'Nada por aqui ainda. Toque em Vender.'}</p>
      ) : (
        <div className={estilos.cartoes}>
          {linhas.map((l) => (
            <Link key={l.id} href={l.quick || !l.appointmentId ? `/comandas/venda/${l.id}` : `/comandas/${l.appointmentId}`} className={estilos.cartao}>
              <span className={estilos.nome}><strong>{l.client}{aba === 'ALL' && <span className={estilos.tag} style={{ marginLeft: 8 }}>{l.status === 'PAID' ? 'Paga' : 'Aberta'}</span>}</strong><small>{l.summary}</small><small>{hora(l.paidAt ?? l.startTime)}</small></span>
              <b>R$ {dinheiroDe(l.total)}</b>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
