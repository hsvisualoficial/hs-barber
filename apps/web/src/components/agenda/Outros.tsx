'use client';

import { useState } from 'react';
import { chamar, Escolhas, Gaveta } from '@/components/cadastro/comum';
import estilos from './Agenda.module.css';
import { minutos, porExtenso } from './datas';
import { Bloqueio, Dia } from './tipos';

type Fechar = { aoFechar: () => void; aoSalvar: (aviso: string) => void };

const MOTIVOS = ['Almoço', 'Folga', 'Compromisso', 'Outro'];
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
