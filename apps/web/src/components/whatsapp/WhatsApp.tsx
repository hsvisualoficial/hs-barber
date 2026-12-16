'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { telefone as mascara } from '@/lib/formatos';
import base from '../clientes/Clientes.module.css';
import { chamar, Gaveta, useAviso } from '../cadastro/comum';
import estilos from './WhatsApp.module.css';

interface Conexao {
  state: 'connected' | 'disconnected' | 'unavailable';
  number?: string;
}
interface Modelo {
  kind: string;
  name: string;
  active: boolean;
  offsetMinutes: number | null;
  offsets: number[];
  content: string;
  defaultContent: string;
  phone?: string;
}
interface Envio {
  id: string;
  name: string;
  clientName: string;
  when: string;
  status: string;
  error: string | null;
  text: string | null;
}

type Aba = 'conexao' | 'mensagens' | 'envios';
type Filtro = 'next' | 'sent' | 'failed';

const VARIAVEIS: [string, string][] = [
  ['nome', 'Nome'],
  ['hora', 'Hora'],
  ['data', 'Data'],
  ['servico', 'Serviço'],
  ['profissional', 'Profissional'],
  ['empresa', 'Empresa'],
];
const EXEMPLO: Record<string, string> = {
  nome: 'Rafael',
  hora: '10:30',
  data: '15/03',
  servico: 'Corte',
  profissional: 'João',
  empresa: 'sua empresa',
  link: 'https://…/c/abc123',
  agendar: 'é só tocar aqui:\n\nhttps://…/agendar/sua-empresa',
  situacao: 'Novo horário pelo link',
  observacao: '\n\n📝 Quero degradê',
};

const rotuloTempo = (min: number) =>
  min >= 1440 ? `${min / 1440} ${min === 1440 ? 'dia' : 'dias'}` : `${min / 60} ${min === 60 ? 'hora' : 'horas'}`;

function quando(m: Modelo) {
  if (m.kind === 'booking') return 'Na hora em que o horário é marcado';
  if (m.kind === 'rescheduled') return 'Quando você muda o dia ou a hora';
  if (m.kind === 'cancelled') return 'Quando você cancela o horário';
  if (m.kind === 'owner') {
    return m.phone ? `Para ${telefone(m.phone)}, quando marcam ou cancelam pelo link` : 'Quando marcam ou cancelam pelo link';
  }
  if (m.kind === 'staff') return 'Para quem vai atender, quando marcam ou cancelam pelo link';
  if (m.kind === 'birthday') return 'No dia, às 9h';
  if (m.kind === 'thanks') return `${rotuloTempo(m.offsetMinutes ?? 180)} depois de pagar, entre 8h e 20h`;
  if (m.kind === 'return') return 'No dia do retorno combinado ao receber, às 10h';
  const antes = `${rotuloTempo(m.offsetMinutes ?? 0)} antes`;
  return m.kind === 'confirm' ? `${antes}, com link para confirmar ou cancelar` : `${antes} do horário`;
}

function dia(iso: string) {
  const fuso = { timeZone: 'America/Sao_Paulo' } as const;
  const d = new Date(iso);
  const chave = (x: Date) => x.toLocaleDateString('pt-BR', fuso);
  const hora = d.toLocaleTimeString('pt-BR', { ...fuso, hour: '2-digit', minute: '2-digit' });
  const desloca = (n: number) => chave(new Date(Date.now() + n * 86400000));
  const nomes: Record<string, string> = { [desloca(0)]: 'Hoje', [desloca(1)]: 'Amanhã', [desloca(-1)]: 'Ontem' };
  return `${nomes[chave(d)] ?? chave(d).slice(0, 5)} ${hora}`;
}

const telefone = (n: string) => {
  const d = n.replace(/^55/, '');
  return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : n;
};

/** O *negrito* do WhatsApp, na prévia. */
const negrito = (texto: string) =>
  texto.split(/(\*[^*\n]+\*)/g).map((p, i) => (/^\*[^*\n]+\*$/.test(p) ? <b key={i}>{p.slice(1, -1)}</b> : p));

export default function WhatsApp() {
  const [aba, setAba] = useState<Aba>('conexao');
  const [filtro, setFiltro] = useState<Filtro>('next');
  const [conexao, setConexao] = useState<Conexao | null>(null);
  const [qr, setQr] = useState('');
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [envios, setEnvios] = useState<Envio[] | null>(null);
  const [aberto, setAberto] = useState('');
  const [editando, setEditando] = useState<Modelo | null>(null);
  const [erro, setErro] = useState('');
  const [erroGaveta, setErroGaveta] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [sair, setSair] = useState(false);
  const [aviso, setAviso] = useAviso();
  const area = useRef<HTMLTextAreaElement>(null);
  const primeira = useRef(true);

  const falhou = (e: unknown) => setErro((e as Error).message);

  const verConexao = useCallback(async () => {
    try {
      const c = await chamar<Conexao>('/api/messages/connection');
      setConexao(c);
      if (c.state === 'connected') setQr('');
      // Já conectado: no celular, abre direto nas mensagens.
      if (primeira.current && c.state === 'connected') setAba('mensagens');
      primeira.current = false;
    } catch (e) {
      falhou(e);
    }
  }, []);

  const verEnvios = useCallback(async (qual: Filtro) => {
    try {
      setEnvios(await chamar<Envio[]>(`/api/messages/outbox?tab=${qual}`));
    } catch (e) {
      falhou(e);
    }
  }, []);

  const carregar = useCallback(async () => {
    setErro('');
    await verConexao();
    try {
      setModelos(await chamar<Modelo[]>('/api/messages/templates'));
    } catch (e) {
      falhou(e);
    }
  }, [verConexao]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    setEnvios(null);
    setAberto('');
    verEnvios(filtro);
  }, [filtro, verEnvios]);

  // Enquanto o código está na tela, espera o celular ler.
  useEffect(() => {
    if (!qr) return;
    const t = setInterval(verConexao, 5000);
    return () => clearInterval(t);
  }, [qr, verConexao]);

  async function acao(fn: () => Promise<unknown>) {
    if (ocupado) return;
    setOcupado(true);
    setErro('');
    try {
      await fn();
    } catch (e) {
      falhou(e);
    } finally {
      setOcupado(false);
    }
  }

  const gerar = () =>
    acao(async () => {
      const r = await chamar<{ qrcode: string }>('/api/messages/connection/qrcode', { method: 'POST' });
      setQr(r.qrcode);
    });

  const desconectar = () =>
    acao(async () => {
      await chamar('/api/messages/connection', { method: 'DELETE' });
      setSair(false);
      await verConexao();
    });

  const mexer = (id: string, o: 'skip' | 'retry', feito: string) =>
    acao(async () => {
      await chamar(`/api/messages/outbox/${id}/${o}`, { method: 'POST' });
      setAviso(feito);
      await verEnvios(filtro);
    });

  async function salvar() {
    if (!editando) return;
    setOcupado(true);
    setErroGaveta('');
    try {
      const { kind, active, offsetMinutes, content, phone } = editando;
      setModelos(
        await chamar<Modelo[]>(`/api/messages/templates/${kind}`, {
          method: 'PUT',
          body: JSON.stringify({ active, offsetMinutes, content, phone }),
        })
      );
      setEditando(null);
      setAviso('Mensagem salva');
      verEnvios(filtro);
    } catch (e) {
      setErroGaveta((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const fechar = useCallback(() => setEditando(null), []);

  function inserir(chave: string) {
    if (!editando) return;
    const campo = area.current;
    const inicio = campo?.selectionStart ?? editando.content.length;
    const fim = campo?.selectionEnd ?? inicio;
    const marca = `{${chave}}`;
    setEditando({ ...editando, content: editando.content.slice(0, inicio) + marca + editando.content.slice(fim) });
    setTimeout(() => {
      campo?.focus();
      campo?.setSelectionRange(inicio + marca.length, inicio + marca.length);
    });
  }

  const abas: [Aba, string][] = [
    ['conexao', 'Conexão'],
    ['mensagens', 'Mensagens'],
    ['envios', 'Envios'],
  ];
  const filtros: [Filtro, string][] = [
    ['next', 'Próximos'],
    ['sent', 'Enviados'],
    ['failed', 'Falharam'],
  ];
  const vazios: Record<Filtro, string> = {
    next: 'Nenhuma mensagem na fila.',
    sent: 'Nenhuma mensagem enviada ainda.',
    failed: 'Nenhuma falha.',
  };
  const classe = (a: Aba) => `${estilos.secao} ${aba === a ? estilos.visivel : ''}`;

  return (
    <div className={base.pagina}>
      <div className={base.titulo}>
        <h1>WhatsApp</h1>
      </div>

      <div className={estilos.abas}>
        {abas.map(([id, nome]) => (
          <button key={id} type="button" aria-pressed={aba === id} onClick={() => setAba(id)}>
            {nome}
          </button>
        ))}
      </div>

      {erro && (
        <div className={base.falha} role="alert">
          <p>{erro}</p>
          <button type="button" className={base.secundario} onClick={carregar}>
            Tentar de novo
          </button>
        </div>
      )}

      <section className={`${classe('conexao')} ${estilos.conexao}`}>
        {!conexao && !erro && <p className={base.vazio}>Verificando a conexão…</p>}
        {conexao?.state === 'connected' && (
          <div className={`${estilos.cartao} ${estilos.conectado}`}>
            <div>
              <strong>Conectado{conexao.number ? ` · ${telefone(conexao.number)}` : ''}</strong>
              <span>{sair ? 'As mensagens vão parar de sair. Desconectar mesmo?' : 'As mensagens saem sozinhas.'}</span>
            </div>
            {sair ? (
              <div className={estilos.dupla}>
                <button type="button" className={base.secundario} onClick={() => setSair(false)}>
                  Voltar
                </button>
                <button type="button" className={base.primario} onClick={desconectar} disabled={ocupado}>
                  Desconectar
                </button>
              </div>
            ) : (
              <button type="button" className={base.secundario} onClick={() => setSair(true)}>
                Desconectar
              </button>
            )}
          </div>
        )}
        {conexao && conexao.state !== 'connected' && (
          <>
            <div className={`${estilos.cartao} ${estilos.desligado}`}>
              <div>
                <strong>{conexao.state === 'unavailable' ? 'Conexão ainda não instalada' : 'Desconectado'}</strong>
                <span>
                  {conexao.state === 'unavailable'
                    ? 'Falta ligar o programa do WhatsApp no servidor.'
                    : 'Nenhuma mensagem está sendo enviada.'}
                </span>
              </div>
            </div>
            {qr && (
              <div className={`${estilos.cartao} ${estilos.qr}`}>
                <img src={qr} alt="Código QR para conectar o WhatsApp" />
                <ol>
                  <li>Abra o WhatsApp no celular da empresa</li>
                  <li>
                    Toque em <b>Aparelhos conectados</b>
                  </li>
                  <li>Aponte a câmera para o código</li>
                </ol>
              </div>
            )}
            {conexao.state === 'disconnected' && (
              <button type="button" className={base.primario} onClick={gerar} disabled={ocupado}>
                {ocupado ? 'Aguarde…' : qr ? 'Gerar novo código' : 'Conectar WhatsApp'}
              </button>
            )}
          </>
        )}
      </section>

      <div className={estilos.colunas}>
        <section className={classe('mensagens')}>
          <h2>Mensagens automáticas</h2>
          {!modelos && !erro && <p className={base.vazio}>Carregando…</p>}
          {modelos?.map((m) => (
            <div key={m.kind} className={estilos.cartao}>
              <div className={estilos.cabeca}>
                <div>
                  <strong>{m.name}</strong>
                  <span>{quando(m)}</span>
                </div>
                <em className={`${estilos.selo} ${m.active ? estilos.verde : estilos.cinza}`}>
                  {m.active ? 'Ligada' : 'Desligada'}
                </em>
              </div>
              <button
                type="button"
                className={base.secundario}
                onClick={() => {
                  setErroGaveta('');
                  setEditando(m);
                }}
              >
                Editar mensagem
              </button>
            </div>
          ))}
        </section>

        <section className={classe('envios')}>
          <h2>Envios</h2>
          <div className={estilos.filtros}>
            {filtros.map(([id, nome]) => (
              <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
                {nome}
              </button>
            ))}
          </div>
          {!envios && !erro && <p className={base.vazio}>Carregando…</p>}
          {envios && !envios.length && <p className={base.vazio}>{vazios[filtro]}</p>}
          {envios?.map((e) => (
            <div key={e.id} className={estilos.cartao}>
              <div className={estilos.cabeca}>
                <div>
                  <strong>
                    {dia(e.when)} · {e.clientName}
                  </strong>
                  <span>{e.error ? `${e.name}: ${e.error}` : e.name}</span>
                </div>
                <em
                  className={`${estilos.selo} ${e.status === 'SENT' ? estilos.verde : e.status === 'FAILED' ? estilos.vermelho : estilos.amarelo}`}
                >
                  {e.status === 'SENT' ? 'Enviada' : e.status === 'FAILED' ? 'Falhou' : 'Na fila'}
                </em>
              </div>
              {aberto === e.id && <div className={estilos.texto}>{negrito(e.text ?? 'Sem texto para mostrar.')}</div>}
              {e.status === 'FAILED' ? (
                <div className={estilos.dupla}>
                  <Link className={base.secundario} href="/clientes">
                    Ver cliente
                  </Link>
                  <button
                    type="button"
                    className={base.secundario}
                    disabled={ocupado}
                    onClick={() => mexer(e.id, 'retry', 'Voltou para a fila')}
                  >
                    Reenviar
                  </button>
                </div>
              ) : (
                <div className={e.status === 'SENT' ? undefined : estilos.dupla}>
                  <button type="button" className={base.secundario} onClick={() => setAberto(aberto === e.id ? '' : e.id)}>
                    {aberto === e.id ? 'Esconder texto' : 'Ver texto'}
                  </button>
                  {e.status !== 'SENT' && (
                    <button
                      type="button"
                      className={base.secundario}
                      disabled={ocupado}
                      onClick={() => mexer(e.id, 'skip', 'Essa mensagem não vai sair')}
                    >
                      Não enviar
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </section>
      </div>

      {editando && (
        <Gaveta titulo={editando.name} erro={erroGaveta} ocupado={ocupado} aoFechar={fechar} aoSalvar={salvar}>
          <div className={estilos.grupo}>
            <span>Essa mensagem fica</span>
            <div className={estilos.escolha}>
              <button type="button" aria-pressed={editando.active} onClick={() => setEditando({ ...editando, active: true })}>
                Ligada
              </button>
              <button type="button" aria-pressed={!editando.active} onClick={() => setEditando({ ...editando, active: false })}>
                Desligada
              </button>
            </div>
          </div>
          {editando.kind === 'owner' && (
            <div className={estilos.grupo}>
              <span>Número que recebe o aviso</span>
              <input
                className={estilos.campo}
                aria-label="Número que recebe o aviso"
                inputMode="tel"
                placeholder="(11) 99999-9999"
                value={mascara(editando.phone ?? '')}
                onChange={(e) => setEditando({ ...editando, phone: mascara(e.target.value) })}
              />
              <small>Use um número diferente do conectado: mensagem para você mesmo não toca.</small>
            </div>
          )}
          {editando.offsets.length > 0 && (
            <div className={estilos.grupo}>
              <span>{editando.kind === 'thanks' ? 'Enviar depois de pagar' : 'Enviar antes do horário'}</span>
              <div className={estilos.escolha}>
                {editando.offsets.map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={editando.offsetMinutes === o}
                    onClick={() => setEditando({ ...editando, offsetMinutes: o })}
                  >
                    {rotuloTempo(o)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className={estilos.grupo}>
            <span>Texto</span>
            <textarea
              ref={area}
              aria-label="Texto da mensagem"
              className={estilos.area}
              maxLength={1000}
              value={editando.content}
              onChange={(e) => setEditando({ ...editando, content: e.target.value })}
            />
            <div className={estilos.variaveis}>
              {[
                ...VARIAVEIS,
                ...(['owner', 'staff'].includes(editando.kind)
                  ? ([['situacao', 'Situação'], ['observacao', 'Observação']] as [string, string][])
                  : []),
                ...(['booking', 'confirm', 'reminder', 'rescheduled'].includes(editando.kind) ? [['link', 'Link'] as [string, string]] : []),
                ...(['cancelled', 'return', 'thanks', 'birthday'].includes(editando.kind) ? [['agendar', 'Link para marcar'] as [string, string]] : []),
              ]
                .filter(([k]) => editando.kind !== 'birthday' || ['nome', 'empresa', 'agendar'].includes(k))
                .filter(([k]) => !['return', 'thanks'].includes(editando.kind) || ['nome', 'servico', 'empresa', 'agendar'].includes(k))
                .map(([chave, nome]) => (
                  <button key={chave} type="button" onClick={() => inserir(chave)}>
                    {nome}
                  </button>
                ))}
            </div>
            {editando.kind === 'staff' && <small>Vai para o WhatsApp de cada profissional, cadastrado em Equipe.</small>}
            {editando.kind === 'thanks' && <small>Sai uma vez só por pagamento, nunca de madrugada nem à noite (fora do horário vai às 9h). Some se você estornar.</small>}
            {editando.kind === 'return' && <small>Sai uma vez só, se o cliente ainda não marcou. Com o link de agendamento desligado, sai “é só chamar aqui.”</small>}
            {editando.kind === 'cancelled' && <small>Com o link de agendamento desligado, sai “é só chamar aqui.”</small>}
          </div>
          <div className={estilos.grupo}>
            <span>
              {editando.kind === 'owner' ? 'Como você recebe' : editando.kind === 'staff' ? 'Como o profissional recebe' : 'Como o cliente recebe'}
            </span>
            <div className={estilos.conversa}>
              <div className={estilos.balao}>
                {negrito(
                  editando.content.replace(/\{(\w+)\}/g, (t, k) =>
                    k === 'nome' && ['owner', 'staff'].includes(editando.kind) ? 'Rafael Souza' : (EXEMPLO[k] ?? t)
                  )
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            className={base.secundario}
            onClick={() => setEditando({ ...editando, content: editando.defaultContent })}
          >
            Voltar ao texto pronto
          </button>
        </Gaveta>
      )}

      {aviso && (
        <p className={base.aviso} role="status">
          {aviso}
        </p>
      )}
    </div>
  );
}
