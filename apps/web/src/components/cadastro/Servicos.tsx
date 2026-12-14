'use client';

import { useCallback, useState } from 'react';
import { Foto } from '@/components/clientes/Clientes';
import base from '../clientes/Clientes.module.css';
import estilos from './cadastro.module.css';
import { alternar, chamar, Escolhas, Etiqueta, Gaveta, Pagina, SITUACOES, useAviso, useDados } from './comum';

interface Servico {
  id: string;
  name: string;
  duration: number;
  price: string | number;
  category: string | null;
  returnDays: number | null;
  isActive: boolean;
  professionals: { professionalId: string }[];
}

interface Membro {
  id: string;
  name: string;
  isActive: boolean;
  photo: string | null;
}

interface Ficha {
  id: string | null;
  nome: string;
  categoria: string;
  duracao: string;
  preco: string;
  retorno: string;
  quem: string[];
  ativo: boolean;
}

const CATEGORIAS = ['Cabelo', 'Barba', 'Combo', 'Sobrancelha', 'Unhas', 'Estética', 'Massagem', 'Outros'];

/** Ponto de partida para quem ainda não cadastrou nada: [nome, categoria, minutos, preço, retorno]. */
const MODELOS: Record<string, [string, string, number, number, number][]> = {
  BARBERSHOP: [
    ['Corte masculino', 'Cabelo', 30, 45, 20],
    ['Barba', 'Barba', 30, 35, 15],
    ['Corte + barba', 'Combo', 60, 70, 20],
    ['Sobrancelha', 'Sobrancelha', 15, 20, 20],
  ],
  SALON: [
    ['Corte feminino', 'Cabelo', 60, 80, 60],
    ['Escova', 'Cabelo', 45, 60, 15],
    ['Coloração', 'Cabelo', 120, 180, 45],
    ['Manicure', 'Unhas', 45, 35, 15],
  ],
};

const reais = (v: string | number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function tempo(minutos: number) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "1.234,50" e "45" viram número; vazio ou letra viram NaN. */
function numero(texto: string) {
  const t = texto.replace(/[R$\s]/g, '');
  if (!t) return NaN;
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
}

export function Servicos() {
  const buscar = useCallback(async () => {
    const [servicos, equipe, negocio] = await Promise.all([
      chamar<Servico[]>('/api/services?includeInactive=true'),
      chamar<Membro[]>('/api/team'),
      chamar<{ type: string }>('/api/business'),
    ]);
    return { servicos, equipe, tipo: negocio.type };
  }, []);
  const { dados, erro, setErro, carregar } = useDados(buscar);
  const [aviso, setAviso] = useAviso();
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [erroFicha, setErroFicha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const fechar = useCallback(() => setFicha(null), []);

  const servicos = dados?.servicos ?? [];
  const equipe = (dados?.equipe ?? []).filter((m) => m.isActive);
  const ativos = servicos.filter((s) => s.isActive);
  const media = ativos.length ? ativos.reduce((t, s) => t + Number(s.price), 0) / ativos.length : 0;
  const modelos = dados && !servicos.length ? MODELOS[dados.tipo] : undefined;
  const quemFaz = (s: Servico) => equipe.filter((m) => s.professionals.some((p) => p.professionalId === m.id));

  function abrir(s: Servico | null) {
    setErroFicha('');
    setFicha({
      id: s?.id ?? null,
      nome: s?.name ?? '',
      categoria: s?.category ?? '',
      duracao: s ? String(s.duration) : '',
      preco: s ? Number(s.price).toFixed(2).replace('.', ',') : '',
      retorno: s?.returnDays ? String(s.returnDays) : '',
      quem: s?.professionals.map((p) => p.professionalId) ?? [],
      ativo: s?.isActive ?? true,
    });
  }

  const mudar = (parte: Partial<Ficha>) => setFicha((f) => (f ? { ...f, ...parte } : f));

  async function salvar() {
    if (!ficha) return;
    const duracao = Number(ficha.duracao);
    const preco = numero(ficha.preco);
    const retorno = ficha.retorno.trim() ? Number(ficha.retorno) : null;
    if (ficha.nome.trim().length < 2) return setErroFicha('Escreva o nome do serviço.');
    if (!Number.isInteger(duracao) || duracao < 5 || duracao > 480) {
      return setErroFicha('A duração vai de 5 a 480 minutos.');
    }
    if (!(preco >= 0 && preco < 100000)) return setErroFicha('Confira o preço.');
    if (retorno !== null && (!Number.isInteger(retorno) || retorno < 1 || retorno > 365)) {
      return setErroFicha('O retorno vai de 1 a 365 dias.');
    }

    setOcupado(true);
    setErroFicha('');
    try {
      await chamar(ficha.id ? `/api/services/${ficha.id}` : '/api/services', {
        method: ficha.id ? 'PUT' : 'POST',
        body: JSON.stringify({
          name: ficha.nome.trim(),
          category: ficha.categoria || null,
          duration: duracao,
          price: preco,
          returnDays: retorno,
          professionalIds: ficha.quem,
          isActive: ficha.ativo,
        }),
      });
      setFicha(null);
      setAviso(ficha.id ? 'Serviço atualizado.' : 'Serviço cadastrado.');
      carregar();
    } catch (e) {
      setErroFicha((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function usarModelos() {
    if (!modelos || ocupado) return;
    setOcupado(true);
    try {
      for (const [name, category, duration, price, returnDays] of modelos) {
        await chamar('/api/services', {
          method: 'POST',
          body: JSON.stringify({
            name,
            category,
            duration,
            price,
            returnDays,
            professionalIds: equipe.map((m) => m.id),
          }),
        });
      }
      setAviso('Serviços criados. Ajuste os preços.');
      await carregar();
    } catch (e) {
      await carregar();
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const editar = (s: Servico) => (
    <button type="button" className={base.secundario} onClick={() => abrir(s)} aria-label={`Editar ${s.name}`}>
      Editar
    </button>
  );

  const categorias = ficha?.categoria && !CATEGORIAS.includes(ficha.categoria) ? [ficha.categoria, ...CATEGORIAS] : CATEGORIAS;

  return (
    <Pagina
      titulo="Serviços"
      novo="+ Novo serviço"
      aoCriar={() => abrir(null)}
      pronto={!!dados}
      numeros={[
        ['Serviços', servicos.length],
        ['Ativos', ativos.length],
        ['Preço médio', ativos.length ? `R$ ${Math.round(media)}` : '—'],
      ]}
      erro={erro}
      tentar={carregar}
      aviso={aviso}
    >
      {dados && !servicos.length && (
        <div className={estilos.modelos}>
          <p>Nenhum serviço ainda. Toque em “+ Novo serviço”.</p>
          {modelos && (
            <>
              <button type="button" className={base.secundario} onClick={usarModelos} disabled={ocupado}>
                {ocupado ? 'Criando…' : 'Começar com modelos prontos'}
              </button>
              <p>Cria {modelos.length} serviços com preços de exemplo para você ajustar.</p>
            </>
          )}
        </div>
      )}

      {!!servicos.length && (
        <>
          <ul className={base.cartoes}>
            {servicos.map((s) => (
              <li key={s.id}>
                <div className={estilos.linha}>
                  <div className={estilos.texto}>
                    <strong>{s.name}</strong>
                    <span>
                      {s.category ? `${s.category} · ` : ''}
                      {tempo(s.duration)} · {reais(s.price)}
                    </span>
                  </div>
                  <Etiqueta ativo={s.isActive} />
                </div>
                {editar(s)}
              </li>
            ))}
          </ul>
          <div className={base.tabela}>
            <table className={estilos.fixa}>
              <thead>
                <tr>
                  <th scope="col">Serviço</th>
                  <th scope="col">Duração</th>
                  <th scope="col">Preço</th>
                  <th scope="col">Quem faz</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {servicos.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">
                      <strong>{s.name}</strong>
                      {s.category && <span className={estilos.categoria}>{s.category}</span>}
                    </th>
                    <td>{tempo(s.duration)}</td>
                    <td className={estilos.preco}>{reais(s.price)}</td>
                    <td>
                      <div className={estilos.pilha}>
                        {quemFaz(s).slice(0, 3).map((m) => (
                          <span key={m.id} title={m.name}>
                            <Foto nome={m.name} foto={m.photo} />
                          </span>
                        ))}
                        {quemFaz(s).length > 3 && <span className={estilos.resto}>+{quemFaz(s).length - 3}</span>}
                        {!quemFaz(s).length && '—'}
                      </div>
                    </td>
                    <td>
                      <Etiqueta ativo={s.isActive} />
                    </td>
                    <td>{editar(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {ficha && (
        <Gaveta
          titulo={ficha.id ? 'Editar serviço' : 'Novo serviço'}
          erro={erroFicha}
          ocupado={ocupado}
          aoFechar={fechar}
          aoSalvar={salvar}
        >
          <label>
            Nome do serviço
            <input value={ficha.nome} maxLength={100} onChange={(e) => mudar({ nome: e.target.value })} placeholder="Ex.: Corte masculino" autoComplete="off" />
          </label>
          <div className={estilos.par}>
            <label>
              Categoria (opcional)
              <select value={ficha.categoria} onChange={(e) => mudar({ categoria: e.target.value })}>
                <option value="">Sem categoria</option>
                {categorias.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Retorno em dias (opcional)
              <input inputMode="numeric" value={ficha.retorno} maxLength={3} onChange={(e) => mudar({ retorno: e.target.value.replace(/\D/g, '') })} placeholder="20" autoComplete="off" />
            </label>
          </div>
          <div className={estilos.par}>
            <label>
              Duração (minutos)
              <input inputMode="numeric" value={ficha.duracao} maxLength={3} onChange={(e) => mudar({ duracao: e.target.value.replace(/\D/g, '') })} placeholder="30" autoComplete="off" />
            </label>
            <label>
              Preço (R$)
              <input inputMode="decimal" value={ficha.preco} maxLength={10} onChange={(e) => mudar({ preco: e.target.value })} placeholder="45,00" autoComplete="off" />
            </label>
          </div>
          <Escolhas
            titulo="Quem faz"
            opcoes={equipe.map((m) => ({ id: m.id, nome: m.name }))}
            marcadas={ficha.quem}
            aoTocar={(id) => mudar({ quem: alternar(ficha.quem, id) })}
            aoMarcarTodos={() => mudar({ quem: [...new Set([...ficha.quem, ...equipe.map((m) => m.id)])] })}
            vazio="Cadastre os colaboradores na tela Equipe."
          />
          <Escolhas
            titulo="Situação"
            opcoes={SITUACOES}
            marcadas={[ficha.ativo ? 'sim' : 'nao']}
            aoTocar={(id) => mudar({ ativo: id === 'sim' })}
          />
        </Gaveta>
      )}
    </Pagina>
  );
}
