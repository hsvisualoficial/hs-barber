'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { chamar } from '@/components/cadastro/comum';
import { CampoDinheiro } from '@/components/CampoDinheiro';
import { dinheiroDe } from '@/lib/formatos';
import { usePapel } from '@/lib/papel';
import estilos from './Comanda.module.css';

export interface Item { id: string; kind: 'SERVICE' | 'PRODUCT'; name: string; quantity: number; unitPrice: number; total: number }
export interface Forma { id: string; name: string; kind: string; entersCash: boolean; isActive: boolean }
interface Visao {
  id: string;
  status: 'OPEN' | 'PAID' | 'CANCELLED';
  startTime: string;
  client: { id: string; name: string; hasPhone: boolean };
  professional: { id: string; name: string } | null;
  items: Item[];
  subtotal: number;
  discount: number;
  total: number;
  payments: Array<{ id: string; formName: string; amount: number; cashGiven: number | null; change: number | null }>;
  paidAt: string | null;
  returnAt: string | null;
  suggestedReturnDays: number;
  commission: { services: { rate: number; amount: number }; products: { rate: number; amount: number }; total: number; business: number | null };
}
interface Catalogo {
  services: Array<{ id: string; name: string; price: number }>;
  products: Array<{ id: string; name: string; price: number; stock: number }>;
}

const reais = (v: number) => `R$ ${dinheiroDe(v)}`;
const centavos = (v: number) => Math.round(v * 100);
const quando = (iso: string) =>
  new Date(iso)
    .toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
    .replace('.,', ',')
    .replace(/^\w/, (c) => c.toUpperCase());
const diaMes = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

function Formas(props: { formas: Forma[]; escolhida: string; aoEscolher: (id: string) => void }) {
  return (
    <div className={`${estilos.grade} ${estilos.g3}`}>
      {props.formas.map((f) => (
        <button
          key={f.id}
          type="button"
          className={`${estilos.bt} ${props.escolhida === f.id ? estilos.ligado : ''}`}
          aria-pressed={props.escolhida === f.id}
          onClick={() => props.aoEscolher(f.id)}
        >
          {f.name}
        </button>
      ))}
    </div>
  );
}

export function Comanda({ agendamento }: { agendamento: string }) {
  const router = useRouter();
  const { colaborador } = usePapel();
  const [c, setC] = useState<Visao | null>(null);
  const [formas, setFormas] = useState<Forma[]>([]);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [passo, setPasso] = useState<'conta' | 'pagamento'>('conta');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [painel, setPainel] = useState<'' | 'servico' | 'produto' | 'desconto'>('');
  const [desconto, setDesconto] = useState(0);
  const [dividir, setDividir] = useState(false);
  const [a, setA] = useState({ forma: '', valor: 0, deu: 0 });
  const [b, setB] = useState({ forma: '' });
  const [recibo, setRecibo] = useState(false);

  useEffect(() => {
    Promise.all([
      chamar<Visao>(`/api/comandas/open/${agendamento}`, { method: 'POST', body: '{}' }),
      chamar<Forma[]>('/api/comandas/forms'),
    ])
      .then(([v, f]) => {
        setC(v);
        setFormas(f);
        setA((x) => ({ ...x, forma: (f.find((y) => y.kind === 'PIX') ?? f[0])?.id ?? '' }));
        setB({ forma: (f.find((y) => y.kind === 'CASH') ?? f[0])?.id ?? '' });
      })
      .catch((e: Error) => setErro(e.message));
  }, [agendamento]);

  const rodar = useCallback(async (acao: () => Promise<void>) => {
    setOcupado(true);
    setErro('');
    try {
      await acao();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }, []);

  const abrirLista = (qual: 'servico' | 'produto') => {
    setPainel(painel === qual ? '' : qual);
    if (!catalogo) chamar<Catalogo>('/api/comandas/catalog').then(setCatalogo).catch((e: Error) => setErro(e.message));
  };

  const somar = (kind: 'SERVICE' | 'PRODUCT', refId: string) =>
    rodar(async () => {
      setC(await chamar<Visao>(`/api/comandas/${c!.id}/items`, { method: 'POST', body: JSON.stringify({ kind, refId, quantity: 1 }) }));
      setPainel('');
    });
  const tirar = (id: string) => rodar(async () => setC(await chamar<Visao>(`/api/comandas/${c!.id}/items/${id}`, { method: 'DELETE' })));
  const aplicarDesconto = () =>
    rodar(async () => {
      setC(await chamar<Visao>(`/api/comandas/${c!.id}/discount`, { method: 'PUT', body: JSON.stringify({ value: desconto }) }));
      setPainel('');
    });

  if (!c) {
    return (
      <div className={estilos.tela} data-passo="conta">
        <div className={estilos.topo}>
          <button type="button" className={estilos.voltar} aria-label="Voltar" onClick={() => router.push('/agenda')}>‹</button>
          <h1>Comanda</h1>
        </div>
        <div className={estilos.corpo}>
          <div className={estilos.colunas}>{erro ? <p className={estilos.erro}>{erro}</p> : <p className={estilos.aviso}>Abrindo a comanda…</p>}</div>
        </div>
      </div>
    );
  }

  const paga = c.status === 'PAID';
  const total = c.total;
  const valorA = dividir ? a.valor : total;
  const valorB = Math.max(0, (centavos(total) - centavos(valorA)) / 100);
  const formaA = formas.find((f) => f.id === a.forma);
  const formaB = formas.find((f) => f.id === b.forma);
  const dividido = !dividir || (valorA > 0 && valorB > 0);
  const troco = (valor: number, deu: number, f?: Forma) => (f?.kind === 'CASH' && deu > valor ? (centavos(deu) - centavos(valor)) / 100 : 0);

  const receber = () =>
    rodar(async () => {
      const pagamentos = [{ formId: a.forma, amount: valorA, ...(formaA?.kind === 'CASH' && a.deu >= valorA && a.deu > 0 ? { cashGiven: a.deu } : {}) }];
      if (dividir) pagamentos.push({ formId: b.forma, amount: valorB });
      setC(await chamar<Visao>(`/api/comandas/${c.id}/pay`, { method: 'POST', body: JSON.stringify({ payments: pagamentos }) }));
    });
  const enviarRecibo = () =>
    rodar(async () => {
      await chamar(`/api/comandas/${c.id}/receipt`, { method: 'POST', body: '{}' });
      setRecibo(true);
    });
  const marcarRetorno = () =>
    rodar(async () => setC(await chamar<Visao>(`/api/comandas/${c.id}/return`, { method: 'POST', body: JSON.stringify({ days: c.suggestedReturnDays }) })));

  const titulo = paga ? 'Comanda paga' : passo === 'pagamento' ? 'Pagamento' : 'Comanda';
  const botaoReceber = (
    <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado || !dividido || !c.items.length} onClick={receber}>
      Receber {reais(total)}
    </button>
  );

  return (
    <div className={estilos.tela} data-passo={passo}>
      <div className={estilos.topo}>
        <button
          type="button"
          className={estilos.voltar}
          aria-label="Voltar"
          onClick={() => (passo === 'pagamento' && !paga ? setPasso('conta') : router.push('/agenda'))}
        >
          ‹
        </button>
        <h1>{titulo}</h1>
      </div>

      <div className={estilos.corpo}>
        <div className={estilos.colunas}>
          {erro && <p className={estilos.erro} role="alert">{erro}</p>}

          {paga ? (
            <div className={estilos.col}>
              <p className={estilos.ok}>✓ Pago! {reais(c.total)}</p>
              <div className={estilos.card}>
                <h3>{c.client.name}</h3>
                {c.items.map((i) => (
                  <div className={estilos.linha} key={i.id}><span>{i.name}{i.quantity > 1 ? ` x${i.quantity}` : ''}</span><b>{reais(i.total)}</b></div>
                ))}
                {c.discount > 0 && <div className={estilos.linha}><span>Desconto</span><b>− {reais(c.discount)}</b></div>}
                <div className={estilos.total}><span>Total</span><span>{reais(c.total)}</span></div>
              </div>
              <div className={estilos.card}>
                <h3>Pagamento</h3>
                {c.payments.map((p) => (
                  <div key={p.id}>
                    <div className={estilos.linha}><span>{p.formName}</span><b>{reais(p.amount)}</b></div>
                    {p.change ? <div className={estilos.linha}><span>Cliente deu {reais(p.cashGiven!)} · troco</span><b>{reais(p.change)}</b></div> : null}
                  </div>
                ))}
              </div>
              <div className={`${estilos.card} ${estilos.comissao}`}>
                <h3>{colaborador ? 'Sua comissão' : 'Comissão · só você vê'}</h3>
                <Comissao c={c} colaborador={colaborador} />
              </div>
              <div className={estilos.card}>
                <h3>E agora?</h3>
                <div className={estilos.grade}>
                  <button type="button" className={estilos.bt} disabled={ocupado || recibo || !c.client.hasPhone} onClick={enviarRecibo}>
                    {recibo ? 'Recibo na fila de envio ✓' : c.client.hasPhone ? 'Enviar recibo no WhatsApp' : 'Cliente sem WhatsApp'}
                  </button>
                  <button type="button" className={estilos.bt} disabled={ocupado || !!c.returnAt || !c.client.hasPhone} onClick={marcarRetorno}>
                    {c.returnAt ? `Retorno marcado para ${diaMes(c.returnAt)} ✓` : `Marcar o retorno (em ${c.suggestedReturnDays} dias)`}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className={`${estilos.col} ${estilos.colConta}`}>
                <div className={estilos.card}>
                  <div className={estilos.pessoa}>
                    <span className={estilos.foto} aria-hidden="true">{iniciais(c.client.name) || '?'}</span>
                    <div><strong>{c.client.name}</strong><small>{quando(c.startTime)}{c.professional ? ` · com ${c.professional.name.split(' ')[0]}` : ''}</small></div>
                  </div>
                </div>

                <div className={estilos.card}>
                  <h3>Itens</h3>
                  {c.items.map((i) => (
                    <div className={estilos.item} key={i.id}>
                      <div className={estilos.nome}>
                        <strong>{i.name}</strong>
                        <small>{i.kind === 'PRODUCT' ? <><span className={estilos.tag}>Produto</span> {i.quantity} un</> : 'Serviço'}</small>
                      </div>
                      <b>{reais(i.total)}</b>
                      <button type="button" className={estilos.tirar} aria-label={`Tirar ${i.name}`} disabled={ocupado} onClick={() => tirar(i.id)}>✕</button>
                    </div>
                  ))}
                  <div className={`${estilos.grade} ${estilos.g2} ${estilos.mais}`}>
                    <button type="button" className={`${estilos.bt} ${painel === 'servico' ? estilos.ligado : ''}`} onClick={() => abrirLista('servico')}>+ Serviço</button>
                    <button type="button" className={`${estilos.bt} ${painel === 'produto' ? estilos.ligado : ''}`} onClick={() => abrirLista('produto')}>+ Produto</button>
                  </div>
                  {(painel === 'servico' || painel === 'produto') && (
                    <div className={estilos.lista}>
                      {!catalogo && <p className={estilos.aviso}>Carregando…</p>}
                      {painel === 'servico' && catalogo?.services.map((s) => (
                        <button type="button" key={s.id} className={estilos.bt} disabled={ocupado} onClick={() => somar('SERVICE', s.id)}><span>{s.name}</span><span>{reais(s.price)}</span></button>
                      ))}
                      {painel === 'produto' && catalogo?.products.map((p) => (
                        <button type="button" key={p.id} className={estilos.bt} disabled={ocupado || p.stock < 1} onClick={() => somar('PRODUCT', p.id)}>
                          <span>{p.name}{p.stock < 1 ? ' (acabou)' : ''}</span><span>{reais(p.price)}</span>
                        </button>
                      ))}
                      {painel === 'produto' && catalogo && !catalogo.products.length && <p className={estilos.aviso}>Nenhum produto à venda. Cadastre em Estoque, com preço de venda.</p>}
                    </div>
                  )}
                </div>

                <div className={estilos.card}>
                  <h3>Ajustes</h3>
                  {painel === 'desconto' ? (
                    <>
                      <label className={estilos.campo}>Desconto em R$<CampoDinheiro valor={desconto} aoMudar={setDesconto} aria-label="Valor do desconto" /></label>
                      <div className={`${estilos.grade} ${estilos.g2} ${estilos.mais}`}>
                        <button type="button" className={estilos.bt} onClick={() => setPainel('')}>Cancelar</button>
                        <button type="button" className={`${estilos.bt} ${estilos.ligado}`} disabled={ocupado} onClick={aplicarDesconto}>Aplicar</button>
                      </div>
                    </>
                  ) : (
                    <button type="button" className={estilos.bt} onClick={() => { setDesconto(c.discount); setPainel('desconto'); }}>
                      {c.discount > 0 ? 'Mudar o desconto' : 'Dar desconto'}
                    </button>
                  )}
                  <div className={estilos.linha} style={{ marginTop: 10 }}><span>Subtotal</span><b>{reais(c.subtotal)}</b></div>
                  {c.discount > 0 && <div className={estilos.linha}><span>Desconto</span><b>− {reais(c.discount)}</b></div>}
                  <div className={estilos.total}><span>Total</span><span>{reais(c.total)}</span></div>
                </div>
              </div>

              <div className={`${estilos.col} ${estilos.colPagamento}`}>
                <div className={estilos.card}>
                  <h3>{dividir ? 'Forma 1' : 'Forma de pagamento'}</h3>
                  <Formas formas={formas} escolhida={a.forma} aoEscolher={(id) => setA({ ...a, forma: id })} />
                  {dividir && <label className={`${estilos.campo} ${estilos.mais}`}>Valor<CampoDinheiro valor={a.valor} aoMudar={(v) => setA({ ...a, valor: v })} aria-label="Valor da forma 1" /></label>}
                  {formaA?.kind === 'CASH' && (
                    <>
                      <label className={`${estilos.campo} ${estilos.mais}`}>Cliente deu<CampoDinheiro valor={a.deu} aoMudar={(v) => setA({ ...a, deu: v })} aria-label="Valor entregue pelo cliente" /></label>
                      {troco(valorA, a.deu, formaA) > 0 && <div className={estilos.linha}><span>Troco</span><b>{reais(troco(valorA, a.deu, formaA))}</b></div>}
                    </>
                  )}
                  <div className={estilos.mais}>
                    <button
                      type="button"
                      className={`${estilos.bt} ${dividir ? estilos.ligado : ''}`}
                      aria-pressed={dividir}
                      onClick={() => { setDividir(!dividir); setA((x) => ({ ...x, valor: 0 })); }}
                    >
                      Dividir em 2 formas
                    </button>
                  </div>
                </div>

                {dividir && (
                  <div className={estilos.card}>
                    <h3>Forma 2</h3>
                    <Formas formas={formas} escolhida={b.forma} aoEscolher={(id) => setB({ forma: id })} />
                    <div className={`${estilos.campo} ${estilos.mais}`}><span>Valor</span><b>{reais(valorB)}</b></div>
                    {!dividido && <p className={estilos.aviso} style={{ marginTop: 8 }}>Digite quanto vai na forma 1. O resto vai na forma 2.</p>}
                  </div>
                )}

                {!formaA?.entersCash || (dividir && !formaB?.entersCash) ? (
                  <p className={estilos.aviso}>Assinatura e cortesia não entram como dinheiro no caixa. A comissão do profissional vale do mesmo jeito.</p>
                ) : null}

                <div className={`${estilos.card} ${estilos.comissao}`}>
                  <h3>{colaborador ? 'Sua comissão' : 'Comissão · só você vê'}</h3>
                  <Comissao c={c} colaborador={colaborador} />
                </div>
                <div className={estilos.receberPc}>{botaoReceber}</div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className={estilos.rodape}>
        {paga ? (
          <button type="button" className={`${estilos.bt} ${estilos.primario}`} onClick={() => router.push('/agenda')}>Voltar para a agenda</button>
        ) : passo === 'conta' ? (
          <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={!c.items.length} onClick={() => setPasso('pagamento')}>Escolher pagamento</button>
        ) : (
          botaoReceber
        )}
      </div>
    </div>
  );
}

function Comissao({ c, colaborador }: { c: Visao; colaborador: boolean }) {
  const pct = (n: number) => `${String(n).replace('.', ',')}%`;
  const nome = c.professional?.name.split(' ')[0] ?? 'Profissional';
  if (colaborador) {
    return <div className={estilos.linha}><span>Você recebe</span><b>{reais(c.commission.total)}</b></div>;
  }
  return (
    <>
      <div className={estilos.linha}><span>{nome} · serviços {pct(c.commission.services.rate)}</span><b>{reais(c.commission.services.amount)}</b></div>
      {c.commission.products.amount > 0 && (
        <div className={estilos.linha}><span>{nome} · produto {pct(c.commission.products.rate)}</span><b>{reais(c.commission.products.amount)}</b></div>
      )}
      <div className={estilos.linha}><span>Fica para o estabelecimento</span><b>{reais(c.commission.business ?? 0)}</b></div>
    </>
  );
}
