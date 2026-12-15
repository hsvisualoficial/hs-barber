'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Foto, linkWhatsApp, mostrarTelefone } from '@/components/clientes/Clientes';
import { chamar, Gaveta } from '@/components/cadastro/comum';
import base from '../clientes/Clientes.module.css';
import estilos from './Agenda.module.css';
import { agora, completa, curta, diaDaSemana, hoje, porExtenso, proximoAberto, reais, somar } from './datas';
import { Dia, Horario, SITUACAO, Situacao } from './tipos';
import { Inicio } from './FormHorario';

type Tela = 'resumo' | 'obs' | 'faltou' | 'cancelar' | 'retorno';

export function Detalhe(props: {
  dia: Dia;
  horario: Horario;
  aoFechar: () => void;
  aoSalvar: (aviso: string) => void;
  aoMudar: () => void;
  aoRemarcar: (inicio: Inicio) => void;
}) {
  const { dia, horario: h } = props;
  const router = useRouter();
  const [tela, setTela] = useState<Tela>('resumo');
  const [situacao, setSituacao] = useState<Situacao>(h.status);
  const [obs, setObs] = useState(h.notes);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const pro = dia.professionals.find((p) => p.id === h.professionalId);

  const aberto = situacao === 'PENDING' || situacao === 'CONFIRMED';
  const jaChegou = dia.date < hoje() || (dia.date === hoje() && h.time <= agora());
  const podeConfirmar = situacao === 'PENDING' && !jaChegou;

  const retornoEm = () => {
    const dias = dia.services.filter((s) => h.serviceIds.includes(s.id) && s.returnDays).map((s) => s.returnDays!);
    return dias.length ? Math.min(...dias) : 30;
  };

  async function enviar(caminho: string, metodo: string, corpo: object, depois: () => void) {
    setOcupado(true);
    setErro('');
    try {
      await chamar(`/api/agenda/appointments/${h.id}${caminho}`, { method: metodo, body: JSON.stringify(corpo) });
      depois();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const mudar = (status: Situacao | 'CANCELLED', depois: () => void) =>
    enviar('/status', 'POST', { status }, depois);

  const concluir = () =>
    mudar('COMPLETED', () => {
      if (h.walkIn) return props.aoSalvar('Horário concluído.');
      setSituacao('COMPLETED');
      setTela('retorno');
      props.aoMudar();
    });

  // Contado do dia do atendimento; cai no próximo dia aberto.
  const sugestao = () => {
    const alvo = somar(dia.date, retornoEm());
    return proximoAberto(alvo < hoje() ? hoje() : alvo, dia.hours.openDays);
  };

  const marcarRetorno = () => {
    props.aoRemarcar({
      data: sugestao(),
      time: h.time,
      professionalId: h.professionalId,
      serviceIds: h.serviceIds,
      cliente: { id: h.client.id, name: h.client.name },
    });
  };

  const historico = h.walkIn
    ? 'Sem cadastro'
    : h.client.visits
      ? `${h.client.visits} ${h.client.visits === 1 ? 'visita' : 'visitas'}${h.client.lastVisit ? ` · última em ${completa(h.client.lastVisit)}` : ''}`
      : 'Primeira visita';

  const confirmacao = (texto: string, sim: string, status: Situacao | 'CANCELLED', aviso: string) => (
    <div className={base.confirmar}>
      <p>{texto}</p>
      <div className={base.dupla}>
        <button type="button" className={base.secundario} onClick={() => setTela('resumo')}>Voltar</button>
        <button type="button" className={base.primario} disabled={ocupado} onClick={() => mudar(status, () => props.aoSalvar(aviso))}>
          {sim}
        </button>
      </div>
    </div>
  );

  return (
    <Gaveta titulo="Horário" erro={erro} ocupado={ocupado} aoFechar={props.aoFechar} aoSalvar={() => {}} semRodape>
      <div className={estilos.pessoa}>
        <Foto nome={h.client.name} grande />
        <span className={estilos.texto}>
          <strong>{h.client.name}</strong>
          <span>{h.client.phone ? mostrarTelefone(h.client.phone) : 'Sem telefone'}</span>
        </span>
        <span className={`${estilos.etiqueta} ${estilos[SITUACAO[situacao].classe]}`}>{SITUACAO[situacao].nome}</span>
      </div>

      <dl className={estilos.dados}>
        <div><dt>Serviço</dt><dd>{h.services.join(' + ')}</dd></div>
        <div><dt>Com</dt><dd>{pro?.name ?? '—'}</dd></div>
        <div><dt>Quando</dt><dd>{dia.date === hoje() ? 'Hoje' : porExtenso(dia.date)}, {h.time} às {h.end}</dd></div>
        <div><dt>Valor</dt><dd>{reais(h.price)}</dd></div>
        <div><dt>Histórico</dt><dd>{historico}</dd></div>
        {h.notes && <div><dt>Observação</dt><dd>{h.notes}</dd></div>}
      </dl>

      {tela === 'resumo' && (
        <div className={estilos.botoes}>
          {aberto ? (
            <button type="button" className={base.primario} disabled={ocupado} onClick={() => (podeConfirmar ? mudar('CONFIRMED', () => props.aoSalvar('Horário confirmado.')) : router.push(`/comandas/${h.id}`))}>
              {podeConfirmar ? 'Confirmar' : 'Concluir e cobrar'}
            </button>
          ) : (
            <button type="button" className={base.primario} disabled={ocupado} onClick={() => mudar('CONFIRMED', () => props.aoSalvar('Horário reaberto.'))}>
              Reabrir
            </button>
          )}
          {aberto && !podeConfirmar && (
            <button type="button" className={base.secundario} disabled={ocupado} onClick={concluir}>Concluir sem cobrar</button>
          )}
          {aberto && (
            <button type="button" className={base.secundario} onClick={() => props.aoRemarcar({ id: h.id, nome: h.client.name, data: dia.date < hoje() ? hoje() : dia.date, time: h.time, professionalId: h.professionalId, serviceIds: h.serviceIds })}>
              Remarcar
            </button>
          )}
          {situacao === 'COMPLETED' && (
            <button type="button" className={base.secundario} onClick={() => router.push(`/comandas/${h.id}`)}>Ver pagamento</button>
          )}
          {h.client.phone ? (
            <a className={base.secundario} href={linkWhatsApp(h.client.phone)} target="_blank" rel="noopener noreferrer">
              Chamar no WhatsApp
            </a>
          ) : (
            <button type="button" className={base.secundario} disabled>Chamar no WhatsApp</button>
          )}
          {aberto && (
            <button type="button" className={base.secundario} onClick={() => setTela('faltou')}>Faltou</button>
          )}
          <button type="button" className={base.secundario} onClick={() => setTela('obs')}>Editar observação</button>
          {!aberto && (
            <button type="button" className={base.secundario} disabled={h.walkIn} onClick={marcarRetorno}>
              Marcar de novo
            </button>
          )}
          {aberto && (
            <button type="button" className={base.secundario} onClick={() => setTela('cancelar')}>Cancelar horário</button>
          )}
        </div>
      )}

      {tela === 'obs' && (
        <>
          <label>
            Observação
            <textarea value={obs} maxLength={500} onChange={(e) => setObs(e.target.value)} />
          </label>
          <div className={base.dupla}>
            <button type="button" className={base.secundario} onClick={() => setTela('resumo')}>Voltar</button>
            <button type="button" className={base.primario} disabled={ocupado} onClick={() => enviar('', 'PUT', { notes: obs.trim() }, () => props.aoSalvar('Observação salva.'))}>
              Salvar
            </button>
          </div>
        </>
      )}

      {tela === 'faltou' && confirmacao(`${h.client.name} não apareceu?`, 'Marcar falta', 'NO_SHOW', 'Falta registrada.')}
      {tela === 'cancelar' && confirmacao('Cancelar este horário? Ele fica livre para outro cliente.', 'Cancelar horário', 'CANCELLED', 'Horário cancelado.')}

      {tela === 'retorno' && (
        <div className={base.confirmar}>
          <p>
            Concluído! Quer já marcar o retorno de {h.client.name}? Sugestão: {diaDaSemana(sugestao()).toLowerCase()},{' '}
            {curta(sugestao())}.
          </p>
          <div className={base.dupla}>
            <button type="button" className={base.secundario} onClick={() => props.aoSalvar('Horário concluído.')}>Agora não</button>
            <button type="button" className={base.primario} onClick={marcarRetorno}>Marcar retorno</button>
          </div>
        </div>
      )}

      {tela === 'resumo' && (
        <button type="button" className={`${base.secundario} ${estilos.fecharPainel}`} onClick={props.aoFechar}>Fechar</button>
      )}
    </Gaveta>
  );
}
