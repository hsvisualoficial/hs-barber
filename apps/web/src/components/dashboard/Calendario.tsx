'use client';

/** Escolha de um período: toque no dia inicial e depois no final. */
import { useState } from 'react';
import { completa, somar } from '../agenda/datas';
import estilos from './Dashboard.module.css';

const SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const mesSeguinte = (mes: string, passo: 1 | -1) =>
  somar(`${mes}-15`, passo * 30).slice(0, 7);

export function Calendario(props: {
  inicio: string;
  fim: string;
  hoje: string;
  aoMudar: (inicio: string, fim: string) => void;
}) {
  const { inicio, fim, hoje } = props;
  const [mes, setMes] = useState((fim || inicio || hoje).slice(0, 7));
  const primeiro = `${mes}-01`;
  const vazios = (new Date(`${primeiro}T12:00:00Z`).getUTCDay() + 6) % 7;
  const dias: string[] = [];
  for (let d = primeiro; d.startsWith(mes); d = somar(d, 1)) dias.push(d);
  const nome = new Date(`${primeiro}T12:00:00Z`).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  function tocar(d: string) {
    // Com o período já fechado (ou antes do início), o toque começa de novo.
    if (!inicio || fim || d < inicio) props.aoMudar(d, '');
    else props.aoMudar(inicio, d);
  }

  return (
    <div className={estilos.calendario}>
      <div className={estilos.pontas}>
        <div className={!inicio || fim ? estilos.vez : undefined}>
          <span>Início</span>
          <strong>{inicio ? completa(inicio) : 'Toque no dia'}</strong>
        </div>
        <div className={inicio && !fim ? estilos.vez : undefined}>
          <span>Fim</span>
          <strong>{fim ? completa(fim) : inicio ? 'Toque no dia' : '—'}</strong>
        </div>
      </div>
      <div className={estilos.mes}>
        <button type="button" aria-label="Mês anterior" onClick={() => setMes(mesSeguinte(mes, -1))}>
          ‹
        </button>
        <strong aria-live="polite">{nome}</strong>
        <button
          type="button"
          aria-label="Próximo mês"
          disabled={mes >= hoje.slice(0, 7)}
          onClick={() => setMes(mesSeguinte(mes, 1))}
        >
          ›
        </button>
      </div>
      <div className={estilos.dias}>
        {SEMANA.map((s) => (
          <span key={s}>{s}</span>
        ))}
        {Array.from({ length: vazios }, (_, i) => (
          <span key={i} />
        ))}
        {dias.map((d) => {
          const ponta = d === inicio || d === fim;
          const meio = fim && d > inicio && d < fim;
          return (
            <button
              key={d}
              type="button"
              disabled={d > hoje}
              aria-pressed={ponta || Boolean(meio)}
              aria-label={completa(d)}
              className={ponta ? estilos.ponta : meio ? estilos.meio : undefined}
              onClick={() => tocar(d)}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
