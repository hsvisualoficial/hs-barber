'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { completa, curta, hoje as hojeBrasilia, porExtenso, reais, somar } from '../agenda/datas';
import { chamar, Gaveta } from '../cadastro/comum';
import { iniciais, linkWhatsApp } from '../clientes/Clientes';
import base from '../clientes/Clientes.module.css';
import { Calendario } from './Calendario';
import { ResumoDinheiro } from './ResumoDinheiro';
import estilos from './Dashboard.module.css';

interface Totais {
  revenue: number;
  appointments: number;
  averageTicket: number;
  newClients: number;
}

interface Resumo {
  totals: Totais & { newThisWeek: number };
  previous: Totais;
  agenda: { id: string; time: string; client: string; services: string; professional: string; status: string }[];
  toCall: { total: number; list: { id: string; name: string; phone: string; reason: string }[] };
  chart: { step: 'day' | 'week' | 'month'; points: { date: string; total: number }[] };
  forecast: { done: number; booked: number; total: number };
  services: { id: string; name: string; count: number; revenue: number; color: number }[];
  team: { id: string; name: string; count: number; revenue: number; color: number }[];
  steps: { business: boolean; services: boolean; team: boolean; appointment: boolean; whatsapp: boolean } | null;
}

/** Cores padrão de gráfico, em ordem fixa: cada serviço e pessoa mantém a sua. */
const CORES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const cor = (i: number) => CORES[Math.max(0, i) % CORES.length];

const SITUACAO: Record<string, [string, string]> = {
  PENDING: ['Pendente', estilos.pendente],
  CONFIRMED: ['Confirmado', estilos.confirmado],
  COMPLETED: ['Concluído', estilos.concluido],
  NO_SHOW: ['Faltou', estilos.faltou],
};

type Atalho = 'hoje' | 'semana' | 'mes' | 'passado' | 'datas';
const ATALHOS: [Atalho, string][] = [
  ['hoje', 'Hoje'],
  ['semana', 'Semana'],
  ['mes', 'Mês'],
  ['passado', 'Mês passado'],
];

function periodo(atalho: Atalho, hoje: string): [string, string] {
  const mes = `${hoje.slice(0, 7)}-01`;
  if (atalho === 'hoje') return [hoje, hoje];
  if (atalho === 'semana') return [somar(hoje, -((new Date(`${hoje}T12:00:00Z`).getUTCDay() + 6) % 7)), hoje];
  if (atalho === 'passado') {
    const fim = somar(mes, -1);
    return [`${fim.slice(0, 7)}-01`, fim];
  }
  return [mes, hoje];
}

/** Variação em relação ao período anterior do mesmo tamanho. */
function Variacao({ agora, antes }: { agora: number; antes: number }) {
  if (!antes) return <small>sem base anterior</small>;
  const p = Math.round(((agora - antes) / antes) * 100);
  return (
    <small className={p > 0 ? estilos.subiu : p < 0 ? estilos.caiu : undefined}>
      {p > 0 ? '▲ ' : p < 0 ? '▼ ' : ''}
      {Math.abs(p)}% vs. anterior
    </small>
  );
}

const rotuloDia = (data: string, passo: string, poucos: boolean) => {
  if (passo === 'month') {
    return new Date(`${data}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '');
  }
  if (passo === 'week' || !poucos) return passo === 'week' ? curta(data) : String(Number(data.slice(8)));
  const dia = new Date(`${data}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' });
  return dia.charAt(0).toUpperCase() + dia.slice(1).replace('.', '');
};

function Grafico({ chart }: { chart: Resumo['chart'] }) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const { points, step } = chart;
  const maior = Math.max(...points.map((p) => p.total), 1);
  const poucos = points.length <= 8;
  // Com muitas barras, só alguns dias ganham rótulo para não embolar.
  const salto = poucos ? 1 : Math.ceil(points.length / 7);
  const ponto = points.find((p) => p.date === escolhido) ?? points.reduce((a, b) => (b.total > a.total ? b : a), points[0]);
  const quando = (d: string) =>
    step === 'month' ? rotuloDia(d, step, false) : step === 'week' ? `Semana de ${curta(d)}` : curta(d);

  return (
    <>
      <p className={estilos.destaque}>
        {ponto && ponto.total > 0 ? (
          <>
            {quando(ponto.date)}: <strong>{reais(ponto.total)}</strong>
          </>
        ) : (
          'Sem atendimentos concluídos'
        )}
      </p>
      <div className={estilos.barras}>
        {points.map((p, i) => (
          <button
            key={p.date}
            type="button"
            aria-label={`${quando(p.date)}: ${reais(p.total)}`}
            title={`${quando(p.date)}: ${reais(p.total)}`}
            aria-pressed={p.date === ponto?.date}
            onClick={() => setEscolhido(p.date)}
            onMouseEnter={() => setEscolhido(p.date)}
          >
            {poucos && <small>{Math.round(p.total).toLocaleString('pt-BR')}</small>}
            <i style={{ height: p.total ? Math.max(4, Math.round((p.total / maior) * 120)) : 2 }} />
            <span>{i % salto === 0 ? rotuloDia(p.date, step, poucos) : ' '}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function Lista({ itens, vazio }: { itens: Resumo['services']; vazio: string }) {
  if (!itens.length) return <p className={estilos.nada}>{vazio}</p>;
  const maior = Math.max(...itens.map((i) => i.revenue), 1);
  return (
    <ul className={estilos.lista}>
      {itens.map((i) => (
        <li key={i.id}>
          <div>
            <strong>{i.name}</strong>
            <span>
              {i.count} · {reais(i.revenue)}
            </span>
          </div>
          <div className={estilos.trilho}>
            <i style={{ width: `${Math.round((i.revenue / maior) * 100)}%`, background: cor(i.color) }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Passos({ passos }: { passos: NonNullable<Resumo['steps']> }) {
  const itens: [string, boolean, string | null][] = [
    ['Meu estabelecimento', passos.business, '/estabelecimento'],
    ['Serviços', passos.services, '/servicos'],
    ['Equipe', passos.team, '/equipe'],
    ['Primeiro horário', passos.appointment, '/agenda'],
    ['WhatsApp', passos.whatsapp, null],
  ];
  const feitos = itens.filter(([, feito]) => feito).length;
  return (
    <section className={estilos.cartao}>
      <header>
        <h2>Primeiros passos</h2>
        <span>{feitos} de 5</span>
      </header>
      <div className={estilos.trilho}>
        <i style={{ width: `${feitos * 20}%`, background: '#b30f1b' }} />
      </div>
      <ul className={estilos.passos}>
        {itens.map(([nome, feito, destino]) => (
          <li key={nome}>
            <span className={feito ? estilos.marcado : estilos.marca} aria-hidden="true">
              {feito ? '✓' : ''}
            </span>
            <strong>{nome}</strong>
            {!feito && destino ? (
              <Link href={destino} className={estilos.fazer}>
                Fazer agora
              </Link>
            ) : (
              <span className={estilos.parado}>{feito ? 'Feito' : 'Em breve'}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Dashboard() {
  const hoje = hojeBrasilia();
  const [atalho, setAtalho] = useState<Atalho>('mes');
  const [datas, setDatas] = useState<[string, string]>(() => periodo('mes', hoje));
  const [rascunho, setRascunho] = useState<[string, string] | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [ocupado, setOcupado] = useState(true);
  const [erro, setErro] = useState('');
  const pedido = useRef(0);
  const [de, ate] = datas;

  const carregar = useCallback(async () => {
    const meu = ++pedido.current;
    setOcupado(true);
    setErro('');
    try {
      const dados = await chamar<Resumo>(`/api/analytics/overview?from=${de}&to=${ate}`);
      // Só vale a resposta do último período escolhido.
      if (meu === pedido.current) setResumo(dados);
    } catch (e) {
      if (meu === pedido.current) {
        setResumo(null);
        setErro((e as Error).message);
      }
    } finally {
      if (meu === pedido.current) setOcupado(false);
    }
  }, [de, ate]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const fecharCalendario = useCallback(() => setRascunho(null), []);

  function escolher(a: Atalho) {
    setAtalho(a);
    setDatas(periodo(a, hoje));
  }

  function aplicar() {
    if (!rascunho?.[0]) return;
    const [inicio, fim] = rascunho;
    setDatas([inicio, fim || inicio]);
    setAtalho('datas');
    setRascunho(null);
  }

  async function exportar() {
    if (!resumo) return;
    const { exportToExcel } = await import('@/lib/export');
    const t = resumo.totals;
    exportToExcel(
      {
        headers: ['Item', 'Quantidade', 'Valor (R$)'],
        rows: [
          [`Período: ${completa(de)} a ${completa(ate)}`, '', ''],
          ['Faturamento', t.appointments, t.revenue],
          ['Ticket médio', '', t.averageTicket],
          ['Clientes novos', t.newClients, ''],
          ...resumo.services.map((s) => [`Serviço: ${s.name}`, s.count, s.revenue]),
          ...resumo.team.map((m) => [`Equipe: ${m.name}`, m.count, m.revenue]),
          ...resumo.chart.points.map((p) => [rotuloDia(p.date, resumo.chart.step, false) + (resumo.chart.step === 'day' ? `/${p.date.slice(5, 7)}` : ''), '', p.total]),
        ],
      },
      { filename: `dashboard_${de}_a_${ate}`, title: 'Dashboard' },
    );
  }

  const nomePeriodo = de === ate ? completa(de) : `${curta(de)} a ${curta(ate)}`;
  const t = resumo?.totals;
  const p = resumo?.previous;
  const mesAtual = new Date(`${hoje}T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' });
  const passos = resumo?.steps;
  const faltaPasso = passos && !(passos.business && passos.services && passos.team && passos.appointment);

  return (
    <div className={`${base.pagina} ${estilos.tela}`}>
      <div className={estilos.topo}>
        <div>
          <h1>Dashboard</h1>
          <p>{porExtenso(hoje)}</p>
        </div>
        <div className={estilos.periodos} role="group" aria-label="Período">
          {ATALHOS.map(([id, nome]) => (
            <button key={id} type="button" className={atalho === id ? base.primario : base.secundario} aria-pressed={atalho === id} onClick={() => escolher(id)}>
              {nome}
            </button>
          ))}
          <button type="button" className={atalho === 'datas' ? base.primario : base.secundario} aria-pressed={atalho === 'datas'} onClick={() => setRascunho(atalho === 'datas' ? datas : ['', ''])}>
            {atalho === 'datas' ? nomePeriodo : 'Escolher datas'}
          </button>
          <button type="button" className={base.secundario} onClick={exportar} disabled={!resumo || ocupado}>
            Exportar Excel
          </button>
        </div>
      </div>

      {erro && (
        <div className={base.falha} role="alert">
          <p>{erro}</p>
          <button type="button" className={base.secundario} onClick={carregar}>
            Tentar de novo
          </button>
        </div>
      )}
      {!resumo && !erro && <p className={base.vazio}>Carregando…</p>}

      {resumo && t && p && (
        <div className={`${estilos.blocos} ${ocupado ? estilos.carregando : ''}`} aria-busy={ocupado}>
          {passos && faltaPasso && <Passos passos={passos} />}

          <div className={estilos.numeros}>
            <div>
              <span>Faturamento</span>
              <strong>{reais(t.revenue)}</strong>
              <Variacao agora={t.revenue} antes={p.revenue} />
            </div>
            <Link href="/agenda">
              <span>Atendimentos</span>
              <strong>{t.appointments}</strong>
              <Variacao agora={t.appointments} antes={p.appointments} />
            </Link>
            <div>
              <span>Ticket médio</span>
              <strong>{reais(t.averageTicket)}</strong>
              <Variacao agora={t.averageTicket} antes={p.averageTicket} />
            </div>
            <Link href="/clientes">
              <span>Clientes novos</span>
              <strong>{t.newClients}</strong>
              <small>{t.newThisWeek} nesta semana</small>
            </Link>
          </div>

          <ResumoDinheiro />

          <div className={estilos.par}>
            <section className={estilos.cartao}>
              <header>
                <h2>Agenda de hoje</h2>
                <span>{resumo.agenda.length === 1 ? '1 horário' : `${resumo.agenda.length} horários`}</span>
              </header>
              {!resumo.agenda.length && <p className={estilos.nada}>Nenhum horário marcado para hoje.</p>}
              <ul className={estilos.linhas}>
                {resumo.agenda.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    <strong className={estilos.hora}>{a.time}</strong>
                    <div>
                      <strong>{a.client}</strong>
                      <span>
                        {a.services} · {a.professional}
                      </span>
                    </div>
                    <em className={SITUACAO[a.status]?.[1]}>{SITUACAO[a.status]?.[0] ?? a.status}</em>
                  </li>
                ))}
              </ul>
              <Link href="/agenda" className={`${base.secundario} ${estilos.pe}`}>
                Ver a agenda completa
              </Link>
            </section>

            <section className={estilos.cartao}>
              <header>
                <h2>Para chamar hoje</h2>
                <span>{resumo.toCall.total === 1 ? '1 pessoa' : `${resumo.toCall.total} pessoas`}</span>
              </header>
              {!resumo.toCall.total && <p className={estilos.nada}>Ninguém para chamar hoje.</p>}
              <ul className={estilos.linhas}>
                {resumo.toCall.list.map((c) => (
                  <li key={c.id}>
                    <b className={base.foto} aria-hidden="true">
                      {iniciais(c.name)}
                    </b>
                    <div>
                      <strong>{c.name}</strong>
                      <span>{c.reason}</span>
                    </div>
                    <a className={`${base.secundario} ${estilos.zap}`} href={linkWhatsApp(c.phone)} target="_blank" rel="noreferrer">
                      WhatsApp
                    </a>
                  </li>
                ))}
              </ul>
              <Link href="/clientes" className={`${base.secundario} ${estilos.pe}`}>
                Ver todos os clientes
              </Link>
            </section>
          </div>

          <div className={estilos.par}>
            <section className={estilos.cartao}>
              <header>
                <h2>Faturamento por {resumo.chart.step === 'day' ? 'dia' : resumo.chart.step === 'week' ? 'semana' : 'mês'}</h2>
                <span>{nomePeriodo}</span>
              </header>
              <Grafico key={`${de}${ate}`} chart={resumo.chart} />
            </section>

            <section className={estilos.cartao}>
              <header>
                <h2>Previsão do mês</h2>
                <span>{mesAtual}</span>
              </header>
              <div className={estilos.medidor} aria-hidden="true">
                {resumo.forecast.total > 0 && (
                  <>
                    <i style={{ flexGrow: resumo.forecast.done, background: '#008a17' }} />
                    <i style={{ flexGrow: resumo.forecast.booked, background: '#f2a600' }} />
                  </>
                )}
              </div>
              <ul className={estilos.valores}>
                <li>
                  <i style={{ background: '#008a17' }} />
                  <span>Já atendido (concluídos)</span>
                  <strong>{reais(resumo.forecast.done)}</strong>
                </li>
                <li>
                  <i style={{ background: '#f2a600' }} />
                  <span>Ainda marcado</span>
                  <strong>{reais(resumo.forecast.booked)}</strong>
                </li>
                <li>
                  <i style={{ background: '#257de0' }} />
                  <span>Previsto para fechar</span>
                  <strong>{reais(resumo.forecast.total)}</strong>
                </li>
              </ul>
            </section>
          </div>

          <div className={estilos.par}>
            <section className={estilos.cartao}>
              <header>
                <h2>Serviços mais feitos</h2>
                <Link href="/servicos">ver todos</Link>
              </header>
              <Lista itens={resumo.services} vazio="Nenhum atendimento concluído neste período." />
            </section>
            <section className={estilos.cartao}>
              <header>
                <h2>Equipe</h2>
                <Link href="/equipe">ver todos</Link>
              </header>
              <Lista itens={resumo.team} vazio="Nenhum atendimento concluído neste período." />
            </section>
          </div>
        </div>
      )}

      {rascunho && (
        <Gaveta titulo="Escolher datas" erro="" ocupado={false} salvar="Aplicar" aoFechar={fecharCalendario} aoSalvar={aplicar}>
          <Calendario inicio={rascunho[0]} fim={rascunho[1]} hoje={hoje} aoMudar={(i, f) => setRascunho([i, f])} />
        </Gaveta>
      )}
    </div>
  );
}
