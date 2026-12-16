'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { CampoDinheiro } from '@/components/CampoDinheiro';
import { hoje } from '@/components/agenda/datas';
import { dinheiroDe } from '@/lib/formatos';
import estilos from './Comanda.module.css';

export interface Lancamento { id: string; description: string; payer: string | null; amount: number; dueDate: string; receivedAt: string | null }
export interface VisaoReceber {
  today: string;
  late: Lancamento[];
  next: Lancamento[];
  received: Lancamento[];
  totalLate: number;
  totalNext: number;
  total: number;
}

const reais = (v: number) => `R$ ${dinheiroDe(v)}`;
const dia = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const quando = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });

export function Receber() {
  const [v, setV] = useState<VisaoReceber | null>(null);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [novo, setNovo] = useState(false);
  const [descricao, setDescricao] = useState('');
  const [quem, setQuem] = useState('');
  const [valor, setValor] = useState(0);
  const [vence, setVence] = useState(hoje());
  const [apagar, setApagar] = useState('');

  const carregar = useCallback(() => {
    chamar<VisaoReceber>('/api/comandas/receivables').then(setV).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);

  const rodar = async (acao: () => Promise<unknown>, mensagem: string, depois?: () => void) => {
    setOcupado(true);
    setErro('');
    try {
      await acao();
      setOk(mensagem);
      setApagar('');
      depois?.();
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const salvar = () => rodar(
    () => chamar('/api/comandas/receivables', { method: 'POST', body: JSON.stringify({ description: descricao, payer: quem || undefined, amount: valor, dueDate: vence }) }),
    'Lançamento anotado ✓',
    () => { setNovo(false); setDescricao(''); setQuem(''); setValor(0); setVence(hoje()); },
  );

  if (!v) return <div className={estilos.pagina}><h1>Contas a receber</h1>{erro ? <p className={estilos.erro} role="alert">{erro}</p> : <p className={estilos.aviso}>Carregando…</p>}</div>;

  const linha = (l: Lancamento, aberto: boolean) => (
    <div key={l.id}>
      <div className={estilos.item}>
        <div className={estilos.nome}>
          <strong>{l.description}</strong>
          <small>{l.payer ? `${l.payer} · ` : ''}{aberto ? `vence ${dia(l.dueDate)}` : `recebido ${l.receivedAt ? quando(l.receivedAt) : ''}`}</small>
        </div>
        <b>{reais(l.amount)}</b>
        {aberto ? (
          <>
            <button type="button" className={estilos.bt} style={{ width: 84, minHeight: 36, height: 36, flex: 'none' }} disabled={ocupado} onClick={() => rodar(() => chamar(`/api/comandas/receivables/${l.id}/receive`, { method: 'POST', body: '{}' }), `${reais(l.amount)} recebido ✓`)}>Recebi</button>
            <button type="button" className={estilos.tirar} aria-label={`Apagar ${l.description}`} onClick={() => setApagar(apagar === l.id ? '' : l.id)}>✕</button>
          </>
        ) : (
          <button type="button" className={estilos.bt} style={{ width: 84, minHeight: 36, height: 36, flex: 'none' }} disabled={ocupado} onClick={() => rodar(() => chamar(`/api/comandas/receivables/${l.id}/undo`, { method: 'POST', body: '{}' }), 'Voltou para “A receber”.')}>Desfazer</button>
        )}
      </div>
      {apagar === l.id && (
        <div className={estilos.painel}>
          <p className={estilos.aviso}>Apagar este lançamento? Não dá para voltar.</p>
          <div className={`${estilos.grade} ${estilos.g2}`}>
            <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado} onClick={() => rodar(() => chamar(`/api/comandas/receivables/${l.id}`, { method: 'DELETE' }), 'Lançamento apagado.')}>Sim, apagar</button>
            <button type="button" className={estilos.bt} onClick={() => setApagar('')}>Não</button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className={estilos.pagina}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Link href="/financeiro" className={estilos.voltar} aria-label="Voltar">‹</Link>
        <h1>Contas a receber</h1>
      </div>
      {erro && <p className={estilos.erro} role="alert">{erro}</p>}
      {ok && <p className={estilos.okp} role="status">{ok}</p>}

      <div className={estilos.colunas}>
        <div className={estilos.col}>
          <button type="button" className={`${estilos.bt} ${novo ? '' : estilos.primario}`} aria-expanded={novo} onClick={() => { setOk(''); setNovo(!novo); }}>{novo ? 'Cancelar' : '+ Novo lançamento'}</button>
          {novo && (
            <div className={estilos.card}>
              <h3>Novo lançamento</h3>
              <p className={estilos.aviso}>Anote o que vai cair e não é de uma venda da comanda (parceria, aluguel de cadeira, convênio…).</p>
              <label className={estilos.campo}><span>Do que se trata</span><input value={descricao} maxLength={60} placeholder="Ex.: aluguel da cadeira" onChange={(e) => setDescricao(e.target.value)} /></label>
              <label className={estilos.campo}><span>Quem vai pagar (opcional)</span><input value={quem} maxLength={60} placeholder="Ex.: Marcos" onChange={(e) => setQuem(e.target.value)} /></label>
              <label className={estilos.campo}><span>Valor (R$)</span><CampoDinheiro valor={valor} aoMudar={setValor} aria-label="Valor" /></label>
              <label className={estilos.campo}><span>Vence em</span><input type="date" value={vence} onChange={(e) => e.target.value && setVence(e.target.value)} /></label>
              <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado || descricao.trim().length < 2 || valor <= 0} onClick={salvar}>Anotar</button>
            </div>
          )}

          {v.late.length > 0 && (
            <div className={estilos.card}>
              <h3>Atrasados</h3>
              {v.late.map((l) => linha(l, true))}
              <div className={estilos.total}><span>Total atrasado</span><span>{reais(v.totalLate)}</span></div>
            </div>
          )}

          <div className={estilos.card}>
            <h3>A receber</h3>
            {!v.next.length && <p className={estilos.aviso}>{v.late.length ? 'Nada mais por vir.' : 'Nada a receber agora ✓'}</p>}
            {v.next.map((l) => linha(l, true))}
            {v.next.length > 0 && <div className={estilos.total}><span>Total a receber</span><span>{reais(v.totalNext)}</span></div>}
          </div>
        </div>

        <div className={estilos.col}>
          <div className={estilos.card}>
            <h3>Já recebido</h3>
            {!v.received.length && <p className={estilos.aviso}>Nenhum recebimento ainda.</p>}
            {v.received.map((l) => linha(l, false))}
          </div>
        </div>
      </div>
    </div>
  );
}
