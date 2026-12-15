'use client';

import { buscarCep } from '@/lib/consultas';
import { cep as formatarCep, cpfValido, documento, telefone as formatarTelefone } from '@/lib/formatos';
import { Escolhas, LinhaFoto } from '@/components/cadastro/comum';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { chamarComSessao } from '@/lib/sessao';
import { exportData, ExportFormat, prepareClientExport } from '@/lib/export';
import estilos from './Clientes.module.css';

interface Cliente {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  birthDate: string | null;
  notes: string | null;
  totalAppointments: number;
  totalSpent: string | number;
  lastVisitAt: string | null;
  photo?: { data: string } | null;
  cpf: string | null;
  instagram: string | null;
  address: Partial<Endereco> | null;
  blocked: boolean;
  blockReason: string | null;
}

interface Endereco {
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

const SEM_ENDERECO: Endereco = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

interface Resumo {
  total: number;
  birthdaysThisMonth: number;
  inactive30: number;
}

interface Ficha {
  id: string | null;
  nome: string;
  telefone: string;
  telefoneOriginal: string;
  email: string;
  nascimento: string;
  obs: string;
  foto: string | null;
  fotoMudou: boolean;
  cpf: string;
  instagram: string;
  endereco: Endereco;
  bloqueado: boolean;
  motivo: string;
}

const POR_PAGINA = 100;

async function chamar(caminho: string, opcoes: RequestInit = {}) {
  const resposta = await chamarComSessao('usuario', `/api/clients${caminho}`, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json' },
  }).catch(() => {
    throw new Error('Sem conexão. Verifique a internet e tente de novo.');
  });
  if (resposta.status === 401) {
    window.location.href = '/';
    throw new Error('Entre novamente.');
  }
  const json = await resposta.json().catch(() => null);
  if (resposta.status === 429) throw new Error('Muitos acessos seguidos. Espere um minuto e tente de novo.');
  if (!resposta.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Não deu certo. Tente de novo.');
  }
  return json;
}

export const digitos = (v: string) => v.replace(/\D/g, '');

/** Sem o 55 do país, que o WhatsApp costuma gravar. */
function local(telefone: string) {
  const d = digitos(telefone);
  return d.length > 11 && d.startsWith('55') ? d.slice(2) : d;
}

export function mostrarTelefone(telefone: string) {
  const d = local(telefone);
  if (d.length < 10) return telefone;
  return `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}`;
}

export function linkWhatsApp(telefone: string) {
  const d = digitos(telefone);
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}

const data = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—';

export const iniciais = (nome: string) => {
  // "Carlos (barba)" vira "C", não "C(".
  const p = nome.trim().split(/\s+/).filter((palavra) => /^\p{L}/u.test(palavra));
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};

function mascaraData(v: string) {
  const d = digitos(v).slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}

/** null = vazio; undefined = data que não existe. */
function paraIso(v: string): string | null | undefined {
  if (!v.trim()) return null;
  const m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return undefined;
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], 12));
  if (d.getUTCDate() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d > new Date() || +m[3] < 1900) return undefined;
  return d.toISOString();
}

/** Corta em quadrado e reduz, para a foto de celular ficar leve. */
export async function reduzirFoto(arquivo: File, tamanho = 256, qualidade = 0.82): Promise<string> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const tela = document.createElement('canvas');
    tela.width = tela.height = tamanho;
    const ctx = tela.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, tamanho, tamanho);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, tamanho, tamanho);
    return tela.toDataURL('image/jpeg', qualidade);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Foto({ nome, foto, grande }: { nome: string; foto?: string | null; grande?: boolean }) {
  const classe = grande ? `${estilos.foto} ${estilos.grande}` : estilos.foto;
  // eslint-disable-next-line @next/next/no-img-element
  return foto ? <img className={classe} src={foto} alt="" /> : <span className={classe} aria-hidden="true">{iniciais(nome) || '?'}</span>;
}

export function Clientes() {
  const [lista, setLista] = useState<Cliente[] | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const [paginas, setPaginas] = useState(1);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erroFicha, setErroFicha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [menuExportar, setMenuExportar] = useState(false);
  const pedido = useRef(0);
  const [aba, setAba] = useState<'dados' | 'endereco'>('dados');
  const [notaCep, setNotaCep] = useState('');
  const ultimoCep = useRef('');

  const buscar = useCallback(
    (p: number) => chamar(`?page=${p}&limit=${POR_PAGINA}&search=${encodeURIComponent(busca.trim())}`),
    [busca]
  );

  const carregar = useCallback(async () => {
    const atual = ++pedido.current;
    setErro('');
    try {
      const json = await buscar(1);
      if (atual !== pedido.current) return;
      setLista(json.data);
      setPagina(1);
      setPaginas(json.pagination.pages);
    } catch (e) {
      if (atual === pedido.current) setErro((e as Error).message);
    }
  }, [buscar]);

  const carregarResumo = useCallback(() => {
    chamar('/summary').then((j) => setResumo(j.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const espera = setTimeout(carregar, busca ? 400 : 0);
    return () => clearTimeout(espera);
  }, [carregar, busca]);

  useEffect(carregarResumo, [carregarResumo]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(''), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  const aberta = ficha !== null;
  useEffect(() => {
    if (!aberta) return;
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setFicha(null);
    document.addEventListener('keydown', tecla);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = '';
    };
  }, [aberta]);

  async function mais() {
    const atual = pedido.current;
    setOcupado(true);
    try {
      const json = await buscar(pagina + 1);
      if (atual !== pedido.current) return;
      setLista((l) => [...(l ?? []), ...json.data]);
      setPagina(pagina + 1);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  function abrir(c: Cliente | null) {
    setErroFicha('');
    setExcluindo(false);
    setAba('dados');
    setNotaCep('');
    ultimoCep.current = '';
    const telefone = c ? mostrarTelefone(c.phone) : '';
    setFicha({
      id: c?.id ?? null,
      nome: c?.name ?? '',
      telefone,
      telefoneOriginal: telefone,
      email: c?.email ?? '',
      nascimento: c?.birthDate ? new Date(c.birthDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '',
      obs: c?.notes ?? '',
      foto: c?.photo?.data ?? null,
      fotoMudou: false,
      cpf: documento(c?.cpf ?? ''),
      instagram: c?.instagram ?? '',
      endereco: { ...SEM_ENDERECO, ...c?.address },
      bloqueado: c?.blocked ?? false,
      motivo: c?.blockReason ?? '',
    });
  }

  const mudar = (campo: keyof Ficha, valor: string | boolean | null) =>
    setFicha((f) => (f ? { ...f, [campo]: valor } : f));

  const mudarEndereco = (parte: Partial<Endereco>) =>
    setFicha((f) => (f ? { ...f, endereco: { ...f.endereco, ...parte } } : f));

  async function procurarCep(valor: string) {
    const d = digitos(valor);
    if (d.length !== 8) return setNotaCep('Digite os 8 números do CEP.');
    ultimoCep.current = d;
    setNotaCep('Procurando o CEP…');
    try {
      const e = await buscarCep(d);
      if (ultimoCep.current !== d) return;
      if (!e) return setNotaCep('CEP não encontrado. Confira os números ou preencha o endereço.');
      // CEP de cidade pequena vem sem rua: nesse caso fica o que já estava.
      setFicha(
        (f) =>
          f && {
            ...f,
            endereco: {
              ...f.endereco,
              rua: e.rua || f.endereco.rua,
              bairro: e.bairro || f.endereco.bairro,
              cidade: e.cidade || f.endereco.cidade,
              uf: e.uf || f.endereco.uf,
            },
          }
      );
      setNotaCep(e.rua ? 'Endereço preenchido. Confira o número.' : 'Cidade preenchida. Complete os campos.');
    } catch {
      setNotaCep('A busca de CEP está fora do ar. Preencha o endereço.');
    }
  }

  function digitarCep(valor: string) {
    const cep = formatarCep(valor);
    mudarEndereco({ cep });
    setNotaCep('');
    const d = digitos(cep);
    if (d.length === 8 && d !== ultimoCep.current) procurarCep(d);
  }

  async function escolherFoto(f: File) {
    try {
      const foto = await reduzirFoto(f);
      setFicha((atual) => (atual ? { ...atual, foto, fotoMudou: true } : atual));
      setErroFicha('');
    } catch {
      setErroFicha('Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.');
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!ficha || ocupado) return;
    const nascimento = paraIso(ficha.nascimento);
    const telefone = digitos(ficha.telefone);
    const trocouTelefone = !ficha.id || ficha.telefone !== ficha.telefoneOriginal;
    // Os campos conferidos ficam na aba Dados.
    const falhar = (mensagem: string) => {
      setAba('dados');
      setErroFicha(mensagem);
    };
    if (ficha.nome.trim().length < 2) return falhar('Escreva o nome do cliente.');
    if (trocouTelefone && (telefone.length < 10 || telefone.length > 13)) {
      return falhar('Confira o WhatsApp: DDD e número.');
    }
    if (ficha.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ficha.email.trim())) {
      return falhar('Confira o e-mail.');
    }
    if (nascimento === undefined) return falhar('Confira o aniversário: dia/mês/ano.');
    if (ficha.cpf && !cpfValido(ficha.cpf)) return falhar('Confira o CPF.');
    const temEndereco = Object.values(ficha.endereco).some((v) => v.trim());

    const corpo = {
      name: ficha.nome.trim(),
      ...(trocouTelefone && { phone: telefone }),
      // No cadastro novo, o que ficou vazio não é enviado.
      email: ficha.email.trim() || (ficha.id ? null : undefined),
      birthDate: nascimento ?? (ficha.id ? null : undefined),
      notes: ficha.obs.trim(),
      cpf: digitos(ficha.cpf),
      instagram: ficha.instagram.trim() || null,
      address: temEndereco ? ficha.endereco : null,
      blocked: ficha.bloqueado,
      blockReason: ficha.bloqueado ? ficha.motivo.trim() || null : null,
      ...(ficha.fotoMudou && { photo: ficha.foto }),
    };

    setOcupado(true);
    setErroFicha('');
    try {
      await chamar(ficha.id ? `/${ficha.id}` : '', {
        method: ficha.id ? 'PUT' : 'POST',
        body: JSON.stringify(corpo),
      });
      setFicha(null);
      setAviso(ficha.id ? 'Cliente atualizado.' : 'Cliente cadastrado.');
      carregar();
      carregarResumo();
    } catch (err) {
      setErroFicha((err as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function excluir() {
    if (!ficha?.id || ocupado) return;
    setOcupado(true);
    try {
      await chamar(`/${ficha.id}`, { method: 'DELETE' });
      setFicha(null);
      setAviso('Cliente excluído.');
      carregar();
      carregarResumo();
    } catch (err) {
      setExcluindo(false);
      setErroFicha((err as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function exportar(formato: ExportFormat) {
    setMenuExportar(false);
    setOcupado(true);
    try {
      const todos: Cliente[] = [];
      let total = 1;
      for (let p = 1; p <= total; p++) {
        const json = await buscar(p);
        todos.push(...json.data);
        total = json.pagination.pages;
      }
      exportData(
        prepareClientExport(
          todos.map((c) => ({
            name: c.name,
            phone: mostrarTelefone(c.phone),
            email: c.email || undefined,
            lastVisitAt: c.lastVisitAt || undefined,
            totalAppointments: c.totalAppointments,
            totalSpent: Number(c.totalSpent),
          }))
        ),
        formato,
        {
          filename: `clientes-${new Date().toISOString().split('T')[0]}`,
          title: 'Lista de Clientes',
          subtitle: `${todos.length} clientes`,
        }
      );
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const acoes = (c: Cliente) => (
    <div className={estilos.acoes}>
      <button type="button" className={estilos.secundario} onClick={() => abrir(c)} aria-label={`Editar ${c.name}`}>
        Editar
      </button>
      <a className={estilos.secundario} href={linkWhatsApp(c.phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${c.name}`}>
        WhatsApp
      </a>
    </div>
  );

  return (
    <div className={estilos.pagina}>
      <div className={estilos.titulo}>
        <h1>Clientes</h1>
        <div className={estilos.topoAcoes}>
          <div className={estilos.exportar}>
            <button
              type="button"
              className={estilos.secundario}
              onClick={() => setMenuExportar((v) => !v)}
              disabled={ocupado || !lista?.length}
              aria-expanded={menuExportar}
            >
              Exportar
            </button>
            {menuExportar && (
              <div className={estilos.menu}>
                <button type="button" onClick={() => exportar('xlsx')}>Excel</button>
                <button type="button" onClick={() => exportar('csv')}>CSV</button>
                <button type="button" onClick={() => exportar('pdf')}>PDF</button>
              </div>
            )}
          </div>
          <button type="button" className={estilos.primario} onClick={() => abrir(null)}>
            + Novo cliente
          </button>
        </div>
      </div>

      <div className={estilos.numeros}>
        <div><strong>{resumo?.total ?? '–'}</strong><span>Clientes</span></div>
        <div><strong>{resumo?.birthdaysThisMonth ?? '–'}</strong><span>Aniversários no mês</span></div>
        <div><strong>{resumo?.inactive30 ?? '–'}</strong><span>Sumidos há 30 dias</span></div>
      </div>

      <input
        type="search"
        className={estilos.busca}
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        aria-label="Buscar cliente"
        placeholder="Buscar por nome ou telefone"
      />

      {erro && (
        <div className={estilos.falha} role="alert">
          <p>{erro}</p>
          <button type="button" className={estilos.secundario} onClick={() => { carregar(); carregarResumo(); }}>
            Tentar de novo
          </button>
        </div>
      )}

      {!lista && !erro && <p className={estilos.vazio}>Carregando…</p>}
      {lista?.length === 0 && (
        <p className={estilos.vazio}>
          {busca.trim() ? 'Nenhum cliente encontrado.' : 'Nenhum cliente ainda. Toque em “+ Novo cliente”.'}
        </p>
      )}

      {!!lista?.length && (
        <>
          <ul className={estilos.cartoes}>
            {lista.map((c) => (
              <li key={c.id}>
                <div className={estilos.quem}>
                  <Foto nome={c.name} foto={c.photo?.data} />
                  <div>
                    <strong>{c.name}</strong>
                    {c.blocked && <span className={estilos.bloqueado}>Bloqueado</span>}
                    <span>
                      {mostrarTelefone(c.phone)}
                      {c.lastVisitAt ? ` · ${data(c.lastVisitAt)}` : ''}
                    </span>
                  </div>
                </div>
                {acoes(c)}
              </li>
            ))}
          </ul>
          <div className={estilos.tabela}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Cliente</th>
                  <th scope="col">WhatsApp</th>
                  <th scope="col">Última visita</th>
                  <th scope="col">Visitas</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">
                      <div className={estilos.quem}>
                        <Foto nome={c.name} foto={c.photo?.data} />
                        <div>
                          <strong>{c.name}</strong>
                          {c.blocked && <span className={estilos.bloqueado}>Bloqueado</span>}
                        </div>
                      </div>
                    </th>
                    <td>{mostrarTelefone(c.phone)}</td>
                    <td>{data(c.lastVisitAt)}</td>
                    <td>{c.totalAppointments}</td>
                    <td>{acoes(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {pagina < paginas && (
        <button type="button" className={`${estilos.secundario} ${estilos.mais}`} onClick={mais} disabled={ocupado}>
          Carregar mais
        </button>
      )}

      {aviso && <p className={estilos.aviso} role="status">{aviso}</p>}

      {ficha && (
        <div className={estilos.fundo}>
          <section className={estilos.gaveta} role="dialog" aria-modal="true" aria-labelledby="titulo-ficha">
            <h2 id="titulo-ficha">{ficha.id ? 'Editar cliente' : 'Novo cliente'}</h2>
            <form onSubmit={salvar} noValidate>
              <LinhaFoto
                amostra={<Foto nome={ficha.nome} foto={ficha.foto} grande />}
                temFoto={!!ficha.foto}
                aoEscolher={escolherFoto}
                aoRemover={() => setFicha({ ...ficha, foto: null, fotoMudou: true })}
              />

              <div className={estilos.abas}>
                <button type="button" aria-pressed={aba === 'dados'} onClick={() => { setAba('dados'); setErroFicha(''); }}>Dados</button>
                <button type="button" aria-pressed={aba === 'endereco'} onClick={() => { setAba('endereco'); setErroFicha(''); }}>Endereço</button>
              </div>

              {aba === 'dados' && (
                <>
                  <label>
                    Nome
                    <input value={ficha.nome} maxLength={100} onChange={(e) => mudar('nome', e.target.value)} placeholder="Nome do cliente" autoComplete="off" />
                  </label>
                  <div className={estilos.metades}>
                    <label>
                      WhatsApp
                      <input type="tel" value={ficha.telefone} maxLength={20} onChange={(e) => mudar('telefone', formatarTelefone(e.target.value))} placeholder="(11) 90000-0000" autoComplete="off" />
                    </label>
                    <label>
                      Aniversário
                      <input inputMode="numeric" value={ficha.nascimento} onChange={(e) => mudar('nascimento', mascaraData(e.target.value))} placeholder="dd/mm/aaaa" autoComplete="off" />
                    </label>
                    <label>
                      CPF (opcional)
                      <input inputMode="numeric" value={ficha.cpf} onChange={(e) => mudar('cpf', documento(digitos(e.target.value).slice(0, 11)))} placeholder="000.000.000-00" autoComplete="off" />
                    </label>
                    <label>
                      Instagram (opcional)
                      <input value={ficha.instagram} maxLength={60} onChange={(e) => mudar('instagram', e.target.value)} placeholder="@perfil" autoComplete="off" autoCapitalize="none" />
                    </label>
                  </div>
                  <label>
                    E-mail (opcional)
                    <input type="email" value={ficha.email} onChange={(e) => mudar('email', e.target.value)} placeholder="cliente@email.com" autoComplete="off" />
                  </label>
                  <label>
                    Observações
                    <textarea value={ficha.obs} maxLength={1000} onChange={(e) => mudar('obs', e.target.value)} placeholder="Ex.: prefere máquina 2 nas laterais" />
                  </label>
                  <Escolhas
                    titulo="Agendamento"
                    opcoes={[{ id: 'sim', nome: 'Liberado' }, { id: 'nao', nome: 'Bloqueado' }]}
                    marcadas={[ficha.bloqueado ? 'nao' : 'sim']}
                    aoTocar={(id) => mudar('bloqueado', id === 'nao')}
                  />
                  {ficha.bloqueado && (
                    <label>
                      Motivo (só a sua equipe vê)
                      <input value={ficha.motivo} maxLength={200} onChange={(e) => mudar('motivo', e.target.value)} placeholder="Ex.: faltou 3 vezes sem avisar" autoComplete="off" />
                    </label>
                  )}
                </>
              )}

              {aba === 'endereco' && (
                <>
                  <div className={estilos.metades}>
                    <label>
                      CEP
                      <input inputMode="numeric" value={ficha.endereco.cep} onChange={(e) => digitarCep(e.target.value)} placeholder="00000-000" autoComplete="off" />
                    </label>
                    <button type="button" className={estilos.secundario} onClick={() => procurarCep(ficha.endereco.cep)}>Buscar pelo CEP</button>
                  </div>
                  {notaCep && <p className={estilos.nota} role="status">{notaCep}</p>}
                  <label>
                    Rua
                    <input value={ficha.endereco.rua} maxLength={120} onChange={(e) => mudarEndereco({ rua: e.target.value })} placeholder="Nome da rua" autoComplete="off" />
                  </label>
                  <div className={estilos.metades}>
                    <label>
                      Número
                      <input value={ficha.endereco.numero} maxLength={20} onChange={(e) => mudarEndereco({ numero: e.target.value })} placeholder="123" autoComplete="off" />
                    </label>
                    <label>
                      Complemento
                      <input value={ficha.endereco.complemento} maxLength={60} onChange={(e) => mudarEndereco({ complemento: e.target.value })} placeholder="Apto" autoComplete="off" />
                    </label>
                  </div>
                  <label>
                    Bairro
                    <input value={ficha.endereco.bairro} maxLength={80} onChange={(e) => mudarEndereco({ bairro: e.target.value })} autoComplete="off" />
                  </label>
                  <div className={estilos.metades}>
                    <label>
                      Cidade
                      <input value={ficha.endereco.cidade} maxLength={80} onChange={(e) => mudarEndereco({ cidade: e.target.value })} autoComplete="off" />
                    </label>
                    <label>
                      Estado
                      <input value={ficha.endereco.uf} maxLength={2} onChange={(e) => mudarEndereco({ uf: e.target.value.replace(/[^a-z]/gi, '').toUpperCase() })} placeholder="SP" autoComplete="off" />
                    </label>
                  </div>
                </>
              )}

              {erroFicha && <p className={estilos.erro} role="alert">{erroFicha}</p>}

              <div className={estilos.dupla}>
                <button type="button" className={estilos.secundario} onClick={() => setFicha(null)}>Cancelar</button>
                <button type="submit" className={estilos.primario} disabled={ocupado}>
                  {ocupado ? 'Salvando…' : 'Salvar'}
                </button>
              </div>

              {ficha.id && !excluindo && (
                <button type="button" className={estilos.excluir} onClick={() => setExcluindo(true)}>
                  Excluir cliente
                </button>
              )}
              {excluindo && (
                <div className={estilos.confirmar}>
                  <p>Excluir também apaga os agendamentos e as mensagens deste cliente. Não dá para desfazer.</p>
                  <div className={estilos.dupla}>
                    <button type="button" className={estilos.secundario} onClick={() => setExcluindo(false)}>Manter</button>
                    <button type="button" className={estilos.primario} onClick={excluir} disabled={ocupado}>Excluir</button>
                  </div>
                </div>
              )}
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
