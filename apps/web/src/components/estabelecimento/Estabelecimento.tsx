'use client';

/** Meu estabelecimento: dados, endereço, horários e acesso. */
import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { chamar, Escolhas, useAviso } from '@/components/cadastro/comum';
import { chamarComSessao, limparSessao } from '@/lib/sessao';
import { buscarCep, buscarCnpj, Empresa } from '@/lib/consultas';
import * as formato from '@/lib/formatos';
import base from '../clientes/Clientes.module.css';
import estilos from './Estabelecimento.module.css';

export interface Perfil {
  nome: string; responsavel: string; whatsapp: string; telefoneFixo: string; instagram: string;
  documento: string; razaoSocial: string; segmento: string;
  cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string;
  logo: string | null; email: string; temHorarios: boolean;
  slug: string; link: Link;
}

interface Link { ativo: boolean; antecedencia: number; dias: number }

interface Dia { day: string; open: boolean; startTime: string; endTime: string }
interface Horarios { week: Dia[]; breakStart: string | null; breakEnd: string | null; saved: boolean }

/** Avisa o topo do sistema que nome ou logo mudaram. */
export const MUDOU = 'estabelecimento-mudou';

const ABAS = [
  { id: 'dados', nome: 'Dados', salvar: 'Salvar dados' },
  { id: 'endereco', nome: 'Endereço', salvar: 'Salvar endereço' },
  { id: 'horarios', nome: 'Horários', salvar: 'Salvar horários' },
  { id: 'acesso', nome: 'Acesso', salvar: 'Trocar senha' },
  { id: 'link', nome: 'Link', salvar: 'Salvar link' },
] as const;
type Aba = (typeof ABAS)[number]['id'];

const TIPOS = [
  ['BARBEARIA', 'Barbearia'], ['SALAO', 'Salão'], ['MANICURE', 'Manicure'],
  ['ESTETICA', 'Estética'], ['SPA', 'Spa'], ['OUTRO', 'Outro'],
].map(([id, nome]) => ({ id, nome }));

const DIAS: Record<string, string> = {
  MONDAY: 'Segunda', TUESDAY: 'Terça', WEDNESDAY: 'Quarta', THURSDAY: 'Quinta',
  FRIDAY: 'Sexta', SATURDAY: 'Sábado', SUNDAY: 'Domingo',
};

const ANTECEDENCIAS = [[1, '1 hora'], [2, '2 horas'], [24, '1 dia']] as const;
const PRAZOS = [[15, '15 dias'], [30, '30 dias'], [60, '60 dias']] as const;

const TEXTOS = ['nome', 'responsavel', 'whatsapp', 'telefoneFixo', 'instagram', 'documento', 'razaoSocial', 'segmento', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'] as const;

/** Como os valores aparecem nos campos. */
const paraTela = (p: Perfil): Perfil => ({
  ...p,
  whatsapp: formato.telefone(p.whatsapp),
  telefoneFixo: formato.telefone(p.telefoneFixo),
  documento: formato.documento(p.documento),
  cep: formato.cep(p.cep),
});

/** Reduz a logo sem cortar. PNG mantém o fundo transparente. */
async function reduzirLogo(arquivo: File) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
    const tela = document.createElement('canvas');
    tela.width = Math.round(img.naturalWidth * escala);
    tela.height = Math.round(img.naturalHeight * escala);
    const ctx = tela.getContext('2d')!;
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    const png = tela.toDataURL('image/png');
    if (png.length <= 150_000) return png;
    // Foto usada como logo fica grande em PNG.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, tela.width, tela.height);
    return tela.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Estabelecimento() {
  const [aba, setAba] = useState<Aba>('dados');
  const [salvo, setSalvo] = useState<Perfil | null>(null);
  const [f, setF] = useState<Perfil | null>(null);
  const [horas, setHoras] = useState<Horarios | null>(null);
  const [horasSalvas, setHorasSalvas] = useState('');
  const [senha, setSenha] = useState({ atual: '', nova: '', repete: '' });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useAviso();
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [notaCep, setNotaCep] = useState('');
  const [notaDoc, setNotaDoc] = useState('');
  const ultimoCep = useRef('');
  const ultimoCnpj = useRef('');
  const arquivo = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const [p, h] = await Promise.all([
        chamar<Perfil>('/api/business/profile'),
        chamar<Horarios>('/api/agenda/hours'),
      ]);
      setSalvo(paraTela(p));
      setF(paraTela(p));
      setHoras(h);
      setHorasSalvas(JSON.stringify(h));
      ultimoCep.current = formato.soDigitos(p.cep);
      ultimoCnpj.current = formato.limparDocumento(p.documento);
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);

  useEffect(() => {
    carregar();
    const pedida = new URLSearchParams(window.location.search).get('aba');
    if (ABAS.some((a) => a.id === pedida)) setAba(pedida as Aba);
  }, [carregar]);

  const mudou =
    (!!f && !!salvo && (TEXTOS.some((k) => f[k] !== salvo[k]) || f.logo !== salvo.logo || JSON.stringify(f.link) !== JSON.stringify(salvo.link))) ||
    (!!horas && JSON.stringify(horas) !== horasSalvas);

  useEffect(() => {
    if (!mudou) return;
    const segurar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [mudou]);

  const mudar = (parte: Partial<Perfil>) => setF((a) => (a ? { ...a, ...parte } : a));

  async function procurarCep(valor: string) {
    const d = formato.soDigitos(valor);
    if (d.length !== 8) return setNotaCep('Digite os 8 números do CEP.');
    ultimoCep.current = d;
    setNotaCep('Procurando o CEP…');
    try {
      const e = await buscarCep(d);
      if (ultimoCep.current !== d) return;
      if (!e) return setNotaCep('CEP não encontrado. Confira os números ou preencha o endereço.');
      // CEP de cidade pequena vem sem rua: nesse caso fica o que já estava.
      setF((a) => a && { ...a, rua: e.rua || a.rua, bairro: e.bairro || a.bairro, cidade: e.cidade || a.cidade, uf: e.uf || a.uf });
      setNotaCep(e.rua ? (f?.numero ? 'Endereço preenchido. Confira o número.' : 'Endereço preenchido. Falta o número.') : 'Cidade preenchida. Este CEP não tem rua: complete os campos.');
    } catch {
      setNotaCep('A busca de CEP está fora do ar. Preencha o endereço.');
    }
  }

  function digitarCep(valor: string) {
    const cep = formato.cep(valor);
    mudar({ cep });
    const d = formato.soDigitos(cep);
    if (d.length === 8 && d !== ultimoCep.current) procurarCep(d);
    else if (d.length < 8) {
      ultimoCep.current = '';
      setNotaCep('');
    }
  }

  /** Preenche o que está vazio. "tudo" troca o que já havia. */
  function usarEmpresa(e: Empresa, tudo: boolean) {
    setF((a) => {
      if (!a) return a;
      const usar = (atual: string, novo: string) => (novo && (tudo || !atual) ? novo : atual);
      // O endereço vai junto, para não misturar rua de um lugar com número de outro.
      const endereco = tudo || (!a.cep && !a.rua && !a.cidade);
      if (endereco) ultimoCep.current = e.cep;
      return {
        ...a,
        razaoSocial: e.razaoSocial,
        nome: usar(a.nome, e.nomeFantasia),
        telefoneFixo: a.telefoneFixo || (e.telefone.length === 10 ? formato.telefone(e.telefone) : ''),
        ...(endereco && {
          cep: formato.cep(e.cep), rua: e.rua, numero: e.numero, complemento: e.complemento,
          bairro: e.bairro, cidade: e.cidade, uf: e.uf,
        }),
      };
    });
  }

  async function procurarCnpj(cnpj: string) {
    ultimoCnpj.current = cnpj;
    setEmpresa(null);
    setNotaDoc('Buscando os dados da empresa…');
    try {
      const e = await buscarCnpj(cnpj);
      if (ultimoCnpj.current !== cnpj) return;
      if (!e) return setNotaDoc('CNPJ ainda não encontrado na base pública (empresa muito nova pode demorar). Preencha à mão.');
      setNotaDoc('');
      setEmpresa(e);
      usarEmpresa(e, false);
    } catch {
      setNotaDoc('A busca de CNPJ está fora do ar. Preencha à mão.');
    }
  }

  function digitarDocumento(valor: string) {
    const documento = formato.documento(valor);
    mudar({ documento, ...(formato.limparDocumento(documento) !== ultimoCnpj.current && { razaoSocial: '' }) });
    const d = formato.limparDocumento(documento);
    if (formato.cnpjValido(d)) {
      if (d !== ultimoCnpj.current) procurarCnpj(d);
      return;
    }
    ultimoCnpj.current = '';
    setEmpresa(null);
    const errado = (d.length === 14 || (d.length === 11 && /^\d+$/.test(d))) && !formato.cpfValido(d);
    setNotaDoc(errado ? 'Este número não confere. Revise.' : d.length === 11 && formato.cpfValido(d) ? 'CPF conferido.' : '');
  }

  async function escolherLogo(e: ChangeEvent<HTMLInputElement>) {
    const escolhido = e.target.files?.[0];
    e.target.value = '';
    if (!escolhido) return;
    try {
      mudar({ logo: await reduzirLogo(escolhido) });
      setErro('');
    } catch {
      setErro('Não consegui ler essa imagem. Use PNG ou JPG.');
    }
  }

  async function salvarPerfil() {
    if (!f || !salvo) return;
    if (f.nome.trim().length < 2) return setErro('Escreva o nome do estabelecimento.');
    const doc = formato.limparDocumento(f.documento);
    if (doc && !formato.cpfValido(doc) && !formato.cnpjValido(doc)) return setErro('Confira o CPF ou CNPJ.');
    // Só vai o que mudou.
    const corpo: Record<string, unknown> = {};
    for (const k of TEXTOS) if (f[k] !== salvo[k]) corpo[k] = f[k];
    if (f.logo !== salvo.logo) corpo.logo = f.logo;
    if (JSON.stringify(f.link) !== JSON.stringify(salvo.link)) corpo.link = f.link;
    if (!Object.keys(corpo).length) return setAviso('Tudo já estava salvo.');

    const novo = paraTela(await chamar<Perfil>('/api/business/profile', { method: 'PUT', body: JSON.stringify(corpo) }));
    setSalvo(novo);
    setF(novo);
    window.dispatchEvent(new CustomEvent(MUDOU, { detail: { nome: novo.nome, logo: novo.logo } }));
    setAviso(aba === 'endereco' ? 'Endereço salvo.' : aba === 'link' ? 'Link salvo.' : 'Dados salvos.');
  }

  async function salvarHorarios() {
    if (!horas) return;
    const abertos = horas.week.filter((d) => d.open);
    if (!abertos.length) return setErro('Deixe pelo menos um dia aberto.');
    const errado = abertos.find((d) => !d.startTime || !d.endTime || d.startTime >= d.endTime);
    if (errado) return setErro(`Confira a hora de abrir e de fechar de ${DIAS[errado.day].toLowerCase()}.`);
    if (!horas.breakStart !== !horas.breakEnd) return setErro('Preencha o começo e o fim do almoço, ou deixe os dois vazios.');
    if (horas.breakStart && horas.breakStart >= horas.breakEnd!) return setErro('O fim do almoço precisa ser depois do começo.');

    const { saved, ...corpo } = horas;
    const novas = await chamar<Horarios>('/api/agenda/hours', { method: 'PUT', body: JSON.stringify(corpo) });
    setHoras(novas);
    setHorasSalvas(JSON.stringify(novas));
    setSalvo((a) => a && { ...a, temHorarios: true });
    setF((a) => a && { ...a, temHorarios: true });
    setAviso('Horários salvos.');
  }

  async function trocarSenha() {
    if (!senha.atual) return setErro('Escreva a senha atual.');
    if (senha.nova.length < 8) return setErro('A nova senha precisa de pelo menos 8 caracteres.');
    if (senha.nova !== senha.repete) return setErro('As duas senhas novas estão diferentes.');
    // Direto, sem o "chamar": aqui o 401 quer dizer senha atual errada.
    const r = await chamarComSessao('usuario', '/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: senha.atual, newPassword: senha.nova }),
    });
    const json = await r.json().catch(() => null);
    if (!r.ok) return setErro(json?.error?.message || 'Não deu certo. Tente de novo.');
    setAviso('Senha trocada. Entre de novo com a senha nova.');
    setTimeout(() => {
      limparSessao('usuario');
      window.location.href = '/';
    }, 2500);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setErro('');
    setOcupado(true);
    try {
      await (aba === 'horarios' ? salvarHorarios() : aba === 'acesso' ? trocarSenha() : salvarPerfil());
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  function trocarAba(nova: Aba) {
    setErro('');
    setAba(nova);
  }

  if (!f || !salvo || !horas) {
    return (
      <div className={base.pagina}>
        <div className={base.titulo}><h1>Meu estabelecimento</h1></div>
        {erro ? (
          <div className={base.falha} role="alert">
            <p>{erro}</p>
            <button type="button" className={base.secundario} onClick={carregar}>Tentar de novo</button>
          </div>
        ) : (
          <p className={base.vazio}>Carregando…</p>
        )}
      </div>
    );
  }

  const prontos: [string, boolean, Aba][] = [
    ['Nome', !!salvo.nome, 'dados'],
    ['WhatsApp', !!salvo.whatsapp, 'dados'],
    ['Logo', !!salvo.logo, 'dados'],
    ['Endereço', !!(salvo.rua && salvo.cidade), 'endereco'],
    ['Horários', salvo.temHorarios, 'horarios'],
    ['Instagram', !!salvo.instagram, 'dados'],
  ];
  const feitos = prontos.filter(([, ok]) => ok).length;

  const campo = (
    rotulo: string,
    chave: (typeof TEXTOS)[number],
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
    formatar: (v: string) => string = (v) => v
  ) => (
    <label>
      {rotulo}
      <input autoComplete="off" value={f[chave]} onChange={(e) => mudar({ [chave]: formatar(e.target.value) })} {...extra} />
    </label>
  );

  const dia = (i: number, parte: Partial<Dia>) =>
    setHoras({ ...horas, week: horas.week.map((d, j) => (j === i ? { ...d, ...parte } : d)) });

  const endereco = `${window.location.origin}/agendar/${salvo.slug}`;
  const convite = `Marque seu horário na ${salvo.nome}: ${endereco}`;

  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(endereco);
      setAviso('Link copiado.');
    } catch {
      setErro('Não consegui copiar. Toque no endereço, selecione e copie.');
    }
  }

  async function enviarLink() {
    if (navigator.share) {
      await navigator.share({ text: convite }).catch(() => undefined);
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(convite)}`, '_blank', 'noopener');
    }
  }

  const opcoes = <T extends number | boolean>(titulo: string, lista: readonly (readonly [T, string])[], atual: T, escolher: (v: T) => void) => (
    <div className={estilos.opcao}>
      <span>{titulo}</span>
      <div className={lista.length === 2 ? estilos.duas : estilos.tres}>
        {lista.map(([valor, nome]) => (
          <button key={nome} type="button" className={estilos.chave} aria-pressed={atual === valor} onClick={() => escolher(valor)}>{nome}</button>
        ))}
      </div>
    </div>
  );
  const link = (parte: Partial<Link>) => mudar({ link: { ...f.link, ...parte } });

  const mapa = [f.rua, f.numero, f.bairro, f.cidade, f.uf].filter(Boolean).join(', ');

  return (
    <div className={base.pagina}>
      <div className={base.titulo}><h1>Meu estabelecimento</h1></div>

      {feitos < prontos.length && (
        <section className={estilos.cartao}>
          <div className={estilos.falta}>
            <b>Complete o seu cadastro</b>
            <span>{feitos} de {prontos.length} prontos</span>
          </div>
          <div className={estilos.barra}><div style={{ width: `${(feitos / prontos.length) * 100}%` }} /></div>
          <div className={estilos.itens}>
            {prontos.map(([nome, ok, destino]) => (
              <button key={nome} type="button" className={ok ? estilos.feito : undefined} onClick={() => trocarAba(destino)} aria-label={`${nome}: ${ok ? 'pronto' : 'falta'}`}>
                {ok ? '✓' : '+'} {nome}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className={estilos.abas} role="tablist">
        {ABAS.map((a) => (
          <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} onClick={() => trocarAba(a.id)}>{a.nome}</button>
        ))}
      </div>

      <form className={estilos.cartao} onSubmit={enviar} noValidate>
        {aba === 'dados' && (
          <>
            <div className={estilos.logo}>
              {f.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className={estilos.marca} src={f.logo} alt="Logo do estabelecimento" />
              ) : (
                <span className={estilos.marca}>Logo</span>
              )}
              <div className={estilos.logoAcoes}>
                <div className={estilos.botoesLogo}>
                  <button type="button" className={base.secundario} onClick={() => arquivo.current?.click()}>Escolher logo</button>
                  <button type="button" className={base.secundario} disabled={!f.logo} onClick={() => mudar({ logo: null })}>Remover</button>
                </div>
                <p className={estilos.nota}>Aparece no topo do sistema e, depois, no link de agendamento.</p>
                <input ref={arquivo} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={escolherLogo} />
              </div>
            </div>
            <div className={estilos.campos}>
              {campo('Nome do estabelecimento', 'nome', { maxLength: 100 })}
              {campo('Responsável', 'responsavel', { maxLength: 100, placeholder: 'Seu nome' })}
              {campo('WhatsApp do estabelecimento', 'whatsapp', { type: 'tel', inputMode: 'tel', placeholder: '(11) 90000-0000' }, formato.telefone)}
              {campo('Telefone fixo (opcional)', 'telefoneFixo', { type: 'tel', inputMode: 'tel', placeholder: '(11) 0000-0000' }, formato.telefone)}
              {campo('Instagram (opcional)', 'instagram', { maxLength: 60, placeholder: '@seuperfil', autoCapitalize: 'none' }, (v) =>
                v.replace(/^.*instagram\.com\//i, '').replace(/[/?].*$/, '').replace(/\s/g, '')
              )}
              <div className={estilos.fixo}>
                <label>
                  CPF ou CNPJ (opcional)
                  <input value={f.documento} onChange={(e) => digitarDocumento(e.target.value)} placeholder="O CNPJ preenche sozinho" autoComplete="off" autoCapitalize="characters" />
                </label>
                {notaDoc && <p className={estilos.nota} role="status">{notaDoc}</p>}
              </div>
              {empresa && (
                <div className={`${estilos.empresa} ${empresa.situacao && empresa.situacao !== 'Ativa' ? estilos.atencao : ''}`} style={{ gridColumn: '1 / -1' }}>
                  <strong>{empresa.razaoSocial}</strong>
                  <span>
                    {[empresa.nomeFantasia && `Nome fantasia: ${empresa.nomeFantasia}`, empresa.situacao && `Situação: ${empresa.situacao}`, empresa.abertura && `Aberta em ${empresa.abertura}`].filter(Boolean).join(' · ')}
                  </span>
                  {empresa.atividade && <span>{empresa.atividade}</span>}
                  <span>{[empresa.rua, empresa.numero, empresa.bairro, empresa.cidade, empresa.uf].filter(Boolean).join(', ')}</span>
                  <button type="button" className={`${base.secundario} ${estilos.medio}`} onClick={() => usarEmpresa(empresa, true)}>Trocar pelos dados do CNPJ</button>
                </div>
              )}
              {!empresa && f.razaoSocial && <p className={estilos.nota} style={{ gridColumn: '1 / -1' }}>Razão social: {f.razaoSocial}</p>}
            </div>
            <Escolhas titulo="Tipo de negócio" colunas={3} opcoes={TIPOS} marcadas={[f.segmento]} aoTocar={(segmento) => mudar({ segmento })} />
          </>
        )}

        {aba === 'endereco' && (
          <>
            <div className={estilos.duas}>
              <label>
                CEP
                <input value={f.cep} onChange={(e) => digitarCep(e.target.value)} inputMode="numeric" placeholder="00000-000" autoComplete="off" />
              </label>
              <button type="button" className={base.secundario} onClick={() => procurarCep(f.cep)}>Buscar pelo CEP</button>
            </div>
            {notaCep && <p className={estilos.nota} role="status">{notaCep}</p>}
            <div className={estilos.duas}>
              <div className={estilos.inteiro}>{campo('Rua', 'rua', { maxLength: 160, placeholder: 'Nome da rua' })}</div>
              {campo('Número', 'numero', { maxLength: 12, placeholder: '123' })}
              {campo('Complemento (opcional)', 'complemento', { maxLength: 60, placeholder: 'Sala, andar' })}
              {campo('Bairro', 'bairro', { maxLength: 80 })}
              {campo('Cidade', 'cidade', { maxLength: 80 })}
              <div className={estilos.inteiro}>{campo('Estado', 'uf', { maxLength: 2, placeholder: 'SP', autoCapitalize: 'characters' }, (v) => v.replace(/[^a-z]/gi, '').toUpperCase())}</div>
            </div>
            <a className={`${base.secundario} ${estilos.menor}`} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapa)}`} target="_blank" rel="noopener noreferrer" aria-disabled={!mapa} onClick={(e) => !mapa && e.preventDefault()}>
              Ver no mapa
            </a>
          </>
        )}

        {aba === 'horarios' && (
          <>
            <p className={estilos.texto}>A agenda só oferece horários dentro destes dias e horas.</p>
            <div>
              <div className={estilos.cabecalho}><span>Dia</span><span /><span>Abre</span><span>Fecha</span></div>
              {horas.week.map((d, i) => (
                <div key={d.day} className={estilos.dia}>
                  <b>{DIAS[d.day]}</b>
                  <button type="button" aria-pressed={d.open} onClick={() => dia(i, { open: !d.open })}>{d.open ? 'Aberto' : 'Fechado'}</button>
                  {d.open ? (
                    <>
                      <input type="time" aria-label={`${DIAS[d.day]} abre`} value={d.startTime} onChange={(e) => dia(i, { startTime: e.target.value })} />
                      <input type="time" aria-label={`${DIAS[d.day]} fecha`} value={d.endTime} onChange={(e) => dia(i, { endTime: e.target.value })} />
                    </>
                  ) : (
                    <span className={estilos.fechado}>Não atende</span>
                  )}
                </div>
              ))}
            </div>
            <div className={estilos.duas}>
              <label>
                Almoço de (todos os dias)
                <input type="time" value={horas.breakStart ?? ''} onChange={(e) => setHoras({ ...horas, breakStart: e.target.value || null })} />
              </label>
              <label>
                Almoço até
                <input type="time" value={horas.breakEnd ?? ''} onChange={(e) => setHoras({ ...horas, breakEnd: e.target.value || null })} />
              </label>
            </div>
            <button
              type="button"
              className={`${base.secundario} ${estilos.medio}`}
              onClick={() => {
                const { startTime, endTime } = horas.week[0];
                setHoras({ ...horas, week: horas.week.map((d) => (d.open ? { ...d, startTime, endTime } : d)) });
                setAviso('Horário de segunda copiado. Falta salvar.');
              }}
            >
              Copiar segunda para os dias abertos
            </button>
          </>
        )}

        {aba === 'acesso' && (
          <>
            <div className={estilos.fixo}>
              E-mail de entrada
              <div className={estilos.caixa}>{salvo.email || 'Sem e-mail cadastrado'}</div>
              <p className={estilos.nota}>Para trocar o e-mail, fale com o suporte.</p>
            </div>
            <div className={`${estilos.campos} ${estilos.senhas}`}>
              {([['Senha atual', 'atual', 'current-password'], ['Nova senha', 'nova', 'new-password'], ['Repita a nova senha', 'repete', 'new-password']] as const).map(
                ([rotulo, chave, auto]) => (
                  <label key={chave}>
                    {rotulo}
                    <input type="password" autoComplete={auto} value={senha[chave]} onChange={(e) => setSenha({ ...senha, [chave]: e.target.value })} placeholder={chave === 'nova' ? 'Mínimo de 8 caracteres' : ''} />
                  </label>
                )
              )}
            </div>
          </>
        )}

        {aba === 'link' && (
          <>
            <p className={estilos.texto}>Seu cliente marca o horário sozinho, sem senha. Divulgue no Instagram e no WhatsApp.</p>
            <div className={estilos.fixo}>
              Seu endereço
              <input readOnly aria-label="Seu endereço" value={endereco.replace(/^https?:\/\//, '')} onFocus={(e) => e.target.select()} />
              <div className={estilos.tres}>
                <button type="button" className={base.secundario} onClick={copiarLink}>Copiar</button>
                <a className={base.secundario} href={endereco} target="_blank" rel="noopener noreferrer">Abrir</a>
                <button type="button" className={base.secundario} onClick={enviarLink}>Enviar</button>
              </div>
              {!salvo.link.ativo && <p className={estilos.alerta}>O link está desligado. Ligue e salve para os clientes usarem.</p>}
            </div>
            {opcoes('O link fica', [[true, 'Ligado'], [false, 'Desligado']] as const, f.link.ativo, (ativo) => link({ ativo }))}
            {opcoes('Antecedência mínima para marcar', ANTECEDENCIAS, f.link.antecedencia, (antecedencia) => link({ antecedencia }))}
            {opcoes('Cliente pode marcar até', PRAZOS, f.link.dias, (dias) => link({ dias }))}
          </>
        )}

        {erro && <p className={base.erro} role="alert">{erro}</p>}
        <div className={estilos.rodape}>
          <button type="submit" className={base.primario} disabled={ocupado}>
            {ocupado ? 'Salvando…' : ABAS.find((a) => a.id === aba)!.salvar}
          </button>
        </div>
      </form>

      {aviso && <p className={base.aviso} role="status">{aviso}</p>}
    </div>
  );
}
