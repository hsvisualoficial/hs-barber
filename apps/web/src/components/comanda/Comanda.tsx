'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { chamar } from '@/components/cadastro/comum';
import { CampoDinheiro } from '@/components/CampoDinheiro';
import { Foto } from '@/components/clientes/Clientes';
import { dinheiroDe } from '@/lib/formatos';
import { usePapel } from '@/lib/papel';
import estilos from './Comanda.module.css';

export interface Item { id: string; kind: 'SERVICE' | 'PRODUCT'; custom?: boolean; name: string; quantity: number; unitPrice: number; total: number }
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
  returnMessage?: 'on' | 'off' | null;
  suggestedReturnDays: number;
  rebook?: { serviceIds: string[]; duration: number } | null;
  commission: { services: { rate: number; amount: number }; products: { rate: number; amount: number }; total: number; business: number | null };
}
/** Uma forma de pagamento da conta. A última linha pega sozinha o que sobra, até a pessoa digitar nela. */
interface Linha { forma: string; valor: number; deu: number; manual: boolean }
const MAX_FORMAS = 4;
interface Catalogo {
  services: Array<{ id: string; name: string; price: number }>;
  products: Array<{ id: string; name: string; price: number; stock: number; imageUrl?: string | null }>;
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

function Formas(props: { formas: Forma[]; escolhida: string; aoEscolher: (id: string) => void; quatro?: boolean }) {
  return (
    <div className={`${estilos.grade} ${props.quatro ? estilos.g4 : estilos.g3}`}>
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

export function Comanda({ agendamento, venda }: { agendamento?: string; venda?: string }) {
  const volta = venda ? '/comandas' : '/agenda';
  const router = useRouter();
  const { colaborador } = usePapel();
  const [c, setC] = useState<Visao | null>(null);
  const [formas, setFormas] = useState<Forma[]>([]);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [maisFormas, setMaisFormas] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [painel, setPainel] = useState<'' | 'servico' | 'produto' | 'desconto' | 'avulso' | 'novoServico' | 'novoProduto'>('');
  const [desconto, setDesconto] = useState(0);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [recibo, setRecibo] = useState(false);
  const [reciboAuto, setReciboAuto] = useState(true);
  const [estornando, setEstornando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState('');
  const [agendando, setAgendando] = useState(false);
  const [diaRet, setDiaRet] = useState('');
  const [livres, setLivres] = useState<string[] | null>(null);
  const [horaRet, setHoraRet] = useState('');
  const [agendado, setAgendado] = useState('');
  const [nome2, setNome2] = useState('');
  const [valor2, setValor2] = useState(0);
  const [estoque2, setEstoque2] = useState(1);

  useEffect(() => {
    Promise.all([
      venda ? chamar<Visao>(`/api/comandas/${venda}`) : chamar<Visao>(`/api/comandas/open/${agendamento}`, { method: 'POST', body: '{}' }),
      chamar<Forma[]>('/api/comandas/forms'),
    ])
      .then(([v, f]) => {
        setC(v);
        setFormas(f);
        setLinhas([{ forma: (f.find((y) => y.kind === 'PIX') ?? f[0])?.id ?? '', valor: 0, deu: 0, manual: false }]);
      })
      .catch((e: Error) => setErro(e.message));
  }, [agendamento, venda]);

  const hojeBr = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  const proId = c?.professional?.id;
  const duracao = c?.rebook?.duration;
  useEffect(() => {
    setHoraRet('');
    if (!agendando || !diaRet || !proId || !duracao) { setLivres(null); return; }
    setLivres(null);
    chamar<string[]>(`/api/agenda/free?date=${diaRet}&professionalId=${proId}&duration=${duracao}`).then(setLivres).catch((e: Error) => setErro(e.message));
  }, [agendando, diaRet, proId, duracao]);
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
  const abrirForm = (qual: 'avulso' | 'novoServico' | 'novoProduto') => {
    setNome2(''); setValor2(0); setEstoque2(1);
    setPainel(painel === qual ? '' : qual);
  };
  const enviarForm = () =>
    rodar(async () => {
      const corpo = painel === 'avulso' ? { kind: 'CUSTOM', name: nome2, price: valor2, quantity: 1 }
        : painel === 'novoServico' ? { kind: 'NEW_SERVICE', name: nome2, price: valor2 }
        : { kind: 'NEW_PRODUCT', name: nome2, price: valor2, stock: estoque2 };
      setC(await chamar<Visao>(`/api/comandas/${c!.id}/items`, { method: 'POST', body: JSON.stringify(corpo) }));
      setCatalogo(null);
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
      <div className={estilos.tela}>
        <div className={estilos.topo}>
          <button type="button" className={estilos.voltar} aria-label="Voltar" onClick={() => router.push(volta)}>‹</button>
          <h1>Pagamento</h1>
        </div>
        <div className={estilos.corpo}>
          <div className={estilos.colunas}>{erro ? <p className={estilos.erro}>{erro}</p> : <p className={estilos.aviso}>Abrindo o pagamento…</p>}</div>
        </div>
      </div>
    );
  }

  const paga = c.status === 'PAID';
  const total = c.total;
  const efetivas = linhas.map((l, i) => {
    if (linhas.length === 1) return { ...l, valor: total };
    if (i === linhas.length - 1 && !l.manual) {
      const outros = linhas.slice(0, -1).reduce((t, x) => t + centavos(x.valor), 0);
      return { ...l, valor: Math.max(0, centavos(total) - outros) / 100 };
    }
    return l;
  });
  const soma = efetivas.reduce((t, l) => t + centavos(l.valor), 0);
  const falta = (centavos(total) - soma) / 100;
  const semForma = efetivas.some((l) => !l.forma);
  const completo = !semForma && efetivas.every((l) => l.valor > 0) && soma === centavos(total);
  const principais = ['PIX', 'DEBIT', 'CREDIT', 'CASH'].map((k) => formas.find((f) => f.kind === k)).filter((f): f is Forma => !!f);
  const extras = formas.filter((f) => !principais.includes(f));
  const dividido = efetivas.length > 1;
  const voltarUma = () => setLinhas((ls) => [{ ...ls[0], valor: 0, manual: false }]);
  const formaDe = (l: Linha) => formas.find((f) => f.id === l.forma);
  const troco = (valor: number, deu: number, f?: Forma) => (f?.kind === 'CASH' && deu > valor ? (centavos(deu) - centavos(valor)) / 100 : 0);
  const mudar = (i: number, p: Partial<Linha>) => setLinhas((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const adicionar = () =>
    setLinhas((ls) => {
      const usadas = ls.map((l) => l.forma);
      const nova = formas.find((f) => !usadas.includes(f.id)) ?? formas[0];
      return [...ls.map((l, i) => (i === 0 && ls.length === 1 ? { ...l, valor: 0 } : l)), { forma: nova?.id ?? '', valor: 0, deu: 0, manual: false }];
    });
  const retirar = (i: number) =>
    setLinhas((ls) => ls.filter((_, k) => k !== i).map((l, k, todas) => (k === todas.length - 1 ? { ...l, manual: false } : l)));

  const receber = () =>
    rodar(async () => {
      const pagamentos = efetivas.map((l) => ({
        formId: l.forma,
        amount: l.valor,
        ...(formaDe(l)?.kind === 'CASH' && l.deu >= l.valor && l.deu > 0 ? { cashGiven: l.deu } : {}),
      }));
      const mandar = reciboAuto && c.client.hasPhone;
      setC(await chamar<Visao>(`/api/comandas/${c.id}/pay`, { method: 'POST', body: JSON.stringify({ payments: pagamentos, receipt: mandar }) }));
      if (mandar) setRecibo(true);
    });
  const enviarRecibo = () =>
    rodar(async () => {
      await chamar(`/api/comandas/${c.id}/receipt`, { method: 'POST', body: '{}' });
      setRecibo(true);
    });
  const estornar = () =>
    rodar(async () => {
      setC(await chamar<Visao>(`/api/comandas/${c.id}/refund`, { method: 'POST', body: JSON.stringify({ reason: motivo.trim() || undefined }) }));
      setEstornando(false);
      setMotivo('');
      setRecibo(false);
      setAviso('Pagamento estornado. A conta foi reaberta: corrija e receba de novo.');
    });
  const retornoEm = (days: number) =>
    rodar(async () => setC(await chamar<Visao>(`/api/comandas/${c!.id}/return`, { method: 'POST', body: JSON.stringify({ days }) })));
  const agendar = () =>
    rodar(async () => {
      await chamar(`/api/agenda/appointments`, { method: 'POST', body: JSON.stringify({ clientId: c!.client.id, professionalId: c!.professional!.id, serviceIds: c!.rebook!.serviceIds, date: diaRet, time: horaRet }) });
      setC(await chamar<Visao>(`/api/comandas/${c!.id}/return`, { method: 'POST', body: JSON.stringify({ date: diaRet }) }));
      setAgendado(`Agendado para ${diaRet.split('-').reverse().slice(0, 2).join('/')} às ${horaRet}`);
      setAgendando(false);
    });

  const titulo = paga ? 'Pagamento feito' : 'Pagamento';
  const botaoReceber = (
    <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado || !completo || !c.items.length} onClick={receber}>
      {semForma ? 'Escolha a forma de pagamento' : `Receber ${reais(total)}`}
    </button>
  );

  return (
    <div className={estilos.tela}>
      <div className={estilos.topo}>
        <button
          type="button"
          className={estilos.voltar}
          aria-label="Voltar"
          onClick={() => router.push(volta)}
        >
          ‹
        </button>
        <h1>{titulo}</h1>
      </div>

      <div className={estilos.corpo}>
        <div className={estilos.colunas}>
          {erro && <p className={`${estilos.erro} ${estilos.largo}`} role="alert">{erro}</p>}
          {aviso && !paga && <p className={`${estilos.ok} ${estilos.largo}`} role="status">{aviso}</p>}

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
                </div>
              </div>
              {c.client.hasPhone && (
                <div className={estilos.card}>
                  <h3>Retorno do cliente</h3>
                  {c.returnAt ? (
                    <>
                      <p className={estilos.okp}>{agendado || `Retorno marcado para ${diaMes(c.returnAt)}`} ✓</p>
                      {!agendado && c.returnMessage === 'on' && <p className={estilos.aviso}>No dia, o cliente recebe um aviso no WhatsApp com o link para marcar.</p>}
                      {!agendado && c.returnMessage === 'off' && (
                        <p className={estilos.aviso}>Quer avisar o cliente sozinho nesse dia? <Link href="/whatsapp">Ligue o aviso de retorno</Link>.</p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className={estilos.aviso}>Daqui a quantos dias ele volta? Sugerido para este serviço: {c.suggestedReturnDays} dias.</p>
                      <div className={`${estilos.grade} ${estilos.g4} ${estilos.mais}`}>
                        {[[3, '3 dias'], [7, '1 semana'], [15, '15 dias'], [30, '30 dias']].map(([d, nome]) => (
                          <button type="button" key={d} className={estilos.bt} disabled={ocupado} onClick={() => retornoEm(d as number)}>{nome}</button>
                        ))}
                      </div>
                      {c.rebook && c.professional && (
                        <div className={`${estilos.grade} ${estilos.mais}`}>
                          <button type="button" className={`${estilos.bt} ${agendando ? estilos.ligado : ''}`} onClick={() => { setAgendando(!agendando); setDiaRet(''); }}>Escolher data e hora</button>
                        </div>
                      )}
                      {agendando && (
                        <div className={estilos.painel}>
                          <label className={estilos.campo}><span>Dia</span><input type="date" min={hojeBr} value={diaRet} onChange={(e) => setDiaRet(e.target.value)} /></label>
                          {diaRet && livres === null && <p className={estilos.aviso}>Procurando horários…</p>}
                          {diaRet && livres && !livres.length && <p className={estilos.aviso}>Sem horário livre nesse dia. Escolha outro.</p>}
                          {livres && livres.length > 0 && (
                            <div className={`${estilos.grade} ${estilos.g4}`}>
                              {livres.map((h) => (
                                <button type="button" key={h} className={`${estilos.bt} ${horaRet === h ? estilos.ligado : ''}`} onClick={() => setHoraRet(h)}>{h}</button>
                              ))}
                            </div>
                          )}
                          <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado || !diaRet || !horaRet} onClick={agendar}>
                            {diaRet && horaRet ? `Agendar ${diaRet.split('-').reverse().slice(0, 2).join('/')} às ${horaRet}` : 'Escolha o dia e o horário'}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
              {!colaborador && (
                <div className={estilos.card}>
                  <h3>Corrigir</h3>
                  {!estornando ? (
                    <button type="button" className={estilos.bt} onClick={() => setEstornando(true)}>Estornar pagamento</button>
                  ) : (
                    <>
                      <p className={estilos.aviso}>Vai devolver os produtos ao estoque, tirar o valor do caixa e da comissão, e reabrir a conta para você corrigir e receber de novo.</p>
                      <label className={`${estilos.campo} ${estilos.mais}`}>
                        Motivo (opcional)
                        <input value={motivo} maxLength={200} placeholder="Ex.: forma errada" onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo do estorno" />
                      </label>
                      <div className={`${estilos.grade} ${estilos.g2} ${estilos.mais}`}>
                        <button type="button" className={estilos.bt} onClick={() => setEstornando(false)}>Cancelar</button>
                        <button type="button" className={`${estilos.bt} ${estilos.ligado}`} disabled={ocupado} onClick={estornar}>Confirmar estorno</button>
                      </div>
                    </>
                  )}
                </div>
              )}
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
                        <small>{i.kind === 'PRODUCT' ? <><span className={estilos.tag}>Produto</span> {i.quantity} un</> : i.custom ? 'Avulso' : 'Serviço'}</small>
                      </div>
                      <b>{reais(i.total)}</b>
                      <button type="button" className={estilos.tirar} aria-label={`Tirar ${i.name}`} disabled={ocupado} onClick={() => tirar(i.id)}>✕</button>
                    </div>
                  ))}
                  <div className={`${estilos.grade} ${estilos.g3} ${estilos.mais}`}>
                    <button type="button" className={`${estilos.bt} ${painel === 'servico' ? estilos.ligado : ''}`} onClick={() => abrirLista('servico')}>+ Serviço</button>
                    <button type="button" className={`${estilos.bt} ${painel === 'produto' ? estilos.ligado : ''}`} onClick={() => abrirLista('produto')}>+ Produto</button>
                    <button type="button" className={`${estilos.bt} ${painel === 'avulso' ? estilos.ligado : ''}`} onClick={() => abrirForm('avulso')}>+ Avulso</button>
                  </div>
                  {(painel === 'servico' || painel === 'produto') && (
                    <div className={estilos.lista}>
                      {!catalogo && <p className={estilos.aviso}>Carregando…</p>}
                      {!colaborador && <button type="button" className={estilos.bt} disabled={ocupado} onClick={() => abrirForm(painel === 'servico' ? 'novoServico' : 'novoProduto')}><span>{painel === 'servico' ? '+ Novo serviço' : '+ Novo produto'}</span></button>}
                      {painel === 'servico' && catalogo?.services.map((s) => (
                        <button type="button" key={s.id} className={estilos.bt} disabled={ocupado} onClick={() => somar('SERVICE', s.id)}><span>{s.name}</span><span>{reais(s.price)}</span></button>
                      ))}
                      {painel === 'produto' && catalogo?.products.map((p) => (
                        <button type="button" key={p.id} className={estilos.bt} disabled={ocupado || p.stock < 1} onClick={() => somar('PRODUCT', p.id)}>
                          <span className={estilos.itemProd}><Foto nome={p.name} foto={p.imageUrl} /><span>{p.name}{p.stock < 1 ? ' (acabou)' : ''}</span></span><span>{reais(p.price)}</span>
                        </button>
                      ))}
                      {painel === 'produto' && catalogo && !catalogo.products.length && <p className={estilos.aviso}>Nenhum produto à venda. Cadastre em Estoque, com preço de venda.</p>}
                    </div>
                  )}
                  {(painel === 'avulso' || painel === 'novoServico' || painel === 'novoProduto') && (
                    <div className={estilos.painel}>
                      <p className={estilos.aviso}>
                        {painel === 'avulso' ? 'Cobrança avulsa: não mexe no estoque nem gera comissão.'
                          : painel === 'novoServico' ? 'O serviço fica salvo no cadastro e já entra nesta conta.'
                          : 'O produto fica salvo no Estoque e já entra nesta conta.'}
                      </p>
                      <label className={estilos.campo}><span>{painel === 'avulso' ? 'O que é' : 'Nome'}</span><input value={nome2} maxLength={80} placeholder={painel === 'avulso' ? 'Ex.: diferença do corte' : 'Nome'} onChange={(e) => setNome2(e.target.value)} /></label>
                      <label className={estilos.campo}><span>Valor (R$)</span><CampoDinheiro valor={valor2} aoMudar={setValor2} /></label>
                      {painel === 'novoProduto' && (
                        <label className={estilos.campo}><span>Quantos tem</span><input inputMode="numeric" value={estoque2} onChange={(e) => setEstoque2(Math.max(1, Math.min(9999, parseInt(e.target.value.replace(/\D/g, ''), 10) || 1)))} /></label>
                      )}
                      <button type="button" className={`${estilos.bt} ${estilos.primario}`} disabled={ocupado || !nome2.trim() || valor2 <= 0} onClick={enviarForm}>Adicionar à conta</button>
                    </div>
                  )}
                  <div className={estilos.totais}>
                    {c.discount > 0 && <div className={estilos.linha}><span>Subtotal</span><b>{reais(c.subtotal)}</b></div>}
                    {c.discount > 0 && <div className={estilos.linha}><span>Desconto</span><b>− {reais(c.discount)}</b></div>}
                    <div className={estilos.total}><span>Total</span><span>{reais(c.total)}</span></div>
                  </div>
                </div>
              </div>

              <div className={`${estilos.col} ${estilos.colPagamento}`}>
                <div className={estilos.card}>
                  {!dividido ? (
                    <>
                      <h3>Forma de pagamento</h3>
                      <Formas formas={principais} escolhida={efetivas[0]?.forma ?? ''} aoEscolher={(id) => mudar(0, { forma: id })} quatro />
                      {maisFormas && extras.length > 0 && (
                        <div className={estilos.mais}>
                          <Formas formas={extras} escolhida={efetivas[0]?.forma ?? ''} aoEscolher={(id) => mudar(0, { forma: id })} />
                        </div>
                      )}
                      {formaDe(efetivas[0])?.kind === 'CASH' && (
                        <>
                          <label className={`${estilos.campo} ${estilos.mais}`}>
                            Cliente deu (opcional)
                            <CampoDinheiro valor={efetivas[0].deu} aoMudar={(v) => mudar(0, { deu: v })} aria-label="Valor entregue pelo cliente" />
                          </label>
                          {troco(efetivas[0].valor, efetivas[0].deu, formaDe(efetivas[0])) > 0 && (
                            <div className={estilos.linha}><span>Troco</span><b>{reais(troco(efetivas[0].valor, efetivas[0].deu, formaDe(efetivas[0])))}</b></div>
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    efetivas.map((l, i) => {
                      const f = formaDe(l);
                      return (
                        <div className={estilos.parte} key={i}>
                          <div className={estilos.cabecaForma}>
                            <h3>Forma {i + 1}</h3>
                            {i > 0 && <button type="button" className={estilos.tirar} aria-label={`Tirar a forma ${i + 1}`} onClick={() => retirar(i)}>✕</button>}
                          </div>
                          <Formas formas={principais} escolhida={l.forma} aoEscolher={(id) => mudar(i, { forma: id })} quatro />
                          {extras.length > 0 && (
                            <div className={estilos.mais}>
                              <Formas formas={extras} escolhida={l.forma} aoEscolher={(id) => mudar(i, { forma: id })} />
                            </div>
                          )}
                          <label className={`${estilos.campo} ${estilos.mais}`}>
                            Valor
                            <CampoDinheiro
                              valor={l.valor}
                              aoMudar={(v) => mudar(i, { valor: v, manual: i === efetivas.length - 1 ? true : l.manual })}
                              aria-label={`Valor da forma ${i + 1}`}
                            />
                          </label>
                          {f?.kind === 'CASH' && (
                            <>
                              <label className={`${estilos.campo} ${estilos.mais}`}>
                                Cliente deu (opcional)
                                <CampoDinheiro valor={l.deu} aoMudar={(v) => mudar(i, { deu: v })} aria-label="Valor entregue pelo cliente" />
                              </label>
                              {troco(l.valor, l.deu, f) > 0 && <div className={estilos.linha}><span>Troco</span><b>{reais(troco(l.valor, l.deu, f))}</b></div>}
                            </>
                          )}
                        </div>
                      );
                    })
                  )}

                  {dividido && (
                    <p className={completo ? estilos.aviso : estilos.erro} role="status" style={{ marginTop: 10 }}>
                      {efetivas.some((l) => l.valor <= 0) ? 'Digite quanto vai em cada forma.' : falta > 0 ? `Falta ${reais(falta)} para fechar o total.` : falta < 0 ? `Passou ${reais(-falta)} do total.` : `Soma certa: ${reais(total)}.`}
                    </p>
                  )}

                  <div className={`${estilos.grade} ${estilos.mais}`} style={{ gridTemplateColumns: `repeat(${dividido || extras.length > 0 ? 3 : 2}, minmax(0, 1fr))` }}>
                    {dividido ? (
                      <>
                        {efetivas.length < MAX_FORMAS ? <button type="button" className={estilos.bt} onClick={adicionar}>+ Forma</button> : <button type="button" className={estilos.bt} disabled>Máximo</button>}
                        <button type="button" className={estilos.bt} onClick={voltarUma}>Uma só</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className={estilos.bt} onClick={adicionar}>Dividir</button>
                        {extras.length > 0 && (
                          <button type="button" className={`${estilos.bt} ${maisFormas || extras.some((f) => f.id === efetivas[0]?.forma) ? estilos.ligado : ''}`} onClick={() => setMaisFormas((v) => !v)}>Mais formas</button>
                        )}
                      </>
                    )}
                    <button type="button" className={`${estilos.bt} ${painel === 'desconto' || c.discount > 0 ? estilos.ligado : ''}`} onClick={() => { setDesconto(c.discount); setPainel(painel === 'desconto' ? '' : 'desconto'); }}>
                      Desconto
                    </button>
                  </div>

                  {c.client.hasPhone && (
                    <button type="button" className={`${estilos.bt} ${estilos.mais} ${reciboAuto ? estilos.ligado : ''}`} aria-pressed={reciboAuto} onClick={() => setReciboAuto((v) => !v)}>
                      {reciboAuto ? '✓ Recibo e link no WhatsApp ao receber' : 'Não enviar recibo no WhatsApp'}
                    </button>
                  )}

                  {painel === 'desconto' && (
                    <div className={estilos.mais}>
                      <label className={estilos.campo}>Desconto em R$<CampoDinheiro valor={desconto} aoMudar={setDesconto} aria-label="Valor do desconto" /></label>
                      <div className={`${estilos.grade} ${estilos.g2} ${estilos.mais}`}>
                        <button type="button" className={estilos.bt} onClick={() => setPainel('')}>Cancelar</button>
                        <button type="button" className={`${estilos.bt} ${estilos.ligado}`} disabled={ocupado} onClick={aplicarDesconto}>Aplicar</button>
                      </div>
                    </div>
                  )}
                </div>

                {efetivas.some((l) => formaDe(l) && !formaDe(l)!.entersCash) && (
                  <p className={estilos.aviso}>Assinatura e cortesia não entram como dinheiro no caixa. A comissão do profissional vale do mesmo jeito.</p>
                )}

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
          <button type="button" className={`${estilos.bt} ${estilos.primario}`} onClick={() => router.push(volta)}>{venda ? 'Voltar para pagamentos' : 'Voltar para a agenda'}</button>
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
