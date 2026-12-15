'use client';

/** Link de agendamento: o cliente marca o próprio horário, sem senha. */
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { figtree } from '@/lib/fontes';
import { dinheiroDe, soDigitos, telefone } from '@/lib/formatos';
import estilos from './page.module.css';

interface Servico { id: string; name: string; duration: number; price: number; photo: string | null }
interface Pessoa { id: string; name: string; photo: string | null; services: string[] }
interface Casa {
  business: { name: string; address: string; logo: string | null; whatsapp: boolean };
  services: Servico[];
  professionals: Pessoa[];
  days: { date: string; open: boolean }[];
}
interface Marcado {
  services: string[];
  professional: { name: string; photo: string | null };
  date: string;
  time: string;
  price: number;
  manage: string | null;
}

type Passo = 'servico' | 'quem' | 'quando' | 'dados' | 'pronto' | 'fim';

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const diaDaSemana = (data: string) => SEMANA[new Date(`${data}T12:00:00Z`).getUTCDay()];
const diaMes = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
const duracao = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
const iniciais = (nome: string) => {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : (p[0]?.[1] ?? ''))).toUpperCase();
};

class Falha extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function chamar<T>(url: string, corpo?: unknown): Promise<T> {
  const r = await fetch(url, {
    method: corpo ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: 'no-store',
  }).catch(() => {
    throw new Falha('Sem conexão. Verifique a internet e tente de novo.', 0);
  });
  const json = await r.json().catch(() => null);
  if (!r.ok || !json?.success) throw new Falha(json?.error?.message || 'Não deu certo. Tente de novo.', r.status);
  return json.data as T;
}

/** Arquivo de agenda (.ics) que o celular abre no calendário. Horário de Brasília. */
function salvarNaAgenda(titulo: string, local: string, data: string, hora: string, minutos: number) {
  const utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const inicio = new Date(`${data}T${hora}:00-03:00`);
  const texto = (t: string) => t.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HS Barber//Agendamento//PT-BR',
    'BEGIN:VEVENT',
    `UID:${inicio.getTime()}-${Math.random().toString(36).slice(2)}@hsbarber`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(inicio)}`,
    `DTEND:${utc(new Date(inicio.getTime() + minutos * 60000))}`,
    `SUMMARY:${texto(titulo)}`,
    `LOCATION:${texto(local)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Lembrete',
    'TRIGGER:-PT1H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'meu-horario.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Foto redonda; sem foto, as iniciais. */
function Foto({ nome, foto, grande }: { nome: string; foto: string | null; grande?: boolean }) {
  const classe = `${estilos.foto} ${grande ? estilos.grande : ''}`;
  // eslint-disable-next-line @next/next/no-img-element
  return foto ? <img className={classe} src={foto} alt="" /> : <span className={classe} aria-hidden="true">{iniciais(nome)}</span>;
}

export default function Agendar() {
  const { slug } = useParams<{ slug: string }>();
  const base = `/api/public/booking/${encodeURIComponent(slug)}`;
  const [casa, setCasa] = useState<Casa | null>(null);
  const [passo, setPasso] = useState<Passo>('servico');
  const [servicos, setServicos] = useState<string[]>([]);
  const [quem, setQuem] = useState('');
  const [data, setData] = useState('');
  const [hora, setHora] = useState('');
  const [livres, setLivres] = useState<string[] | null>(null);
  const [todosOsDias, setTodosOsDias] = useState(false);
  const [nome, setNome] = useState('');
  const [fone, setFone] = useState('');
  const [obs, setObs] = useState('');
  const [marcado, setMarcado] = useState<Marcado | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [volta, setVolta] = useState(0);
  /** Só na primeira vez: dia sem vaga pula para o próximo aberto. */
  const procurar = useRef(true);
  /** Depois de "Finalizar", o botão voltar não reabre nada. */
  const encerrado = useRef(false);

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const c = await chamar<Casa>(base);
      setCasa(c);
      document.title = `Agendar · ${c.business.name}`;
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [base]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // O botão "voltar" do celular volta um passo, em vez de sair da página.
  useEffect(() => {
    const voltar = (e: PopStateEvent) => {
      if (encerrado.current) return;
      setErro('');
      setPasso((e.state?.passo as Passo) ?? 'servico');
    };
    window.addEventListener('popstate', voltar);
    return () => window.removeEventListener('popstate', voltar);
  }, []);

  function ir(novo: Passo) {
    setErro('');
    window.history.pushState({ passo: novo }, '');
    setPasso(novo);
    window.scrollTo(0, 0);
  }

  // Na ordem em que o cliente tocou, a mesma que aparece depois na mensagem.
  const escolhidos = useMemo(() => servicos.flatMap((id) => casa?.services.find((s) => s.id === id) ?? []), [casa, servicos]);
  const capazes = useMemo(
    () => casa?.professionals.filter((p) => servicos.every((id) => p.services.includes(id))) ?? [],
    [casa, servicos]
  );
  const unico = casa?.professionals.length === 1;
  const pessoa = unico ? casa!.professionals[0] : casa?.professionals.find((p) => p.id === quem);
  const total = escolhidos.reduce((t, s) => t + s.price, 0);
  const passos: Passo[] = unico ? ['servico', 'quando', 'dados'] : ['servico', 'quem', 'quando', 'dados'];

  useEffect(() => {
    if (passo !== 'quando' || !casa || !data) return;
    let valeu = true;
    setLivres(null);
    const q = new URLSearchParams({ date: data, services: servicos.join(','), professional: unico ? casa.professionals[0].id : quem });
    chamar<string[]>(`${base}/slots?${q}`)
      .then((l) => {
        if (!valeu) return;
        if (!l.length && procurar.current) {
          const i = casa.days.findIndex((d) => d.date === data);
          const proximo = casa.days.slice(i + 1, 7).find((d) => d.open);
          if (proximo) return setData(proximo.date);
        }
        procurar.current = false;
        setLivres(l);
        setHora((h) => (l.includes(h) ? h : ''));
      })
      .catch((e) => valeu && setErro((e as Error).message));
    return () => {
      valeu = false;
    };
  }, [passo, casa, data, servicos, quem, unico, base, volta]);

  function irParaQuando() {
    if (!data) setData(casa!.days.find((d) => d.open)?.date ?? '');
    ir('quando');
  }

  function tocarServico(id: string) {
    setServicos((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
    setQuem('');
    setHora('');
    setErro('');
  }

  async function confirmar(e?: FormEvent) {
    e?.preventDefault();
    if (ocupado) return;
    if (nome.trim().length < 2) return setErro('Escreva seu nome.');
    if (soDigitos(fone).length < 10) return setErro('Escreva seu WhatsApp com DDD.');
    setOcupado(true);
    setErro('');
    try {
      const r = await chamar<Marcado>(base, {
        services: servicos,
        professional: pessoa?.id ?? 'any',
        date: data,
        time: hora,
        name: nome.trim(),
        phone: fone,
        notes: obs.trim() || undefined,
      });
      setMarcado(r);
      // Depois de marcado, "voltar" não reabre o formulário.
      window.history.replaceState({ passo: 'pronto' }, '');
      setPasso('pronto');
      window.scrollTo(0, 0);
    } catch (falha) {
      const f = falha as Falha;
      if (f.status === 409 && /ocupado/.test(f.message)) {
        setHora('');
        setVolta((v) => v + 1);
        ir('quando');
      }
      setErro(f.message);
    } finally {
      setOcupado(false);
    }
  }

  function finalizar() {
    encerrado.current = true;
    // Em celular emprestado ou no balcão, os dados não ficam na tela.
    setNome(nome.trim().split(/\s+/)[0]);
    setFone('');
    setObs('');
    window.history.replaceState({ passo: 'fim' }, '');
    setPasso('fim');
    window.scrollTo(0, 0);
  }

  function outro() {
    setServicos([]);
    setQuem('');
    setData('');
    setHora('');
    setObs('');
    setMarcado(null);
    procurar.current = true;
    // Traz os horários e dias de agora.
    carregar();
    ir('servico');
  }

  if (!casa) {
    return (
      <main className={`${estilos.tela} ${figtree.className}`}>
        <div className={estilos.coluna}>
          <div className={estilos.corpo}>
            {erro ? <p className={estilos.ruim} role="alert">{erro}</p> : <p className={estilos.fraco}>Carregando…</p>}
          </div>
        </div>
      </main>
    );
  }

  const { business } = casa;
  const temFoto = casa.services.some((s) => s.photo);
  // O passo só existe se o anterior foi preenchido.
  const atual: Passo =
    passo === 'fim' && marcado ? 'fim'
    : passo === 'pronto' && marcado ? 'pronto'
    : passo === 'pronto' || !servicos.length ? 'servico'
    : passo === 'dados' && !hora ? 'quando'
    : passo;
  const numero = passos.indexOf(atual);

  const resumo = (linhas: [string, string][]) => (
    <dl className={estilos.resumo}>
      {linhas.map(([rotulo, valor]) => (
        <div key={rotulo}>
          <dt>{rotulo}</dt>
          <dd>{valor}</dd>
        </div>
      ))}
    </dl>
  );
  const cartaoPessoa = (nomePessoa: string, foto: string | null) => (
    <div className={estilos.pessoa}>
      <Foto nome={nomePessoa} foto={foto} />
      <div>
        <strong>{nomePessoa}</strong>
        <span>Vai atender você</span>
      </div>
    </div>
  );
  const linhas = (nomes: string[], dia: string, h: string, valor: number): [string, string][] => [
    ['Serviço', nomes.join(' + ')],
    ['Quando', `${diaDaSemana(dia)}, ${diaMes(dia)} às ${h}`],
    ['Valor', `R$ ${dinheiroDe(valor)}`],
  ];

  // Recolhido, mostra a semana em que está o dia escolhido.
  const posicao = casa.days.findIndex((d) => d.date === data);
  const inicio = posicao < 7 ? 0 : Math.min(posicao - (posicao % 7), casa.days.length - 7);
  const dias = todosOsDias ? casa.days : casa.days.slice(inicio, inicio + 7);
  const turnos = (['Manhã', 'Tarde', 'Noite'] as const).map((turno) => ({
    turno,
    horas: (livres ?? []).filter((h) => (h < '12:00' ? 'Manhã' : h < '18:00' ? 'Tarde' : 'Noite') === turno),
  }));

  return (
    <main className={`${estilos.tela} ${figtree.className}`}>
      <div className={estilos.coluna}>
        <header className={estilos.topo}>
          {business.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={estilos.logo} src={business.logo} alt="" />
          ) : (
            <span className={estilos.logo} aria-hidden="true">{iniciais(business.name)}</span>
          )}
          <div>
            <strong>{business.name}</strong>
            {business.address && <span>{business.address}</span>}
          </div>
        </header>

        <div className={estilos.corpo}>
          {atual !== 'pronto' && atual !== 'fim' && (
            <div className={estilos.progresso} aria-label={`Passo ${numero + 1} de ${passos.length}`}>
              {passos.map((p, i) => (
                <i key={p} className={i <= numero ? estilos.cheio : undefined} />
              ))}
            </div>
          )}
          {numero > 0 && (
            <button type="button" className={estilos.voltar} onClick={() => window.history.back()}>
              ‹ Voltar
            </button>
          )}

          {atual === 'servico' && (
            <>
              <h1>O que você quer fazer?</h1>
              {!casa.services.length && <p className={estilos.fraco}>Ainda não há serviços para marcar por aqui.</p>}
              <div className={estilos.lista}>
                {casa.services.map((s) => (
                  <button key={s.id} type="button" className={estilos.servico} aria-pressed={servicos.includes(s.id)} onClick={() => tocarServico(s.id)}>
                    {temFoto &&
                      (s.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.photo} alt="" />
                      ) : (
                        <i aria-hidden="true">{iniciais(s.name)}</i>
                      ))}
                    <span>
                      <strong>{s.name}</strong>
                      <small>{duracao(s.duration)}</small>
                    </span>
                    <b>R$ {dinheiroDe(s.price)}</b>
                  </button>
                ))}
              </div>
              {servicos.length > 0 && !capazes.length && (
                <p className={estilos.ruim}>Ninguém faz esses serviços juntos. Marque um de cada vez.</p>
              )}
            </>
          )}

          {atual === 'quem' && (
            <>
              <h1>Com quem?</h1>
              <div className={estilos.equipe}>
                <button type="button" aria-pressed={quem === 'any'} onClick={() => { setQuem('any'); setHora(''); }}>
                  <span className={`${estilos.foto} ${estilos.grande}`} aria-hidden="true">✓</span>
                  Qualquer um
                </button>
                {capazes.map((p) => (
                  <button key={p.id} type="button" aria-pressed={quem === p.id} onClick={() => { setQuem(p.id); setHora(''); }}>
                    <Foto nome={p.name} foto={p.photo} grande />
                    {p.name}
                  </button>
                ))}
              </div>
            </>
          )}

          {atual === 'quando' && (
            <>
              <h1>Quando?</h1>
              {unico && cartaoPessoa(casa.professionals[0].name, casa.professionals[0].photo)}
              <div className={estilos.grade}>
                {dias.map((d) => (
                  <button
                    key={d.date}
                    type="button"
                    className={estilos.dia}
                    disabled={!d.open}
                    aria-pressed={data === d.date}
                    aria-label={`${diaDaSemana(d.date)} ${diaMes(d.date)}`}
                    onClick={() => { procurar.current = false; setErro(''); setHora(''); setData(d.date); setTodosOsDias(false); }}
                  >
                    <small>{d.date === casa.days[0].date ? 'Hoje' : diaDaSemana(d.date)}</small>
                    {todosOsDias || inicio ? diaMes(d.date) : d.date.slice(8, 10)}
                  </button>
                ))}
                {!todosOsDias && casa.days.length > 7 && (
                  <button type="button" className={estilos.dia} onClick={() => setTodosOsDias(true)}>
                    <small>Mais</small>+
                  </button>
                )}
              </div>
              {livres === null && !erro && <p className={estilos.fraco}>Procurando horários…</p>}
              {livres !== null && !livres.length && <p className={estilos.fraco}>Nenhum horário livre neste dia. Escolha outro.</p>}
              {turnos.map(
                ({ turno, horas }) =>
                  horas.length > 0 && (
                    <section key={turno} className={estilos.turno}>
                      <h2>{turno}</h2>
                      <div className={estilos.grade}>
                        {horas.map((h) => (
                          <button key={h} type="button" className={estilos.hora} aria-pressed={hora === h} onClick={() => { setErro(''); setHora(h); }}>
                            {h}
                          </button>
                        ))}
                      </div>
                    </section>
                  )
              )}
              {!!livres?.length && <p className={estilos.fraco}>Só aparecem os horários realmente livres.</p>}
            </>
          )}

          {atual === 'dados' && (
            <form id="dados" className={estilos.formulario} onSubmit={confirmar} noValidate>
              <h1>Só falta se identificar</h1>
              <label>
                Seu nome
                <input value={nome} maxLength={60} autoComplete="name" onChange={(e) => { setErro(''); setNome(e.target.value); }} />
              </label>
              <label>
                Seu WhatsApp
                <input value={fone} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(11) 90000-0000" onChange={(e) => { setErro(''); setFone(telefone(e.target.value)); }} />
              </label>
              <label>
                Observação (opcional)
                <input value={obs} maxLength={200} onChange={(e) => setObs(e.target.value)} />
              </label>
              {pessoa ? cartaoPessoa(pessoa.name, pessoa.photo) : null}
              {resumo([
                ...(pessoa ? [] : [['Com', 'Qualquer um'] as [string, string]]),
                ...linhas(escolhidos.map((s) => s.name), data, hora, total),
              ])}
            </form>
          )}

          {atual === 'pronto' && marcado && (
            <>
              <h1 className={estilos.bom}>Horário marcado!</h1>
              {cartaoPessoa(marcado.professional.name, marcado.professional.photo)}
              {resumo(linhas(marcado.services, marcado.date, marcado.time, marcado.price))}
              <p className={estilos.fraco}>
                {business.whatsapp ? 'Você vai receber a confirmação e o lembrete no WhatsApp.' : 'Anote o dia e a hora.'}
              </p>
            </>
          )}

          {atual === 'fim' && marcado && (
            <div className={estilos.fim}>
              <span className={estilos.certo} aria-hidden="true">✓</span>
              <h1>Tudo certo, {nome}!</h1>
              <p>
                Seu horário é <strong>{diaDaSemana(marcado.date)}, {diaMes(marcado.date)} às {marcado.time}</strong>, com {marcado.professional.name}.
              </p>
              <div className={estilos.extras}>
                <button
                  type="button"
                  onClick={() =>
                    salvarNaAgenda(
                      `${marcado.services.join(' + ')} · ${business.name}`,
                      business.address,
                      marcado.date,
                      marcado.time,
                      escolhidos.reduce((t, s) => t + s.duration, 0)
                    )
                  }
                >
                  Salvar na agenda
                </button>
                {business.address && (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}`} target="_blank" rel="noreferrer">
                    Como chegar
                  </a>
                )}
              </div>
              <p className={estilos.fraco}>Pode fechar esta página.</p>
            </div>
          )}

          {erro && <p className={estilos.ruim} role="alert">{erro}</p>}
        </div>

        {atual !== 'fim' && (
        <footer className={`${estilos.rodape} ${atual === 'pronto' ? estilos.tres : ''}`}>
          {atual === 'servico' && (
            <button type="button" className={estilos.principal} disabled={!servicos.length || !capazes.length} onClick={() => (unico ? irParaQuando() : ir('quem'))}>
              Continuar{servicos.length ? ` · R$ ${dinheiroDe(total)}` : ''}
            </button>
          )}
          {atual === 'quem' && (
            <button type="button" className={estilos.principal} disabled={!quem} onClick={irParaQuando}>
              Continuar
            </button>
          )}
          {atual === 'quando' && (
            <button type="button" className={estilos.principal} disabled={!hora} onClick={() => ir('dados')}>
              Continuar
            </button>
          )}
          {atual === 'dados' && (
            <button type="submit" form="dados" className={estilos.principal} disabled={ocupado}>
              {ocupado ? 'Marcando…' : 'Confirmar agendamento'}
            </button>
          )}
          {atual === 'pronto' && (
            <>
              {marcado?.manage && <a href={marcado.manage}>Cancelar horário</a>}
              <button type="button" className={marcado?.manage ? undefined : estilos.inteiro} onClick={outro}>
                Marcar outro
              </button>
              <button type="button" className={`${estilos.principal} ${estilos.inteiro}`} onClick={finalizar}>
                Finalizar
              </button>
            </>
          )}
        </footer>
        )}
      </div>
    </main>
  );
}
