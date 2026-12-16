'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { chamar } from '@/components/cadastro/comum';
import { dinheiroDe } from '@/lib/formatos';
import { usePapel } from '@/lib/papel';
import estilos from './Comanda.module.css';

export interface VisaoComissoes {
  mine: boolean;
  total: number;
  people: Array<{ id: string; name: string; pending: number; count: number }>;
  paid: Array<{ id: string; name: string; amount: number; method: string; paidAt: string; count: number }>;
}
interface Entrada { id: string; paidAt: string; client: string; items: string; amount: number; commission: number }
type Metodo = 'CASH' | 'PIX' | 'OTHER';

const reais = (v: number) => `R$ ${dinheiroDe(v)}`;
const diaMes = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
const atend = (n: number) => `${n} atendimento${n === 1 ? '' : 's'}`;

export function Comissoes() {
  const { colaborador } = usePapel();
  const [v, setV] = useState<VisaoComissoes | null>(null);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aberto, setAberto] = useState('');
  const [entradas, setEntradas] = useState<Record<string, Entrada[]>>({});
  const [metodo, setMetodo] = useState<Metodo>('PIX');
  const [desfazer, setDesfazer] = useState('');

  const carregar = useCallback(() => {
    chamar<VisaoComissoes>('/api/comandas/commissions').then(setV).catch((e: Error) => setErro(e.message));
  }, []);
  useEffect(carregar, [carregar]);

  const ver = useCallback(async (id: string) => {
    try {
      const lista = await chamar<Entrada[]>(`/api/comandas/commissions/${id}`);
      setEntradas((e) => ({ ...e, [id]: lista }));
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);
  // O colaborador só tem a própria comissão: já mostra os atendimentos sem precisar tocar.
  const proprio = v?.mine ? v.people[0]?.id : undefined;
  useEffect(() => { if (proprio) ver(proprio); }, [proprio, ver]);

  const abrir = (id: string) => {
    setOk('');
    setAberto(aberto === id ? '' : id);
    if (aberto !== id && !entradas[id]) ver(id);
  };
  const rodar = async (acao: () => Promise<unknown>, mensagem: string) => {
    setOcupado(true);
    setErro('');
    try {
      await acao();
      setOk(mensagem);
      setAberto('');
      setDesfazer('');
      setEntradas({});
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  if (!v) return <div className={estilos.pagina}><h1>Comissões</h1>{erro ? <p className={estilos.erro} role="alert">{erro}</p> : <p className={estilos.aviso}>Carregando…</p>}</div>;
  const titulo = colaborador ? 'Minha comissão' : 'Comissões';

  return (
    <div className={estilos.pagina}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Link href={colaborador ? '/dashboard' : '/financeiro'} className={estilos.voltar} aria-label="Voltar">‹</Link>
        <h1>{titulo}</h1>
      </div>
      {erro && <p className={estilos.erro} role="alert">{erro}</p>}
      {ok && <p className={estilos.okp} role="status">{ok}</p>}

      <div className={estilos.colunas}>
        <div className={estilos.col}>
          <div className={estilos.card}>
            <h3>{colaborador ? 'A receber' : 'A pagar'}</h3>
            {!v.people.length && <p className={estilos.aviso}>{colaborador ? 'Nada a receber agora ✓' : 'Todas as comissões estão em dia ✓'}</p>}
            {v.people.map((p) => (
              <div key={p.id}>
                {colaborador ? (
                  <div className={estilos.total}><span>{atend(p.count)}</span><span>{reais(p.pending)}</span></div>
                ) : (
                  <button type="button" className={`${estilos.bt} ${aberto === p.id ? estilos.abaAtiva : ''}`} style={{ justifyContent: 'space-between', padding: '0 14px', width: '100%', marginTop: 8 }} onClick={() => abrir(p.id)} aria-expanded={aberto === p.id}>
                    <span>{p.name} · {atend(p.count)}</span><b>{reais(p.pending)}</b>
                  </button>
                )}
                {!colaborador && aberto === p.id && (
                  <div className={estilos.painel}>
                    <p className={estilos.aviso}>Como você vai pagar?</p>
                    <div className={`${estilos.grade} ${estilos.g3}`}>
                      {([['CASH', 'Dinheiro'], ['PIX', 'Pix'], ['OTHER', 'Outra']] as Array<[Metodo, string]>).map(([k, nome]) => (
                        <button key={k} type="button" className={`${estilos.bt} ${metodo === k ? estilos.abaAtiva : ''}`} aria-pressed={metodo === k} onClick={() => setMetodo(k)}>{nome}</button>
                      ))}
                    </div>
                    <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado} onClick={() => rodar(() => chamar(`/api/comandas/commissions/${p.id}/pay`, { method: 'POST', body: JSON.stringify({ method: metodo }) }), `Pago ${reais(p.pending)} a ${p.name} ✓`)}>Pagar {reais(p.pending)} a {p.name.split(' ')[0]}</button>
                  </div>
                )}
              </div>
            ))}
            {!colaborador && v.people.length > 0 && <div className={estilos.total}><span>Total a pagar</span><span>{reais(v.total)}</span></div>}
          </div>

          <div className={estilos.card}>
            <h3>{colaborador ? 'Já recebido' : 'Já pago'}</h3>
            {!v.paid.length && <p className={estilos.aviso}>Nenhum pagamento ainda.</p>}
            {v.paid.map((p) => (
              <div key={p.id}>
                <div className={estilos.item}>
                  <div className={estilos.nome}><strong>{p.name}</strong><small>{diaMes(p.paidAt)}{p.method ? ` · ${p.method}` : ''} · {atend(p.count)}</small></div>
                  <b>{reais(p.amount)}</b>
                  {!colaborador && <button type="button" className={estilos.tirar} aria-label={`Desfazer pagamento a ${p.name}`} onClick={() => setDesfazer(desfazer === p.id ? '' : p.id)}>✕</button>}
                </div>
                {desfazer === p.id && (
                  <div className={estilos.painel}>
                    <p className={estilos.aviso}>Desfazer este pagamento? O valor volta para “A pagar”.</p>
                    <div className={`${estilos.grade} ${estilos.g2}`}>
                      <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado} onClick={() => rodar(() => chamar(`/api/comandas/commissions/payouts/${p.id}/undo`, { method: 'POST', body: '{}' }), 'Pagamento desfeito.')}>Sim, desfazer</button>
                      <button type="button" className={estilos.bt} onClick={() => setDesfazer('')}>Não</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className={estilos.col}>
          <div className={estilos.card}>
            <h3>{colaborador ? 'Meus atendimentos a receber' : aberto ? `Atendimentos de ${v.people.find((p) => p.id === aberto)?.name ?? ''}` : 'Atendimentos'}</h3>
            {!colaborador && !aberto && <p className={estilos.aviso}>Toque em um profissional para ver os atendimentos e pagar.</p>}
            {(colaborador ? proprio : aberto) && !entradas[(colaborador ? proprio : aberto) as string] && <p className={estilos.aviso}>Carregando…</p>}
            {(entradas[(colaborador ? proprio : aberto) as string] ?? []).map((e) => (
              <div className={estilos.item} key={e.id}>
                <div className={estilos.nome}><strong>{e.items}</strong><small>{diaMes(e.paidAt)}{e.client ? ` · ${e.client}` : ''} · venda {reais(e.amount)}</small></div>
                <b>{reais(e.commission)}</b>
              </div>
            ))}
            {colaborador && !proprio && <p className={estilos.aviso}>Quando você atender, aparece aqui.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
