'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { CampoDinheiro } from '@/components/CampoDinheiro';
import { dinheiroDe } from '@/lib/formatos';
import { usePapel } from '@/lib/papel';
import estilos from './Comanda.module.css';

export interface VisaoCaixa {
  date: string;
  opened: boolean;
  closed: boolean;
  openingAmount: number;
  cash: { sales: number; supplies: number; withdrawals: number; expected: number };
  others: { pix: number; debit: number; credit: number; other: number };
  totalRevenue: number;
  count: number;
  counted: number | null;
  difference: number | null;
  closedAt: string | null;
  closedBy: string | null;
  movements: Array<{ id: string; type: 'SANGRIA' | 'SUPRIMENTO'; amount: number; reason: string; at: string }>;
}

const reais = (v: number) => `R$ ${dinheiroDe(Math.abs(v))}`;
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const dia = (d: string) => d.split('-').reverse().join('/');

/** Texto curto da conferência: sobrou, faltou ou bateu. */
export function resultado(dif: number) {
  if (Math.abs(dif) < 0.005) return { texto: 'Bateu certinho ✓', classe: estilos.ok };
  return dif > 0 ? { texto: `Sobrou ${reais(dif)}`, classe: estilos.ok } : { texto: `Faltou ${reais(dif)}`, classe: estilos.erro };
}

export function Caixa() {
  const { colaborador } = usePapel();
  const [v, setV] = useState<VisaoCaixa | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [painel, setPainel] = useState<'' | 'SANGRIA' | 'SUPRIMENTO' | 'fechar'>('');
  const [valor, setValor] = useState(0);
  const [motivo, setMotivo] = useState('');
  const [troco, setTroco] = useState(0);

  const carregar = useCallback(() => {
    chamar<VisaoCaixa>('/api/comandas/cash').then(setV).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(() => { if (!colaborador) carregar(); }, [colaborador, carregar]);

  const rodar = async (acao: () => Promise<VisaoCaixa>) => {
    setOcupado(true);
    setErro('');
    try {
      setV(await acao());
      setPainel('');
      setValor(0);
      setMotivo('');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };
  const enviar = (caminho: string, corpo: object, metodo = 'POST') =>
    rodar(() => chamar<VisaoCaixa>(`/api/comandas/cash${caminho}`, { method: metodo, body: metodo === 'DELETE' ? undefined : JSON.stringify(corpo) }));
  const abrirPainel = (qual: 'SANGRIA' | 'SUPRIMENTO' | 'fechar') => {
    setValor(0);
    setMotivo('');
    setPainel(painel === qual ? '' : qual);
  };

  if (colaborador) {
    return <div className={estilos.pagina}><h1>Caixa</h1><p className={estilos.aviso}>O caixa é do gestor.</p></div>;
  }
  if (!v) return <div className={estilos.pagina}><h1>Caixa</h1>{erro ? <p className={estilos.erro} role="alert">{erro}</p> : <p className={estilos.aviso}>Carregando…</p>}</div>;

  const dif = painel === 'fechar' ? Math.round((valor - v.cash.expected) * 100) / 100 : 0;
  const situacao = v.closed ? 'Fechado' : v.opened ? 'Aberto' : 'Ainda não aberto';

  return (
    <div className={estilos.pagina}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Link href="/financeiro" className={estilos.voltar} aria-label="Voltar">‹</Link>
        <h1>Caixa de hoje</h1>
      </div>
      {erro && <p className={estilos.erro} role="alert">{erro}</p>}

      <div className={estilos.colunas}>
        <div className={estilos.col}>
          <div className={estilos.card}>
            <h3>Situação</h3>
            <div className={estilos.linha}><span>{dia(v.date)}</span><b><span className={estilos.tag} style={{ marginRight: 0 }}>{situacao}</span></b></div>
            {!v.opened && !v.closed && (
              <>
                <p className={estilos.aviso}>Informe o troco que você deixou na gaveta para começar o dia. Dá para vender mesmo sem abrir o caixa.</p>
                <label className={estilos.campo}><span>Troco inicial (R$)</span><CampoDinheiro valor={troco} aoMudar={setTroco} aria-label="Troco inicial" /></label>
                <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado} onClick={() => rodar(() => chamar<VisaoCaixa>('/api/comandas/cash/open', { method: 'POST', body: JSON.stringify({ opening: troco }) }))}>Abrir caixa</button>
              </>
            )}
          </div>

          <div className={estilos.card}>
            <h3>Dinheiro na gaveta</h3>
            <div className={estilos.linha}><span>Troco inicial</span><b>{reais(v.openingAmount)}</b></div>
            <div className={estilos.linha}><span>Vendas em dinheiro</span><b>{reais(v.cash.sales)}</b></div>
            <div className={estilos.linha}><span>Suprimentos (entrou)</span><b>+ {reais(v.cash.supplies)}</b></div>
            <div className={estilos.linha}><span>Sangrias (saiu)</span><b>− {reais(v.cash.withdrawals)}</b></div>
            <div className={estilos.total}><span>Deve ter</span><span>{reais(v.cash.expected)}</span></div>
          </div>

          <div className={estilos.card}>
            <h3>Outras formas · não ficam na gaveta</h3>
            <div className={estilos.linha}><span>Pix</span><b>{reais(v.others.pix)}</b></div>
            <div className={estilos.linha}><span>Débito</span><b>{reais(v.others.debit)}</b></div>
            <div className={estilos.linha}><span>Crédito</span><b>{reais(v.others.credit)}</b></div>
            {v.others.other > 0 && <div className={estilos.linha}><span>Outras</span><b>{reais(v.others.other)}</b></div>}
            <div className={estilos.total}><span>Vendido no dia ({v.count})</span><span>{reais(v.totalRevenue)}</span></div>
          </div>
        </div>

        <div className={estilos.col}>
          {v.closed ? (
            <div className={estilos.card}>
              <h3>Fechamento</h3>
              <div className={estilos.linha}><span>Deve ter</span><b>{reais(v.cash.expected)}</b></div>
              <div className={estilos.linha}><span>Contado na gaveta</span><b>{reais(v.counted ?? 0)}</b></div>
              {v.difference != null && <p className={resultado(v.difference).classe} role="status">{resultado(v.difference).texto}</p>}
              <p className={estilos.aviso}>Fechado{v.closedBy ? ` por ${v.closedBy}` : ''}{v.closedAt ? ` às ${hora(v.closedAt)}` : ''}.</p>
              <button type="button" className={estilos.bt} disabled={ocupado} onClick={() => enviar('/reopen', {})}>Reabrir caixa</button>
            </div>
          ) : (
            <div className={estilos.card}>
              <h3>Movimentar</h3>
              <div className={`${estilos.grade} ${estilos.g3}`}>
                <button type="button" className={`${estilos.bt} ${painel === 'SANGRIA' ? estilos.abaAtiva : ''}`} onClick={() => abrirPainel('SANGRIA')}>Sangria</button>
                <button type="button" className={`${estilos.bt} ${painel === 'SUPRIMENTO' ? estilos.abaAtiva : ''}`} onClick={() => abrirPainel('SUPRIMENTO')}>Suprimento</button>
                <button type="button" className={`${estilos.bt} ${painel === 'fechar' ? estilos.abaAtiva : ''}`} onClick={() => abrirPainel('fechar')}>Fechar caixa</button>
              </div>
              {(painel === 'SANGRIA' || painel === 'SUPRIMENTO') && (
                <div className={estilos.painel}>
                  <p className={estilos.aviso}>{painel === 'SANGRIA' ? 'Sangria: dinheiro que você tirou da gaveta (ex.: pagar um fornecedor, levar para o cofre).' : 'Suprimento: dinheiro que você colocou na gaveta (ex.: mais troco).'}</p>
                  <label className={estilos.campo}><span>Valor (R$)</span><CampoDinheiro valor={valor} aoMudar={setValor} aria-label="Valor" /></label>
                  <label className={estilos.campo}><span>Motivo</span><input value={motivo} maxLength={60} placeholder={painel === 'SANGRIA' ? 'Ex.: pagar o gás' : 'Ex.: mais troco'} onChange={(e) => setMotivo(e.target.value)} /></label>
                  <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado || valor <= 0 || motivo.trim().length < 2} onClick={() => enviar('/move', { type: painel, amount: valor, reason: motivo })}>Registrar {painel === 'SANGRIA' ? 'sangria' : 'suprimento'}</button>
                </div>
              )}
              {painel === 'fechar' && (
                <div className={estilos.painel}>
                  <p className={estilos.aviso}>Conte o dinheiro que está na gaveta agora e informe abaixo. O sistema compara com o que deveria ter.</p>
                  <label className={estilos.campo}><span>Contado (R$)</span><CampoDinheiro valor={valor} aoMudar={setValor} aria-label="Contado na gaveta" /></label>
                  {valor > 0 && <p className={resultado(dif).classe} role="status">{resultado(dif).texto}</p>}
                  <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado} onClick={() => enviar('/close', { counted: valor })}>Confirmar fechamento</button>
                </div>
              )}
            </div>
          )}

          <div className={estilos.card}>
            <h3>Sangrias e suprimentos de hoje</h3>
            {!v.movements.length && <p className={estilos.aviso}>Nenhum lançamento hoje.</p>}
            {v.movements.map((m) => (
              <div className={estilos.item} key={m.id}>
                <div className={estilos.nome}><strong>{m.reason}</strong><small>{m.type === 'SANGRIA' ? 'Sangria' : 'Suprimento'} · {hora(m.at)}</small></div>
                <b>{m.type === 'SANGRIA' ? '−' : '+'} {reais(m.amount)}</b>
                {!v.closed && <button type="button" className={estilos.tirar} aria-label={`Desfazer ${m.reason}`} disabled={ocupado} onClick={() => enviar(`/move/${m.id}`, {}, 'DELETE')}>✕</button>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
