'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Figtree } from 'next/font/google';
import estilos from './PainelGestor.module.css';

const figtree = Figtree({ subsets: ['latin'], weight: ['400', '600', '700'] });

const TIPOS: Record<string, string> = {
  BARBERSHOP: 'Barbearia',
  SALON: 'Salão',
  AESTHETICS: 'Estética',
  SPA: 'Spa',
  OTHER: 'Outro',
};

interface Dono {
  id: string;
  name: string;
  email: string | null;
  phone: string;
}

interface Estabelecimento {
  id: string;
  name: string;
  phone: string;
  type: string;
  status: string;
  users: Dono[];
}

interface Acesso {
  estabelecimento: string;
  dono: string;
  email: string;
  telefone: string;
  senha: string;
}

type Janela =
  | { tipo: 'novo' }
  | { tipo: 'senha'; acesso: Acesso }
  | { tipo: 'confirmar'; acao: 'senha' | 'bloquear' | 'liberar'; alvo: Estabelecimento }
  | null;

const VAZIO = { nome: '', tipo: 'BARBERSHOP', telefone: '', dono: '', celular: '', email: '' };

/** Deixa o telefone só com números e com o 55 na frente. */
function telefone(valor: string) {
  const numeros = valor.replace(/\D/g, '');
  return numeros.length === 10 || numeros.length === 11 ? `55${numeros}` : numeros;
}

function apelido(nome: string) {
  const base = nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base.length >= 2 ? base : 'estabelecimento';
}

function mensagemDeAcesso(a: Acesso) {
  return [
    `Olá, ${a.dono}!`,
    '',
    `O acesso de *${a.estabelecimento}* ao sistema está pronto.`,
    '',
    `Endereço: ${window.location.origin}`,
    '',
    `E-mail: ${a.email}`,
    '',
    `Senha provisória: ${a.senha}`,
    '',
    'No primeiro acesso você cria a sua própria senha.',
  ].join('\n');
}

export function PainelGestor() {
  const router = useRouter();
  const [lista, setLista] = useState<Estabelecimento[] | null>(null);
  const [busca, setBusca] = useState('');
  const [janela, setJanela] = useState<Janela>(null);
  const [form, setForm] = useState(VAZIO);
  const [erro, setErro] = useState('');
  const [erroLista, setErroLista] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const irParaEntrada = useCallback(() => {
    localStorage.removeItem('managerAccessToken');
    localStorage.removeItem('managerRefreshToken');
    router.replace('/gestor');
  }, [router]);

  const chamar = useCallback(
    async (caminho: string, corpo?: unknown) => {
      const token = localStorage.getItem('managerAccessToken');
      let resposta: Response;
      try {
        resposta = await fetch(`/api/${caminho}`, {
          method: corpo === undefined ? 'GET' : 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          body: corpo === undefined ? undefined : JSON.stringify(corpo),
          cache: 'no-store',
        });
      } catch {
        throw new Error('Sem conexão. Confira sua internet e tente de novo.');
      }
      // Sessão vencida ou senha ainda provisória: volta para a entrada.
      if (resposta.status === 401 || resposta.status === 403) {
        irParaEntrada();
        throw new Error('Sua sessão acabou. Entre de novo.');
      }
      const json = await resposta.json().catch(() => null);
      if (!resposta.ok || !json?.success) {
        throw new Error(json?.error?.message || json?.message || 'Não foi possível concluir. Tente de novo.');
      }
      return json.data;
    },
    [irParaEntrada],
  );

  const carregar = useCallback(async () => {
    setErroLista('');
    try {
      const todos: Estabelecimento[] = [];
      let pagina = 1;
      let paginas = 1;
      do {
        const r = await chamar(`manager/businesses?limit=100&page=${pagina}`);
        todos.push(...r.data);
        paginas = r.pagination.totalPages;
        pagina += 1;
      } while (pagina <= paginas);
      setLista(todos);
    } catch (e) {
      setErroLista(e instanceof Error ? e.message : 'Não foi possível carregar.');
    }
  }, [chamar]);

  useEffect(() => {
    if (!localStorage.getItem('managerAccessToken')) {
      router.replace('/gestor');
      return;
    }
    carregar();
  }, [carregar, router]);

  function abrir(j: Janela) {
    setErro('');
    setCopiado(false);
    setJanela(j);
  }

  async function executar(acao: () => Promise<void>) {
    setErro('');
    setEnviando(true);
    try {
      await acao();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  function cadastrar(e: React.FormEvent) {
    e.preventDefault();
    const tel = telefone(form.telefone);
    const cel = telefone(form.celular);
    if (tel.length < 12 || tel.length > 15) return setErro('Confira o telefone do estabelecimento, com DDD.');
    if (cel.length < 12 || cel.length > 15) return setErro('Confira o celular do dono, com DDD.');
    executar(async () => {
      const corpo = {
        name: form.nome.trim(),
        slug: apelido(form.nome),
        phone: tel,
        type: form.tipo,
        ownerName: form.dono.trim(),
        ownerPhone: cel,
        ownerEmail: form.email.trim(),
      };
      let criado;
      try {
        criado = await chamar('manager/businesses', corpo);
      } catch (e) {
        // Dois estabelecimentos com o mesmo nome: acrescenta o final do telefone.
        if (!(e instanceof Error) || !e.message.startsWith('Slug')) throw e;
        criado = await chamar('manager/businesses', { ...corpo, slug: `${corpo.slug}-${tel.slice(-6)}` });
      }
      abrir({
        tipo: 'senha',
        acesso: {
          estabelecimento: corpo.name,
          dono: corpo.ownerName,
          email: corpo.ownerEmail.toLowerCase(),
          telefone: cel,
          senha: criado.ownerProvisionalPassword,
        },
      });
      setForm(VAZIO);
      carregar();
    });
  }

  function confirmar(acao: 'senha' | 'bloquear' | 'liberar', alvo: Estabelecimento) {
    executar(async () => {
      if (acao === 'senha') {
        const dono = alvo.users[0];
        const r = await chamar(`manager/businesses/${alvo.id}/users/${dono.id}/provisional-password`, {});
        abrir({
          tipo: 'senha',
          acesso: {
            estabelecimento: alvo.name,
            dono: dono.name,
            email: dono.email ?? '',
            telefone: dono.phone,
            senha: r.provisionalPassword,
          },
        });
        return;
      }
      await chamar(`manager/businesses/${alvo.id}/${acao === 'bloquear' ? 'block' : 'unblock'}`, {});
      await carregar();
      setJanela(null);
    });
  }

  async function copiar(a: Acesso) {
    try {
      await navigator.clipboard.writeText(mensagemDeAcesso(a));
      setCopiado(true);
    } catch {
      setErro('Não consegui copiar. Selecione a senha e copie.');
    }
  }

  async function sair() {
    await chamar('auth/manager/logout', {}).catch(() => {});
    irParaEntrada();
  }

  const todos = lista ?? [];
  const bloqueados = todos.filter((e) => e.status === 'BLOCKED').length;
  const ativos = todos.filter((e) => e.status === 'ACTIVE').length;
  const termo = busca.trim().toLowerCase();
  const numeros = termo.replace(/\D/g, '');
  const visiveis = todos.filter(
    (e) =>
      !termo ||
      `${e.name} ${e.users[0]?.name ?? ''}`.toLowerCase().includes(termo) ||
      (numeros.length > 2 && e.phone.includes(numeros)),
  );

  const campo = (
    chave: keyof typeof VAZIO,
    rotulo: string,
    dica: string,
    tipo = 'text',
  ) => (
    <div className={estilos.grupo}>
      <label htmlFor={chave}>{rotulo}</label>
      <input
        id={chave}
        type={tipo}
        value={form[chave]}
        onChange={(e) => setForm({ ...form, [chave]: e.target.value })}
        placeholder={dica}
        minLength={tipo === 'text' ? 2 : undefined}
        maxLength={100}
        autoComplete="off"
        required
      />
    </div>
  );

  const acoes = (e: Estabelecimento) => (
    <div className={estilos.acoes}>
      <button type="button" className={estilos.secundario} disabled={!e.users[0]} onClick={() => abrir({ tipo: 'confirmar', acao: 'senha', alvo: e })}>
        Nova senha
      </button>
      <button
        type="button"
        className={estilos.secundario}
        onClick={() => abrir({ tipo: 'confirmar', acao: e.status === 'BLOCKED' ? 'liberar' : 'bloquear', alvo: e })}
      >
        {e.status === 'BLOCKED' ? 'Liberar' : 'Bloquear'}
      </button>
    </div>
  );

  const situacao = (e: Estabelecimento) => (
    <span className={`${estilos.etiqueta} ${e.status === 'ACTIVE' ? estilos.ativo : estilos.bloqueado}`}>
      {e.status === 'ACTIVE' ? 'Ativo' : e.status === 'BLOCKED' ? 'Bloqueado' : 'Inativo'}
    </span>
  );

  return (
    <div className={`${estilos.pagina} ${figtree.className}`}>
      <header className={estilos.topo}>
        <img src="/auth/logo.png" alt="HS Barber" />
        <div>
          <span>Gestor</span>
          <button type="button" className={estilos.secundario} onClick={sair}>Sair</button>
        </div>
      </header>

      <main className={estilos.conteudo}>
        <div className={estilos.titulo}>
          <h1>Estabelecimentos</h1>
          <button type="button" className={estilos.primario} onClick={() => abrir({ tipo: 'novo' })}>+ Novo estabelecimento</button>
        </div>

        <div className={estilos.numeros}>
          <div><strong>{lista ? todos.length : '–'}</strong><span>Cadastrados</span></div>
          <div><strong className={estilos.verde}>{lista ? ativos : '–'}</strong><span>Ativos</span></div>
          <div><strong className={estilos.vermelho}>{lista ? bloqueados : '–'}</strong><span>Bloqueados</span></div>
        </div>

        <input
          type="search"
          className={estilos.busca}
          aria-label="Buscar estabelecimento"
          placeholder="Buscar por nome, dono ou telefone"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />

        {erroLista && (
          <p className={estilos.erro} role="alert">
            {erroLista} <button type="button" className={estilos.link} onClick={carregar}>Tentar de novo</button>
          </p>
        )}
        {!lista && !erroLista && <p className={estilos.vazio}>Carregando...</p>}
        {lista && visiveis.length === 0 && (
          <p className={estilos.vazio}>{todos.length ? 'Nada encontrado com essa busca.' : 'Nenhum estabelecimento ainda. Cadastre o primeiro.'}</p>
        )}

        {visiveis.length > 0 && (
          <>
            <div className={estilos.tabela}>
              <table>
                <thead>
                  <tr><th>Estabelecimento</th><th>Dono</th><th>Situação</th><th>Ações</th></tr>
                </thead>
                <tbody>
                  {visiveis.map((e) => (
                    <tr key={e.id}>
                      <td><strong>{e.name}</strong><small>{TIPOS[e.type] ?? e.type}</small></td>
                      <td>{e.users[0]?.name ?? '—'}<small>{e.users[0]?.email ?? ''}</small></td>
                      <td>{situacao(e)}</td>
                      <td>{acoes(e)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={estilos.cartoes}>
              {visiveis.map((e) => (
                <article key={e.id}>
                  <div>
                    <div>
                      <strong>{e.name}</strong>
                      <small>{TIPOS[e.type] ?? e.type} · {e.users[0]?.name ?? '—'}</small>
                    </div>
                    {situacao(e)}
                  </div>
                  {acoes(e)}
                </article>
              ))}
            </div>
          </>
        )}
      </main>

      {janela && (
        <div className={`${estilos.fundo} ${janela.tipo === 'novo' ? estilos.lateral : ''}`}>
          {janela.tipo === 'novo' && (
            <form className={estilos.gaveta} onSubmit={cadastrar} role="dialog" aria-modal="true" aria-label="Novo estabelecimento">
              <h2>Novo estabelecimento</h2>
              <h3>O estabelecimento</h3>
              {campo('nome', 'Nome', 'Nome do estabelecimento')}
              <div className={estilos.grupo}>
                <label htmlFor="tipo">Tipo</label>
                <select id="tipo" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                  {Object.entries(TIPOS).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
                </select>
              </div>
              {campo('telefone', 'Telefone / WhatsApp', '(11) 90000-0000', 'tel')}
              <h3>O dono</h3>
              {campo('dono', 'Nome', 'Nome do dono')}
              {campo('celular', 'Celular', '(11) 90000-0000', 'tel')}
              {campo('email', 'E-mail para entrar', 'dono@email.com', 'email')}
              {erro && <p className={estilos.erro} role="alert">{erro}</p>}
              <div className={estilos.dupla}>
                <button type="button" className={estilos.secundario} onClick={() => setJanela(null)}>Cancelar</button>
                <button type="submit" className={estilos.primario} disabled={enviando}>{enviando ? 'Salvando...' : 'Cadastrar'}</button>
              </div>
            </form>
          )}

          {janela.tipo === 'senha' && (
            <div className={estilos.caixa} role="dialog" aria-modal="true" aria-label="Senha provisória criada">
              <h2>Senha provisória criada</h2>
              <p>{janela.acesso.estabelecimento}. Envie agora: ela não aparece de novo.</p>
              <div className={estilos.senha}>{janela.acesso.senha}</div>
              <a
                className={estilos.primario}
                href={`https://wa.me/${telefone(janela.acesso.telefone)}?text=${encodeURIComponent(mensagemDeAcesso(janela.acesso))}`}
                target="_blank"
                rel="noreferrer"
              >
                Enviar pelo WhatsApp
              </a>
              <button type="button" className={estilos.secundario} onClick={() => copiar(janela.acesso)}>{copiado ? 'Copiado' : 'Copiar mensagem'}</button>
              <button type="button" className={estilos.secundario} onClick={() => setJanela(null)}>Concluir</button>
              {erro && <p className={estilos.erro} role="alert">{erro}</p>}
            </div>
          )}

          {janela.tipo === 'confirmar' && (
            <div className={estilos.caixa} role="dialog" aria-modal="true" aria-label="Confirmar">
              <h2>
                {janela.acao === 'senha' ? 'Gerar nova senha?' : janela.acao === 'bloquear' ? 'Bloquear o acesso?' : 'Liberar o acesso?'}
              </h2>
              <p>
                {janela.acao === 'senha' && `A senha atual do dono de ${janela.alvo.name} deixa de funcionar.`}
                {janela.acao === 'bloquear' && `Ninguém de ${janela.alvo.name} conseguirá entrar até você liberar.`}
                {janela.acao === 'liberar' && `${janela.alvo.name} volta a entrar normalmente.`}
              </p>
              {erro && <p className={estilos.erro} role="alert">{erro}</p>}
              <div className={estilos.dupla}>
                <button type="button" className={estilos.secundario} onClick={() => setJanela(null)}>Cancelar</button>
                <button type="button" className={estilos.primario} disabled={enviando} onClick={() => confirmar(janela.acao, janela.alvo)}>
                  {enviando ? 'Aguarde...' : 'Confirmar'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
