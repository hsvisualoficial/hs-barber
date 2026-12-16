'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { dinheiroDe } from '@/lib/formatos';
import { usePapel } from '@/lib/papel';
import type { Forma } from './Comanda';
import { VendaRapida } from './VendaRapida';
import type { VisaoCaixa } from './Caixa';
import type { VisaoComissoes } from './Comissoes';
import type { VisaoReceber } from './Receber';
import estilos from './Comanda.module.css';

interface Linha { id: string; status?: string; appointmentId: string | null; quick?: boolean; client: string; summary: string; total: number; startTime: string; paidAt: string | null }

const hora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', ' ·');

export function Comandas() {
  const { colaborador } = usePapel();
  const [aba, setAba] = useState<'OPEN' | 'PAID' | 'ALL'>('OPEN');
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [formas, setFormas] = useState<Forma[]>([]);
  const [nome, setNome] = useState('');
  const [entra, setEntra] = useState(true);
  const [erro, setErro] = useState('');
  const [rapida, setRapida] = useState(false);
  const [caixa, setCaixa] = useState<VisaoCaixa | null>(null);
  const [com, setCom] = useState<VisaoComissoes | null>(null);
  const [rec, setRec] = useState<VisaoReceber | null>(null);

  const carregar = useCallback(() => {
    setLinhas(null);
    chamar<Linha[]>(`/api/comandas?status=${aba}`).then(setLinhas).catch((e: Error) => setErro(e.message));
  }, [aba]);
  useEffect(carregar, [carregar]);

  const carregarFormas = useCallback(() => {
    if (colaborador) return;
    chamar<Forma[]>('/api/comandas/forms?all=1').then(setFormas).catch((e: Error) => setErro(e.message));
  }, [colaborador]);
  useEffect(carregarFormas, [carregarFormas]);

  useEffect(() => {
    if (colaborador) return;
    chamar<VisaoCaixa>('/api/comandas/cash').then(setCaixa).catch(() => setCaixa(null));
    chamar<VisaoReceber>('/api/comandas/receivables').then(setRec).catch(() => setRec(null));
  }, [colaborador]);

  useEffect(() => {
    chamar<VisaoComissoes>('/api/comandas/commissions').then(setCom).catch(() => setCom(null));
  }, []);

  const guardar = async (acao: () => Promise<unknown>) => {
    setErro('');
    try {
      await acao();
      carregarFormas();
    } catch (e) {
      setErro((e as Error).message);
    }
  };

  return (
    <div className={estilos.pagina}>
      <h1>Pagamentos</h1>
      {!colaborador && caixa && (
        <Link href="/comandas/caixa" className={estilos.cartao} style={{ maxWidth: 640 }}>
          <span className={estilos.nome}>
            <strong>Caixa de hoje</strong>
            <small>{caixa.closed ? 'Fechado' : caixa.opened ? 'Aberto' : 'Ainda não aberto'} · na gaveta R$ {dinheiroDe(caixa.cash.expected)}</small>
          </span>
          <b>{!caixa.opened && !caixa.closed ? 'Abrir' : 'Ver'}</b>
        </Link>
      )}
      {!colaborador && rec && (
        <Link href="/comandas/receber" className={estilos.cartao} style={{ maxWidth: 640 }}>
          <span className={estilos.nome}>
            <strong>Contas a receber</strong>
            <small>
              {rec.total > 0
                ? `A receber R$ ${dinheiroDe(rec.total)}${rec.late.length ? ` · ${rec.late.length} atrasado${rec.late.length === 1 ? '' : 's'}` : ''}`
                : 'Nada a receber agora'}
            </small>
          </span>
          <b>Ver</b>
        </Link>
      )}
      {com && (
        <Link href="/comandas/comissoes" className={estilos.cartao} style={{ maxWidth: 640 }}>
          <span className={estilos.nome}>
            <strong>{colaborador ? 'Minha comissão' : 'Comissões'}</strong>
            <small>
              {com.total > 0
                ? `${colaborador ? 'A receber' : 'A pagar'} R$ ${dinheiroDe(com.total)}${colaborador ? '' : ` · ${com.people.length} ${com.people.length === 1 ? 'profissional' : 'profissionais'}`}`
                : colaborador ? 'Nada a receber agora' : 'Tudo em dia'}
            </small>
          </span>
          <b>Ver</b>
        </Link>
      )}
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

      {!colaborador && (
        <>
          <h2 style={{ fontSize: 18, marginTop: 10 }}>Formas de pagamento</h2>
          <p className={estilos.aviso}>As formas que aparecem na hora de cobrar. Crie as suas, como Vale presente ou Parceria. As que não entram no caixa (assinatura, cortesia) não somam como dinheiro recebido.</p>
          <div className={estilos.formas}>
            {formas.map((f) => (
              <div className={estilos.forma} key={f.id} style={f.isActive ? undefined : { opacity: 0.6 }}>
                <span className={estilos.nome}><strong>{f.name}</strong><small>{f.entersCash ? 'Entra no caixa' : 'Não entra no caixa'}{f.isActive ? '' : ' · desligada'}</small></span>
                <button type="button" className={estilos.bt} onClick={() => guardar(() => chamar(`/api/comandas/forms/${f.id}`, { method: 'PUT', body: JSON.stringify({ isActive: !f.isActive }) }))}>
                  {f.isActive ? 'Desligar' : 'Ligar'}
                </button>
              </div>
            ))}
          </div>
          <div className={estilos.novaForma}>
            <input value={nome} maxLength={30} placeholder="Nome da nova forma" aria-label="Nome da nova forma" onChange={(e) => setNome(e.target.value)} />
            <button type="button" className={estilos.bt} onClick={() => setEntra(!entra)} aria-pressed={entra}>{entra ? 'Entra no caixa' : 'Não entra no caixa'}</button>
            <button
              type="button"
              className={`${estilos.bt} ${estilos.ligado}`}
              disabled={nome.trim().length < 2}
              onClick={() => guardar(async () => { await chamar('/api/comandas/forms', { method: 'POST', body: JSON.stringify({ name: nome.trim(), kind: 'OTHER', entersCash: entra }) }); setNome(''); })}
            >
              Adicionar
            </button>
          </div>
        </>
      )}
    </div>
  );
}
