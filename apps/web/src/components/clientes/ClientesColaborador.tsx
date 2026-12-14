'use client';

/** Clientes para o colaborador: nome, WhatsApp e o histórico com ele. */
import { useCallback, useEffect, useState } from 'react';
import { chamar, Gaveta, useAviso, useDados } from '@/components/cadastro/comum';
import { telefone as formatarTelefone } from '@/lib/formatos';
import { digitos, Foto, linkWhatsApp, mostrarTelefone } from './Clientes';
import base from './Clientes.module.css';

interface Cliente {
  id: string;
  name: string;
  phone: string;
  blocked: boolean;
  totalAppointments: number;
  lastVisitAt: string | null;
  photo?: { data: string } | null;
  appointments: { id: string; startTime: string; status: string; service: { name: string } }[];
}

const quando = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

export function ClientesColaborador() {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [quantos, setQuantos] = useState(50);
  const [aberto, setAberto] = useState<Cliente | null>(null);
  const [novo, setNovo] = useState<{ nome: string; telefone: string } | null>(null);
  const [erroNovo, setErroNovo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useAviso();

  useEffect(() => {
    const espera = setTimeout(() => setTermo(busca.trim()), 400);
    return () => clearTimeout(espera);
  }, [busca]);

  const buscar = useCallback(
    () => chamar<Cliente[]>(`/api/clients?limit=${quantos}&search=${encodeURIComponent(termo)}`),
    [termo, quantos]
  );
  const { dados: lista, erro, carregar } = useDados(buscar);
  const fechar = useCallback(() => {
    setAberto(null);
    setNovo(null);
  }, []);

  async function cadastrar() {
    if (!novo) return;
    const telefone = digitos(novo.telefone);
    if (novo.nome.trim().length < 2) return setErroNovo('Escreva o nome do cliente.');
    if (telefone.length < 10 || telefone.length > 13) return setErroNovo('Confira o WhatsApp: DDD e número.');
    setOcupado(true);
    setErroNovo('');
    try {
      await chamar('/api/clients', { method: 'POST', body: JSON.stringify({ name: novo.nome.trim(), phone: telefone }) });
      setNovo(null);
      setAviso('Cliente cadastrado.');
      carregar();
    } catch (e) {
      setErroNovo((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className={base.pagina}>
      <div className={base.titulo}>
        <h1>Clientes</h1>
        <div className={`${base.topoAcoes} ${base.um}`}>
          <button
            type="button"
            className={base.primario}
            onClick={() => {
              setErroNovo('');
              setNovo({ nome: '', telefone: '' });
            }}
          >
            + Novo cliente
          </button>
        </div>
      </div>

      <input
        type="search"
        className={base.busca}
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        aria-label="Buscar cliente"
        placeholder="Buscar por nome ou telefone"
      />

      {erro && (
        <div className={base.falha} role="alert">
          <p>{erro}</p>
          <button type="button" className={base.secundario} onClick={carregar}>
            Tentar de novo
          </button>
        </div>
      )}
      {!lista && !erro && <p className={base.vazio}>Carregando…</p>}
      {lista?.length === 0 && <p className={base.vazio}>{termo ? 'Nenhum cliente encontrado.' : 'Nenhum cliente ainda.'}</p>}

      {!!lista?.length && (
        // Uma lista só, no celular e no computador.
        <ul className={`${base.cartoes} ${base.sempre}`}>
          {lista.map((c) => (
            <li key={c.id}>
              <div className={base.quem}>
                <Foto nome={c.name} foto={c.photo?.data} />
                <div>
                  <strong>{c.name}</strong>
                  {c.blocked && <span className={base.bloqueado}>Bloqueado</span>}
                  <span>{mostrarTelefone(c.phone)}</span>
                </div>
              </div>
              <div className={base.acoes}>
                <button type="button" className={base.secundario} onClick={() => setAberto(c)} aria-label={`Histórico de ${c.name}`}>
                  Histórico
                </button>
                <a className={base.secundario} href={linkWhatsApp(c.phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${c.name}`}>
                  WhatsApp
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!!lista && lista.length >= quantos && quantos < 100 && (
        <button type="button" className={`${base.secundario} ${base.mais}`} onClick={() => setQuantos(100)}>
          Carregar mais
        </button>
      )}

      {aviso && (
        <p className={base.aviso} role="status">
          {aviso}
        </p>
      )}

      {aberto && (
        <Gaveta titulo={aberto.name} erro="" ocupado={false} aoFechar={fechar} aoSalvar={fechar} semRodape>
          <p className={base.nota}>
            {aberto.totalAppointments === 0
              ? 'Ainda não foi atendido por você.'
              : `${aberto.totalAppointments} atendimento(s) com você`}
          </p>
          <ul>
            {aberto.appointments.map((a) => (
              <li key={a.id} className={base.nota}>
                {quando(a.startTime)} · {a.service.name}
              </li>
            ))}
          </ul>
          <button type="button" className={base.secundario} onClick={fechar}>
            Fechar
          </button>
        </Gaveta>
      )}

      {novo && (
        <Gaveta titulo="Novo cliente" erro={erroNovo} ocupado={ocupado} aoFechar={fechar} aoSalvar={cadastrar}>
          <label>
            Nome
            <input value={novo.nome} maxLength={100} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} placeholder="Nome do cliente" autoComplete="off" />
          </label>
          <label>
            WhatsApp
            <input type="tel" value={novo.telefone} maxLength={20} onChange={(e) => setNovo({ ...novo, telefone: formatarTelefone(e.target.value) })} placeholder="(11) 90000-0000" autoComplete="off" />
          </label>
        </Gaveta>
      )}
    </div>
  );
}
