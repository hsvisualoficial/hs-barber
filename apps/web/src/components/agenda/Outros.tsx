'use client';

import { useEffect, useState } from 'react';
import { alternar, chamar, Escolhas, Gaveta } from '@/components/cadastro/comum';
import estilos from './Agenda.module.css';
import { minutos, porExtenso } from './datas';
import { Bloqueio, Dia } from './tipos';

type Fechar = { aoFechar: () => void; aoSalvar: (aviso: string) => void };

const MOTIVOS = ['Almoço', 'Folga', 'Compromisso', 'Outro'];
const SEMANA: [string, string][] = [
  ['MONDAY', 'Seg'], ['TUESDAY', 'Ter'], ['WEDNESDAY', 'Qua'], ['THURSDAY', 'Qui'],
  ['FRIDAY', 'Sex'], ['SATURDAY', 'Sáb'], ['SUNDAY', 'Dom'],
];

function useEnvio() {
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function enviar(acao: () => Promise<unknown>, depois: () => void) {
    setOcupado(true);
    setErro('');
    try {
      await acao();
      depois();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return { erro, setErro, ocupado, enviar };
}

export function FormBloqueio({ dia, aoFechar, aoSalvar }: { dia: Dia } & Fechar) {
  const pros = dia.professionals.filter((p) => p.active);
  const [quem, setQuem] = useState(pros.length > 1 ? '' : 'todos');
  const [motivo, setMotivo] = useState('');
  const [data, setData] = useState(dia.date);
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [semanal, setSemanal] = useState(false);
  const { erro, setErro, ocupado, enviar } = useEnvio();

  function salvar() {
    if (!quem) return setErro('Escolha de quem é o bloqueio.');
    if (!motivo) return setErro('Escolha o motivo.');
    if (!de || !ate || de >= ate) return setErro('Confira o horário: o fim vem depois do começo.');
    const marcados =
      data === dia.date
        ? dia.appointments.filter(
            (h) =>
              h.status !== 'NO_SHOW' &&
              (quem === 'todos' || h.professionalId === quem) &&
              minutos(h.time) < minutos(ate) &&
              minutos(h.end) > minutos(de)
          ).length
        : 0;
    enviar(
      () =>
        chamar('/api/agenda/blocks', {
          method: 'POST',
          body: JSON.stringify({
            professionalId: quem === 'todos' ? null : quem,
            date: data,
            startTime: de,
            endTime: ate,
            reason: motivo,
            weekly: semanal,
          }),
        }),
      () =>
        aoSalvar(
          marcados ? `Bloqueado. Atenção: ${marcados} horário(s) já marcado(s) nesse período.` : 'Horário bloqueado.'
        )
    );
  }

  return (
    <Gaveta titulo="Bloquear horário" salvar="Bloquear" erro={erro} ocupado={ocupado} aoFechar={aoFechar} aoSalvar={salvar}>
      <Escolhas
        titulo="De quem"
        colunas={4}
        opcoes={[...pros.map((p) => ({ id: p.id, nome: p.name })), { id: 'todos', nome: 'Todos' }]}
        marcadas={[quem]}
        aoTocar={setQuem}
      />
      <Escolhas titulo="Motivo" opcoes={MOTIVOS.map((m) => ({ id: m, nome: m }))} marcadas={[motivo]} aoTocar={setMotivo} />
      <label>
        Dia
        <input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
      </label>
      <div className={estilos.par}>
        <label>
          Das
          <input type="time" value={de} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label>
          Até
          <input type="time" value={ate} onChange={(e) => setAte(e.target.value)} />
        </label>
      </div>
      <Escolhas
        titulo="Repetir"
        opcoes={[{ id: 'um', nome: 'Só este dia' }, { id: 'toda', nome: 'Toda semana' }]}
        marcadas={[semanal ? 'toda' : 'um']}
        aoTocar={(id) => setSemanal(id === 'toda')}
      />
    </Gaveta>
  );
}

export function VerBloqueio({ dia, bloqueio: b, aoFechar, aoSalvar }: { dia: Dia; bloqueio: Bloqueio } & Fechar) {
  const { erro, ocupado, enviar } = useEnvio();
  const quem = dia.professionals.find((p) => p.id === b.professionalId)?.name ?? 'Todos';
  return (
    <Gaveta
      titulo="Horário bloqueado"
      salvar="Liberar horário"
      erro={erro}
      ocupado={ocupado}
      aoFechar={aoFechar}
      aoSalvar={() =>
        enviar(
          () => chamar(`/api/agenda/blocks/${b.id}`, { method: 'DELETE' }),
          () => aoSalvar('Horário liberado.')
        )
      }
    >
      <dl className={estilos.dados}>
        <div><dt>Motivo</dt><dd>{b.reason}</dd></div>
        <div><dt>De quem</dt><dd>{quem}</dd></div>
        <div><dt>Quando</dt><dd>{porExtenso(dia.date)}, {b.time} às {b.end}</dd></div>
        <div><dt>Repete</dt><dd>{b.weekly ? 'Toda semana' : 'Só este dia'}</dd></div>
      </dl>
      {b.weekly && <p className={estilos.ajuda}>Liberar tira o bloqueio de todas as semanas.</p>}
    </Gaveta>
  );
}

interface Expediente {
  days: string[];
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
}

export function FormHorarios({ aoFechar, aoSalvar }: Fechar) {
  const [h, setH] = useState<Expediente | null>(null);
  const { erro, setErro, ocupado, enviar } = useEnvio();

  useEffect(() => {
    chamar<Expediente>('/api/agenda/hours').then(setH).catch((e) => setErro((e as Error).message));
  }, [setErro]);

  const campo = (rotulo: string, chave: 'startTime' | 'endTime' | 'breakStart' | 'breakEnd') => (
    <label>
      {rotulo}
      <input type="time" value={h?.[chave] ?? ''} onChange={(e) => setH((a) => a && { ...a, [chave]: e.target.value || null })} />
    </label>
  );

  function salvar() {
    if (!h) return;
    if (!h.days.length) return setErro('Marque pelo menos um dia.');
    if (!h.startTime || !h.endTime || h.startTime >= h.endTime) return setErro('Confira a hora de abrir e de fechar.');
    enviar(
      () => chamar('/api/agenda/hours', { method: 'PUT', body: JSON.stringify(h) }),
      () => aoSalvar('Horários salvos.')
    );
  }

  return (
    <Gaveta titulo="Horários de funcionamento" erro={erro} ocupado={ocupado || !h} aoFechar={aoFechar} aoSalvar={salvar}>
      <p className={estilos.ajuda}>Os horários livres da agenda seguem o que estiver aqui. Sem almoço? Deixe os dois campos vazios.</p>
      {h && (
        <>
          <Escolhas
            titulo="Dias em que abre"
            colunas={4}
            opcoes={SEMANA.map(([id, nome]) => ({ id, nome }))}
            marcadas={h.days}
            aoTocar={(id) => setH({ ...h, days: alternar(h.days, id) })}
          />
          <div className={estilos.par}>
            {campo('Abre às', 'startTime')}
            {campo('Fecha às', 'endTime')}
          </div>
          <div className={estilos.par}>
            {campo('Almoço das', 'breakStart')}
            {campo('Até', 'breakEnd')}
          </div>
        </>
      )}
    </Gaveta>
  );
}
