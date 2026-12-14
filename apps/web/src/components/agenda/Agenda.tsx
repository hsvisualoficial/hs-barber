'use client';

import Link from 'next/link';
import { CSSProperties, useCallback, useEffect, useState } from 'react';
import { usePapel } from '@/lib/papel';
import { Foto } from '@/components/clientes/Clientes';
import { chamar, useAviso, useDados } from '@/components/cadastro/comum';
import base from '../clientes/Clientes.module.css';
import estilos from './Agenda.module.css';
import { agora, hoje, minutos, porExtenso, relogio, somar } from './datas';
import { Bloqueio, Dia, Horario, SITUACAO } from './tipos';
import { FormHorario, Inicio } from './FormHorario';
import { Detalhe } from './Detalhe';
import { FormBloqueio, VerBloqueio } from './Outros';

/** Altura de meia hora na grade do computador. */
const LINHA = 36;

type Painel =
  | { tipo: 'novo'; inicio: Inicio }
  | { tipo: 'detalhe'; horario: Horario }
  | { tipo: 'bloquear' }
  | { tipo: 'bloqueio'; bloqueio: Bloqueio }
  | null;

export function Agenda() {
  const [data, setData] = useState(hoje);
  const [painel, setPainel] = useState<Painel>(null);
  const [escolhido, setEscolhido] = useState('');
  const [aviso, setAviso] = useAviso();
  const { colaborador } = usePapel();
  // Bloqueios são do dono; o colaborador só vê.
  const verBloqueio = (bloqueio: Bloqueio) => !colaborador && setPainel({ tipo: 'bloqueio', bloqueio });
  const buscar = useCallback(() => chamar<Dia>(`/api/agenda?date=${data}`), [data]);
  const { dados, erro, carregar } = useDados(buscar);

  const dia = dados?.date === data ? dados : null;
  const fechar = useCallback(() => setPainel(null), []);
  const salvou = (texto: string) => {
    setPainel(null);
    setAviso(texto);
    carregar();
  };

  const pros = dia?.professionals ?? [];
  const horarios = dia?.appointments ?? [];
  const pro = pros.find((p) => p.id === escolhido) ?? pros[0];
  const contar = (s: Horario['status']) => horarios.filter((h) => h.status === s).length;
  const previsto = horarios.filter((h) => h.status !== 'NO_SHOW').reduce((t, h) => t + h.price, 0);
  const passou = (inicio: number) => data < hoje() || (data === hoje() && inicio < minutos(agora()) - 30);

  const numeros: [string, string | number][] = [
    ['Marcados', horarios.length],
    ['Confirmados', contar('CONFIRMED')],
    ['Concluído', contar('COMPLETED')],
    ['Previsto no dia', `R$ ${previsto.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`],
  ];

  const novo = (inicio: Partial<Inicio> = {}) =>
    setPainel({ tipo: 'novo', inicio: { data: data < hoje() ? hoje() : data, ...inicio } });

  const etiqueta = (h: Horario) => (
    <span className={`${estilos.etiqueta} ${estilos[SITUACAO[h.status].classe]}`}>{SITUACAO[h.status].nome}</span>
  );

  /* Faixa de horas: o expediente, esticado se houver horário marcado fora dele. */
  const inicios = [...horarios.map((h) => minutos(h.time)), minutos(dia?.hours.startTime ?? '09:00')];
  const fins = [...horarios.map((h) => minutos(h.end)), minutos(dia?.hours.endTime ?? '18:00')];
  const abre = Math.floor(Math.min(...inicios) / 30) * 30;
  const fecha = Math.ceil(Math.max(...fins) / 30) * 30;
  const linhas = Array.from({ length: (fecha - abre) / 30 }, (_, i) => abre + i * 30);

  const posicao = (de: string, ate: string): CSSProperties => ({
    top: ((minutos(de) - abre) / 30) * LINHA + 1,
    height: Math.max(((minutos(ate) - minutos(de)) / 30) * LINHA - 2, 17),
  });
  const cruza = (a: { time: string; end: string }, b: { time: string; end: string }) =>
    minutos(a.time) < minutos(b.end) && minutos(a.end) > minutos(b.time);

  const almoco =
    dia?.hours.breakStart && dia.hours.breakEnd ? { time: dia.hours.breakStart, end: dia.hours.breakEnd } : null;

  function coluna(professionalId: string) {
    const meus = horarios.filter((h) => h.professionalId === professionalId);
    const vivos = meus.filter((h) => h.status !== 'NO_SHOW');
    const bloqueios = (dia?.blocks ?? []).filter((b) => !b.professionalId || b.professionalId === professionalId);
    return { meus, vivos, bloqueios };
  }

  /* Lista do celular: clientes, pausas e os intervalos livres, em ordem. */
  function lista(professionalId: string) {
    const { meus, vivos, bloqueios } = coluna(professionalId);
    const itens = [
      ...meus.map((h) => ({ inicio: minutos(h.time), fim: minutos(h.end), horario: h, bloqueio: null, almoco: false })),
      ...bloqueios.map((b) => ({ inicio: minutos(b.time), fim: minutos(b.end), horario: null, bloqueio: b, almoco: false })),
      ...(almoco
        ? [{ inicio: minutos(almoco.time), fim: minutos(almoco.end), horario: null, bloqueio: null, almoco: true }]
        : []),
    ].sort((a, b) => a.inicio - b.inicio);

    const ocupado = [
      ...vivos.map((h) => [minutos(h.time), minutos(h.end)]),
      ...itens.filter((i) => !i.horario).map((i) => [i.inicio, i.fim]),
    ].sort((a, b) => a[0] - b[0]);
    const livres: { inicio: number; fim: number }[] = [];
    let ate = minutos(dia!.hours.startTime);
    for (const [de, fim] of [...ocupado, [minutos(dia!.hours.endTime), minutos(dia!.hours.endTime)]]) {
      if (de - ate >= 15) livres.push({ inicio: ate, fim: de });
      ate = Math.max(ate, fim);
    }

    return [...itens, ...livres.map((l) => ({ ...l, horario: null, bloqueio: null, almoco: false, livre: true }))].sort(
      (a, b) => a.inicio - b.inicio
    );
  }

  /* A própria data abre o calendário. */
  const seletor = (
    <span className={estilos.seletor}>
      {porExtenso(data)} <span aria-hidden="true">▾</span>
      <input
        type="date"
        value={data}
        onChange={(e) => e.target.value && setData(e.target.value)}
        onClick={(e) => e.currentTarget.showPicker?.()}
        aria-label="Ir para o dia"
      />
    </span>
  );

  // "Marcar horário", vindo do Início, já abre o formulário.
  const pronto = !!dia;
  useEffect(() => {
    if (!pronto || !window.location.search.includes('novo=1')) return;
    window.history.replaceState(null, '', '/agenda');
    setPainel({ tipo: 'novo', inicio: { data: hoje() } });
  }, [pronto]);

  const fechado = dia && !dia.hours.open && !horarios.length;

  return (
    <div className={base.pagina}>
      <div className={estilos.cabecalho}>
        <div>
          <h1>Agenda</h1>
          <div className={estilos.dataCelular}>{seletor}</div>
        </div>
      </div>

      <div className={estilos.topo}>
        <div className={estilos.navegacao}>
          <button type="button" className={base.secundario} onClick={() => setData(somar(data, -1))} aria-label="Dia anterior">
            <span aria-hidden="true">‹</span>
            <span className={estilos.soCelular}>&nbsp;Anterior</span>
          </button>
          <button type="button" className={base.secundario} onClick={() => setData(hoje())}>
            Hoje
          </button>
          <button type="button" className={base.secundario} onClick={() => setData(somar(data, 1))} aria-label="Próximo dia">
            <span className={estilos.soCelular}>Próximo&nbsp;</span>
            <span aria-hidden="true">›</span>
          </button>
          <div className={estilos.dataComputador}>{seletor}</div>
        </div>

        <div className={estilos.numeros}>
          {numeros.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <strong>{dia ? valor : '–'}</strong>
              <span>{rotulo}</span>
            </div>
          ))}
        </div>

        <div className={estilos.acoes}>
          <button type="button" className={`${base.primario} ${estilos.novo}`} onClick={() => novo()} disabled={!dia}>
            + Novo horário
          </button>
          {!colaborador && (
            <>
              <Link className={base.secundario} href="/estabelecimento?aba=horarios">
                Horários
              </Link>
              <button type="button" className={base.secundario} onClick={() => setPainel({ tipo: 'bloquear' })} disabled={!dia}>
                Bloquear horário
              </button>
            </>
          )}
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
      {!dia && !erro && <p className={base.vazio}>Carregando…</p>}
      {fechado && <p className={base.vazio}>Fechado neste dia.</p>}

      {dia && !fechado && (
        <>
          <div className={estilos.legenda}>
            {Object.values(SITUACAO).map((s) => (
              <span key={s.nome} className={`${estilos.etiqueta} ${estilos[s.classe]}`}>
                {s.nome}
              </span>
            ))}
          </div>

          <div className={estilos.grade} style={{ '--colunas': pros.length } as CSSProperties}>
            <div className={estilos.gradeTopo}>
              <span />
              {pros.map((p) => (
                <div key={p.id}>
                  <Foto nome={p.name} foto={p.photo} />
                  <strong>{p.name}</strong>
                </div>
              ))}
            </div>
            <div className={estilos.gradeCorpo}>
              <div>
                {linhas.map((m) => (
                  <span key={m} className={estilos.hora}>
                    {relogio(m)}
                  </span>
                ))}
              </div>
              {pros.map((p) => {
                const { meus, vivos, bloqueios } = coluna(p.id);
                return (
                  <div key={p.id} className={estilos.coluna}>
                    {linhas.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={estilos.vaga}
                        tabIndex={-1}
                        aria-label={`Marcar ${relogio(m)} com ${p.name}`}
                        onClick={() => novo({ professionalId: p.id, time: relogio(m) })}
                        disabled={passou(m) || !p.active}
                      />
                    ))}
                    {almoco && (
                      <div className={estilos.pausa} style={posicao(almoco.time, almoco.end)}>
                        <b>Almoço</b> {almoco.time} às {almoco.end}
                      </div>
                    )}
                    {bloqueios.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className={estilos.pausa}
                        style={posicao(b.time, b.end)}
                        onClick={() => verBloqueio(b)}
                      >
                        <b>Bloqueado</b> {b.reason}
                      </button>
                    ))}
                    {meus.map((h) => {
                      const dividido =
                        h.status === 'NO_SHOW'
                          ? vivos.some((o) => cruza(o, h)) && estilos.direita
                          : meus.some((o) => o.status === 'NO_SHOW' && cruza(o, h)) && estilos.esquerda;
                      const curto = minutos(h.end) - minutos(h.time) <= 30;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          className={`${estilos.bloco} ${curto ? estilos.curto : ''} ${estilos[SITUACAO[h.status].classe]} ${dividido || ''}`}
                          style={posicao(h.time, h.end)}
                          title={`${h.time} · ${h.client.name} · ${h.services.join(' + ')} · ${SITUACAO[h.status].nome}`}
                          onClick={() => setPainel({ tipo: 'detalhe', horario: h })}
                        >
                          <b>{h.client.name}</b>
                          <span>{h.services.join(' + ')}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          <div className={estilos.celular}>
            {pros.length > 1 && (
              <div className={estilos.pros} role="group" aria-label="Profissional">
                {pros.map((p) => (
                  <button key={p.id} type="button" aria-pressed={p.id === pro?.id} onClick={() => setEscolhido(p.id)}>
                    {p.name}
                  </button>
                ))}
              </div>
            )}
            {pro && (
              <ul className={estilos.lista}>
                {lista(pro.id).map((i) => {
                  if (i.horario) {
                    const h = i.horario;
                    return (
                      <li key={h.id}>
                        <button
                          type="button"
                          className={`${estilos.linha} ${estilos[`borda_${SITUACAO[h.status].classe}`]}`}
                          onClick={() => setPainel({ tipo: 'detalhe', horario: h })}
                        >
                          <b>{h.time}</b>
                          <span className={estilos.texto}>
                            <strong>{h.client.name}</strong>
                            <span>{h.services.join(' + ')}</span>
                          </span>
                          {etiqueta(h)}
                        </button>
                      </li>
                    );
                  }
                  if (i.almoco) {
                    return (
                      <li key="almoco" className={estilos.parado}>
                        <span>{relogio(i.inicio)}</span>
                        <span>Almoço até {relogio(i.fim)}</span>
                      </li>
                    );
                  }
                  if (i.bloqueio) {
                    const b = i.bloqueio;
                    return (
                      <li key={b.id}>
                        <button type="button" className={estilos.parado} onClick={() => verBloqueio(b)}>
                          <span>{b.time}</span>
                          <span>
                            {b.reason} até {b.end}
                          </span>
                        </button>
                      </li>
                    );
                  }
                  const pode = !passou(i.fim - 30) && pro.active;
                  const comeco = data === hoje() ? Math.max(i.inicio, Math.ceil(minutos(agora()) / 30) * 30) : i.inicio;
                  return (
                    <li key={`livre-${i.inicio}`}>
                      <button
                        type="button"
                        className={estilos.livre}
                        disabled={!pode}
                        onClick={() => novo({ professionalId: pro.id, time: relogio(Math.min(comeco, i.fim - 15)) })}
                      >
                        <span>{relogio(i.inicio)}</span>
                        <span>Livre até {relogio(i.fim)}</span>
                        <span>{pode ? '+ Marcar' : ''}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {aviso && (
        <p className={base.aviso} role="status">
          {aviso}
        </p>
      )}

      {painel?.tipo === 'novo' && dia && (
        <FormHorario dia={dia} inicio={painel.inicio} aoFechar={fechar} aoSalvar={salvou} />
      )}
      {painel?.tipo === 'detalhe' && dia && (
        <Detalhe
          dia={dia}
          horario={painel.horario}
          aoFechar={fechar}
          aoSalvar={salvou}
          aoMudar={carregar}
          aoRemarcar={(inicio) => setPainel({ tipo: 'novo', inicio })}
        />
      )}
      {painel?.tipo === 'bloquear' && dia && <FormBloqueio dia={dia} aoFechar={fechar} aoSalvar={salvou} />}
      {painel?.tipo === 'bloqueio' && dia && (
        <VerBloqueio dia={dia} bloqueio={painel.bloqueio} aoFechar={fechar} aoSalvar={salvou} />
      )}
    </div>
  );
}
