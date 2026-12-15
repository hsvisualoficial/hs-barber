'use client';

import { useCallback, useState } from 'react';
import { CampoDinheiro } from '@/components/CampoDinheiro';
import base from '../clientes/Clientes.module.css';
import estilos from './cadastro.module.css';
import { chamarComSessao } from '@/lib/sessao';
import { Foto, reduzirFoto } from '../clientes/Clientes';
import { Escolhas, Gaveta, LinhaFoto, Pagina, SITUACOES, useAviso, useDados } from './comum';

/** O estoque responde direto (sem o envelope das outras telas); aqui os dois jeitos de erro viram texto. */
async function chamar<T = unknown>(url: string, opcoes: RequestInit = {}): Promise<T> {
  const resposta = await chamarComSessao('usuario', url, { ...opcoes, headers: { 'Content-Type': 'application/json' } }).catch(() => {
    throw new Error('Sem conexão. Verifique a internet e tente de novo.');
  });
  if (resposta.status === 401) {
    window.location.href = '/';
    throw new Error('Entre novamente.');
  }
  const json = await resposta.json().catch(() => null);
  if (resposta.status === 429) throw new Error('Muitos acessos seguidos. Espere um minuto e tente de novo.');
  if (!resposta.ok) {
    const e = json?.error;
    throw new Error((typeof e === 'string' ? e : e?.message) || 'Não deu certo. Tente de novo.');
  }
  return json as T;
}

type Tipo = 'RESALE' | 'INTERNAL_USE' | 'BOTH';

interface Produto {
  id: string;
  name: string;
  brand: string | null;
  category: Tipo;
  costPrice: string | number;
  salePrice: string | number | null;
  commissionRate: string | number | null;
  currentStock: string | number;
  minStock: string | number;
  unit: string;
  imageUrl?: string | null;
  isActive: boolean;
}

interface Movimento {
  id: string;
  type: string;
  quantity: string | number;
  newStock: string | number;
  notes: string | null;
  createdAt: string;
  user?: { name: string } | null;
}

interface Ficha {
  id: string | null;
  nome: string;
  marca: string;
  tipo: Tipo;
  custo: number;
  venda: number;
  comissao: string;
  unidade: string;
  minimo: string;
  inicial: string;
  foto: string | null;
  ativo: boolean;
}

interface Mov {
  produto: Produto;
  tipo: 'entrada' | 'saida' | 'contagem';
  quantidade: string;
  custo: number;
  nota: string;
  historico: Movimento[] | null;
}

const TIPOS = [
  { id: 'RESALE', nome: 'Revenda' },
  { id: 'INTERNAL_USE', nome: 'Uso interno' },
  { id: 'BOTH', nome: 'Os dois' },
];
const NOME_TIPO: Record<string, string> = { RESALE: 'Revenda', INTERNAL_USE: 'Uso interno', BOTH: 'Revenda e uso' };
const UNIDADES = ['un', 'ml', 'g', 'kg', 'l'];
const MOVIMENTOS: Record<string, string> = {
  PURCHASE: 'Entrada',
  SALE: 'Venda',
  SERVICE_USE: 'Uso no serviço',
  ADJUSTMENT: 'Ajuste',
  RETURN: 'Devolução',
  LOSS: 'Saída',
  EXPIRED: 'Vencido',
};

const reais = (v: string | number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = (v: string | number) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const lerNumero = (t: string) => Number(t.trim().replace(/\./g, '').replace(',', '.'));
const soNumero = (t: string) => t.replace(/[^\d,]/g, '').replace(/,(?=.*,)/g, '').slice(0, 10);

function situacao(p: Produto): 'zerado' | 'acabando' | 'ok' {
  const atual = Number(p.currentStock);
  if (atual <= 0) return 'zerado';
  return atual <= Number(p.minStock) ? 'acabando' : 'ok';
}

function Estado({ p }: { p: Produto }) {
  const s = situacao(p);
  const classe = s === 'zerado' ? estilos.estZero : s === 'acabando' ? estilos.estAcaba : estilos.estOk;
  return <span className={classe}>{s === 'zerado' ? 'Zerado' : s === 'acabando' ? 'Acabando' : 'Em dia'}</span>;
}

export function Estoque() {
  const buscar = useCallback(() => chamar<Produto[]>('/api/inventory/products'), []);
  const { dados, erro, carregar } = useDados(buscar);
  const [aviso, setAviso] = useAviso();
  const [filtro, setFiltro] = useState<'' | 'RESALE' | 'ACABANDO'>('');
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [mov, setMov] = useState<Mov | null>(null);
  const [erroGaveta, setErroGaveta] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const fechar = useCallback(() => {
    setFicha(null);
    setMov(null);
  }, []);

  const produtos = dados ?? [];
  const ativos = produtos.filter((p) => p.isActive);
  const acabando = ativos.filter((p) => situacao(p) === 'acabando').length;
  const zerados = ativos.filter((p) => situacao(p) === 'zerado').length;
  const valor = ativos.reduce((t, p) => t + Math.max(0, Number(p.currentStock)) * Number(p.costPrice), 0);
  const visiveis = produtos.filter((p) =>
    filtro === 'RESALE' ? p.category !== 'INTERNAL_USE' : filtro === 'ACABANDO' ? p.isActive && situacao(p) !== 'ok' : true,
  );

  const abrir = (p: Produto | null) => {
    setErroGaveta('');
    setMov(null);
    setFicha({
      id: p?.id ?? null,
      nome: p?.name ?? '',
      marca: p?.brand ?? '',
      tipo: p?.category ?? 'RESALE',
      custo: p ? Number(p.costPrice) : 0,
      venda: p?.salePrice ? Number(p.salePrice) : 0,
      comissao: p?.commissionRate != null ? String(Number(p.commissionRate)).replace('.', ',') : '',
      unidade: p?.unit ?? 'un',
      minimo: p ? String(Number(p.minStock)).replace('.', ',') : '',
      inicial: '',
      foto: p?.imageUrl ?? null,
      ativo: p?.isActive ?? true,
    });
  };

  const movimentar = async (p: Produto) => {
    setErroGaveta('');
    setFicha(null);
    setMov({ produto: p, tipo: 'entrada', quantidade: '', custo: Number(p.costPrice), nota: '', historico: null });
    try {
      const h = await chamar<Movimento[]>(`/api/inventory/movements?productId=${p.id}&limit=8`);
      setMov((m) => (m && m.produto.id === p.id ? { ...m, historico: h } : m));
    } catch {
      setMov((m) => (m ? { ...m, historico: [] } : m));
    }
  };

  // Ícone pequeno: mesmo que a imagem seja enorme, vira um quadradinho leve (112 px).
  async function escolherFoto(arquivo: File) {
    try {
      mudar({ foto: await reduzirFoto(arquivo, 112, 0.72) });
    } catch {
      setErroGaveta('Não consegui ler essa imagem. Tente outra.');
    }
  }

  const mudar = (parte: Partial<Ficha>) => setFicha((f) => (f ? { ...f, ...parte } : f));
  const mudarMov = (parte: Partial<Mov>) => setMov((m) => (m ? { ...m, ...parte } : m));

  async function salvar() {
    if (!ficha) return;
    const revenda = ficha.tipo !== 'INTERNAL_USE';
    const comissao = ficha.comissao.trim() ? lerNumero(ficha.comissao) : null;
    const minimo = ficha.minimo.trim() ? lerNumero(ficha.minimo) : 0;
    const inicial = ficha.inicial.trim() ? lerNumero(ficha.inicial) : 0;
    if (ficha.nome.trim().length < 2) return setErroGaveta('Escreva o nome do produto.');
    if (revenda && !(ficha.venda > 0)) return setErroGaveta('Para vender, informe o preço de venda.');
    if (comissao !== null && !(comissao >= 0 && comissao <= 100)) return setErroGaveta('A comissão vai de 0 a 100%.');
    if (![minimo, inicial].every((n) => Number.isFinite(n) && n >= 0)) return setErroGaveta('Confira as quantidades.');
    setOcupado(true);
    setErroGaveta('');
    try {
      await chamar(ficha.id ? `/api/inventory/products/${ficha.id}` : '/api/inventory/products', {
        method: ficha.id ? 'PUT' : 'POST',
        body: JSON.stringify({
          name: ficha.nome.trim(),
          brand: ficha.marca.trim() || null,
          category: ficha.tipo,
          costPrice: ficha.custo,
          salePrice: revenda ? ficha.venda : null,
          commissionRate: revenda ? comissao : null,
          unit: ficha.unidade,
          imageUrl: ficha.foto,
          minStock: minimo,
          ...(!ficha.id && { initialStock: inicial }),
          ...(ficha.id && { isActive: ficha.ativo }),
        }),
      });
      setFicha(null);
      setAviso(ficha.id ? 'Produto atualizado.' : 'Produto cadastrado.');
      carregar();
    } catch (e) {
      setErroGaveta((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function registrar() {
    if (!mov) return;
    const qtd = lerNumero(mov.quantidade || '');
    const atual = Number(mov.produto.currentStock);
    if (!Number.isFinite(qtd) || qtd < 0 || (mov.tipo !== 'contagem' && qtd === 0)) return setErroGaveta('Informe a quantidade.');
    let type = 'PURCHASE';
    let quantity = qtd;
    if (mov.tipo === 'saida') {
      type = 'LOSS';
      if (qtd > atual) return setErroGaveta('Não há essa quantidade no estoque.');
    }
    if (mov.tipo === 'contagem') {
      type = 'ADJUSTMENT';
      quantity = Math.round((qtd - atual) * 1000) / 1000;
      if (quantity === 0) return setErroGaveta('A contagem é igual ao estoque atual.');
    }
    setOcupado(true);
    setErroGaveta('');
    try {
      await chamar(`/api/inventory/products/${mov.produto.id}/movement`, {
        method: 'POST',
        body: JSON.stringify({
          type,
          quantity,
          notes: mov.nota.trim() || undefined,
          ...(mov.tipo === 'entrada' && mov.custo > 0 && { unitCost: mov.custo }),
        }),
      });
      setMov(null);
      setAviso('Estoque atualizado.');
      carregar();
    } catch (e) {
      setErroGaveta((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }


  const botoes = (p: Produto) => (
    <div className={estilos.duplaBt}>
      <button type="button" className={base.secundario} onClick={() => movimentar(p)} aria-label={`Movimentar ${p.name}`}>
        Movimentar
      </button>
      <button type="button" className={base.secundario} onClick={() => abrir(p)} aria-label={`Editar ${p.name}`}>
        Editar
      </button>
    </div>
  );

  const revenda = ficha ? ficha.tipo !== 'INTERNAL_USE' : false;

  return (
    <Pagina
      titulo="Estoque"
      novo="+ Novo produto"
      aoCriar={() => abrir(null)}
      pronto={!!dados}
      numeros={[
        ['Produtos', ativos.length],
        ['Acabando', acabando],
        ['Zerados', zerados],
      ]}
      erro={erro}
      tentar={carregar}
      aviso={aviso}
    >
      {dados && !produtos.length && (
        <div className={estilos.modelos}>
          <p>Nenhum produto ainda. Toque em “+ Novo produto”.</p>
        </div>
      )}

      {!!produtos.length && (
        <>
          <div className={estilos.filtros} role="group" aria-label="Filtrar produtos">
            {([['', 'Todos'], ['RESALE', 'Revenda'], ['ACABANDO', 'Acabando']] as const).map(([id, nome]) => (
              <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
                {nome}
              </button>
            ))}
          </div>
          <p className={estilos.dica}>Valor em estoque, ao preço de custo: <b>{reais(valor)}</b></p>
          {!visiveis.length && <p className={base.vazio}>Nenhum produto neste filtro.</p>}
          <ul className={base.cartoes}>
            {visiveis.map((p) => (
              <li key={p.id}>
                <div className={estilos.linha}>
                  <Foto nome={p.name} foto={p.imageUrl} />
                  <div className={`${estilos.texto} ${estilos.cresce}`}>
                    <strong>{p.name}</strong>
                    <span>
                      {p.category === 'BOTH' ? 'Os dois' : NOME_TIPO[p.category]}
                      {p.salePrice ? ` · ${reais(p.salePrice)}` : ''}
                    </span>
                    <span>
                      {numero(p.currentStock)} {p.unit} em estoque
                    </span>
                  </div>
                  {p.isActive ? <Estado p={p} /> : <span className={estilos.inativo}>Inativo</span>}
                </div>
                {botoes(p)}
              </li>
            ))}
          </ul>
          <div className={base.tabela}>
            <table className={estilos.fixaEst}>
              <thead>
                <tr>
                  <th scope="col">Produto</th>
                  <th scope="col">Estoque</th>
                  <th scope="col">Custo</th>
                  <th scope="col">Venda</th>
                  <th scope="col">Comissão</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">
                      <div className={estilos.produtoLinha}>
                        <Foto nome={p.name} foto={p.imageUrl} />
                        <div className={estilos.texto}>
                          <strong>{p.name}</strong>
                          <span className={estilos.categoria}>
                            {NOME_TIPO[p.category]}
                            {p.brand ? ` · ${p.brand}` : ''}
                          </span>
                        </div>
                      </div>
                    </th>
                    <td>
                      {numero(p.currentStock)} {p.unit}
                    </td>
                    <td>{reais(p.costPrice)}</td>
                    <td className={estilos.preco}>{p.salePrice ? reais(p.salePrice) : '—'}</td>
                    <td>{p.salePrice && p.commissionRate != null ? `${numero(p.commissionRate)}%` : '—'}</td>
                    <td>{p.isActive ? <Estado p={p} /> : <span className={estilos.inativo}>Inativo</span>}</td>
                    <td>{botoes(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {ficha && (
        <Gaveta titulo={ficha.id ? 'Editar produto' : 'Novo produto'} erro={erroGaveta} ocupado={ocupado} aoFechar={fechar} aoSalvar={salvar}>
          <LinhaFoto
            amostra={<Foto nome={ficha.nome} foto={ficha.foto} grande />}
            temFoto={!!ficha.foto}
            aoEscolher={escolherFoto}
            aoRemover={() => mudar({ foto: null })}
          />
          <label>
            Nome do produto
            <input value={ficha.nome} maxLength={100} onChange={(e) => mudar({ nome: e.target.value })} placeholder="Ex.: Pomada modeladora" autoComplete="off" />
          </label>
          <label>
            Marca (opcional)
            <input value={ficha.marca} maxLength={60} onChange={(e) => mudar({ marca: e.target.value })} autoComplete="off" />
          </label>
          <Escolhas titulo="Tipo" colunas={3} opcoes={TIPOS} marcadas={[ficha.tipo]} aoTocar={(id) => mudar({ tipo: id as Tipo })} />
          <div className={estilos.par}>
            <label>
              Custo (R$)
              <CampoDinheiro valor={ficha.custo} aoMudar={(v) => mudar({ custo: v })} aria-label="Preço de custo" />
            </label>
            {revenda && (
              <label>
                Venda (R$)
                <CampoDinheiro valor={ficha.venda} aoMudar={(v) => mudar({ venda: v })} aria-label="Preço de venda" />
              </label>
            )}
          </div>
          {revenda && (
            <label>
              Comissão de quem vender (%)
              <input inputMode="decimal" value={ficha.comissao} onChange={(e) => mudar({ comissao: soNumero(e.target.value) })} placeholder="0" autoComplete="off" />
            </label>
          )}
          <div className={estilos.par}>
            <label>
              Unidade
              <select className={estilos.gavetaSelect} value={ficha.unidade} onChange={(e) => mudar({ unidade: e.target.value })}>
                {UNIDADES.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
            <label>
              Avisar quando chegar em
              <input inputMode="decimal" value={ficha.minimo} onChange={(e) => mudar({ minimo: soNumero(e.target.value) })} placeholder="0" autoComplete="off" />
            </label>
          </div>
          {!ficha.id && (
            <label>
              Quanto tem agora (estoque inicial)
              <input inputMode="decimal" value={ficha.inicial} onChange={(e) => mudar({ inicial: soNumero(e.target.value) })} placeholder="0" autoComplete="off" />
            </label>
          )}
          {ficha.id && (
            <Escolhas titulo="Situação" opcoes={SITUACOES} marcadas={[ficha.ativo ? 'sim' : 'nao']} aoTocar={(id) => mudar({ ativo: id === 'sim' })} />
          )}
        </Gaveta>
      )}

      {mov && (
        <Gaveta titulo={mov.produto.name} erro={erroGaveta} ocupado={ocupado} aoFechar={fechar} aoSalvar={registrar} salvar="Registrar">
          <p className={estilos.saldo}>
            Agora: <b>{numero(mov.produto.currentStock)} {mov.produto.unit}</b>
          </p>
          <Escolhas
            titulo="O que aconteceu?"
            colunas={3}
            opcoes={[
              { id: 'entrada', nome: 'Entrada' },
              { id: 'saida', nome: 'Saída' },
              { id: 'contagem', nome: 'Contagem' },
            ]}
            marcadas={[mov.tipo]}
            aoTocar={(id) => mudarMov({ tipo: id as Mov['tipo'], quantidade: '' })}
          />
          <p className={estilos.dica}>
            {mov.tipo === 'entrada' && 'Chegou produto: compra ou devolução de cliente.'}
            {mov.tipo === 'saida' && 'Saiu sem venda: perda, quebra, vencimento ou uso interno.'}
            {mov.tipo === 'contagem' && 'Contou na prateleira? Informe quanto tem e o sistema acerta.'}
          </p>
          <div className={estilos.par}>
            <label>
              {mov.tipo === 'contagem' ? 'Quanto tem agora?' : 'Quantidade'}
              <input inputMode="decimal" value={mov.quantidade} onChange={(e) => mudarMov({ quantidade: soNumero(e.target.value) })} placeholder="0" autoComplete="off" />
            </label>
            {mov.tipo === 'entrada' && (
              <label>
                Custo de cada (R$)
                <CampoDinheiro valor={mov.custo} aoMudar={(v) => mudarMov({ custo: v })} aria-label="Custo de cada unidade" />
              </label>
            )}
          </div>
          <label>
            Observação (opcional)
            <input value={mov.nota} maxLength={120} onChange={(e) => mudarMov({ nota: e.target.value })} placeholder="Ex.: compra no fornecedor" autoComplete="off" />
          </label>
          <div className={estilos.historico}>
            <h3>Últimas movimentações</h3>
            {mov.historico === null && <p>Carregando…</p>}
            {mov.historico?.length === 0 && <p>Nada registrado ainda.</p>}
            <ul>
              {mov.historico?.map((h) => (
                <li key={h.id}>
                  <span>
                    {new Date(h.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · {MOVIMENTOS[h.type] ?? h.type}
                  </span>
                  <b>
                    {Number(h.quantity) > 0 ? '+' : ''}
                    {numero(h.quantity)}
                  </b>
                </li>
              ))}
            </ul>
          </div>
        </Gaveta>
      )}
    </Pagina>
  );
}
