'use client';

import { telefone as formatarTelefone } from '@/lib/formatos';
import { useEffect, useState } from 'react';
import { digitos, Foto, mostrarTelefone } from '@/components/clientes/Clientes';
import { alternar, chamar, Escolhas, Gaveta } from '@/components/cadastro/comum';
import base from '../clientes/Clientes.module.css';
import estilos from './Agenda.module.css';
import { curta, diaDaSemana, duracao, hoje, porExtenso, reais, somar } from './datas';
import { Dia } from './tipos';

/** Como o formulário começa: vazio, numa vaga da grade, num retorno ou remarcando. */
export interface Inicio {
  data: string;
  professionalId?: string;
  time?: string;
  serviceIds?: string[];
  cliente?: { id: string; name: string };
  /** Remarcação: o horário que está sendo mudado. */
  id?: string;
  nome?: string;
}

interface Achado {
  id: string;
  name: string;
  phone: string;
  photo?: { data: string } | null;
  blocked?: boolean;
}

type Quem =
  | { tipo: 'buscar' }
  | { tipo: 'cadastrado'; id: string; name: string; blocked?: boolean }
  | { tipo: 'novo'; nome: string; telefone: string }
  | { tipo: 'avulso'; nome: string };

export function FormHorario(props: {
  dia: Dia;
  inicio: Inicio;
  aoFechar: () => void;
  aoSalvar: (aviso: string) => void;
}) {
  const { dia, inicio } = props;
  const remarcando = !!inicio.id;
  const [quem, setQuem] = useState<Quem>(
    inicio.cliente ? { tipo: 'cadastrado', ...inicio.cliente } : { tipo: 'buscar' }
  );
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<Achado[] | null>(null);
  const [servicos, setServicos] = useState<string[]>(inicio.serviceIds ?? []);
  const [pro, setPro] = useState(inicio.professionalId ?? '');
  const [data, setData] = useState(inicio.data);
  const [outro, setOutro] = useState(inicio.data > somar(hoje(), 2));
  const [hora, setHora] = useState(inicio.time ?? '');
  const [livres, setLivres] = useState<string[] | null>(null);
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const texto = busca.trim();
    if (texto.length < 2) return setAchados(null);
    let vivo = true;
    const espera = setTimeout(() => {
      chamar<Achado[]>(`/api/clients?limit=5&search=${encodeURIComponent(texto)}`)
        .then((r) => vivo && setAchados(r))
        .catch((e) => vivo && setErro((e as Error).message));
    }, 400);
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [busca]);

  const oferecidos = dia.services.filter((s) => s.active || inicio.serviceIds?.includes(s.id));
  const marcados = dia.services.filter((s) => servicos.includes(s.id));
  const tempo = marcados.reduce((t, s) => t + s.duration, 0);
  const valor = marcados.reduce((t, s) => t + s.price, 0);

  // Quem faz tudo o que foi escolhido; sem serviços definidos na Equipe, faz qualquer um.
  const ativos = dia.professionals.filter((p) => p.active);
  const aptos = ativos.filter((p) => !p.serviceIds.length || servicos.every((id) => p.serviceIds.includes(id)));
  const pros = aptos.length ? aptos : ativos;
  const proValido = pros.some((p) => p.id === pro) ? pro : pros.length === 1 ? pros[0].id : '';

  useEffect(() => {
    if (!proValido || !tempo) return setLivres(null);
    let vivo = true;
    setLivres(null);
    const ignorar = inicio.id ? `&ignoreId=${inicio.id}` : '';
    chamar<string[]>(`/api/agenda/free?date=${data}&professionalId=${proValido}&duration=${tempo}${ignorar}`)
      .then((r) => {
        if (!vivo) return;
        setLivres(r);
        setHora((h) => (r.includes(h) ? h : ''));
      })
      .catch((e) => vivo && setErro((e as Error).message));
    return () => {
      vivo = false;
    };
  }, [data, proValido, tempo, inicio.id]);

  async function salvar() {
    if (!remarcando && quem.tipo === 'buscar') return setErro('Escolha o cliente, ou toque em “Cliente avulso”.');
    if (quem.tipo === 'novo') {
      const telefone = digitos(quem.telefone);
      if (quem.nome.trim().length < 2) return setErro('Escreva o nome do cliente.');
      if (telefone.length < 10 || telefone.length > 13) return setErro('Confira o WhatsApp: DDD e número.');
    }
    if (!servicos.length) return setErro('Escolha o serviço.');
    if (!proValido) return setErro('Escolha com quem.');
    if (!hora || (livres && !livres.includes(hora))) return setErro('Escolha um dos horários livres.');

    setOcupado(true);
    setErro('');
    try {
      const corpo = { professionalId: proValido, serviceIds: servicos, date: data, time: hora };
      if (inicio.id) {
        await chamar(`/api/agenda/appointments/${inicio.id}`, { method: 'PUT', body: JSON.stringify(corpo) });
        return props.aoSalvar(`Remarcado para ${curta(data)} às ${hora}.`);
      }
      let clientId = quem.tipo === 'cadastrado' ? quem.id : null;
      if (quem.tipo === 'novo') {
        const criado = await chamar<{ id: string; name: string }>('/api/clients', {
          method: 'POST',
          body: JSON.stringify({ name: quem.nome.trim(), phone: digitos(quem.telefone) }),
        });
        clientId = criado.id;
        // Se o horário falhar, o cliente já está salvo: não cadastrar de novo.
        setQuem({ tipo: 'cadastrado', id: criado.id, name: criado.name });
      }
      await chamar('/api/agenda/appointments', {
        method: 'POST',
        body: JSON.stringify({
          ...corpo,
          clientId,
          walkInName: quem.tipo === 'avulso' ? quem.nome.trim() || null : null,
          ...(obs.trim() && { notes: obs.trim() }),
        }),
      });
      props.aoSalvar(`Horário marcado: ${curta(data)} às ${hora}.`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const dias = [0, 1, 2].map((n) => somar(hoje(), n));
  const semServicos = !dia.services.some((s) => s.active);

  return (
    <Gaveta
      titulo={remarcando ? 'Remarcar' : 'Novo horário'}
      salvar={remarcando ? 'Remarcar' : 'Marcar horário'}
      erro={erro}
      ocupado={ocupado}
      aoFechar={props.aoFechar}
      aoSalvar={salvar}
    >
      <div className={estilos.campo}>
        <span className={estilos.rotulo}>1. Cliente</span>
        {remarcando && <p className={estilos.fixo}>{inicio.nome}</p>}
        {!remarcando && quem.tipo === 'buscar' && (
          <>
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou telefone" aria-label="Buscar cliente" autoComplete="off" />
            {achados?.map((c) => (
              <button key={c.id} type="button" className={estilos.achado} onClick={() => setQuem({ tipo: 'cadastrado', id: c.id, name: c.name, blocked: c.blocked })}>
                <Foto nome={c.name} foto={c.photo?.data} />
                <span className={estilos.texto}>
                  <strong>{c.name}</strong>
                  <span>{mostrarTelefone(c.phone)}{c.blocked ? ' · Bloqueado' : ''}</span>
                </span>
              </button>
            ))}
            {achados?.length === 0 && <p className={estilos.ajuda}>Nenhum cliente encontrado.</p>}
            <div className={estilos.par}>
              <button type="button" className={base.secundario} onClick={() => setQuem({ tipo: 'novo', nome: /\d/.test(busca) ? '' : busca, telefone: /\d/.test(busca) ? formatarTelefone(busca) : '' })}>
                + Novo cliente
              </button>
              <button type="button" className={base.secundario} onClick={() => setQuem({ tipo: 'avulso', nome: '' })}>
                Cliente avulso
              </button>
            </div>
          </>
        )}
        {!remarcando && quem.tipo === 'cadastrado' && (
          <div className={estilos.escolhido}>
            <p className={estilos.fixo}>{quem.name}</p>
            <button type="button" className={base.secundario} onClick={() => setQuem({ tipo: 'buscar' })}>Trocar</button>
          </div>
        )}
        {!remarcando && quem.tipo === 'cadastrado' && quem.blocked && !erro.startsWith('Cliente bloqueado') && (
          <p className={base.erro} role="alert">Cliente bloqueado. Para marcar, mude para “Liberado” na tela Clientes.</p>
        )}
        {quem.tipo === 'novo' && (
          <>
            <input value={quem.nome} maxLength={100} onChange={(e) => setQuem({ ...quem, nome: e.target.value })} placeholder="Nome do cliente" aria-label="Nome do cliente" autoComplete="off" />
            <input type="tel" value={quem.telefone} maxLength={20} onChange={(e) => setQuem({ ...quem, telefone: formatarTelefone(e.target.value) })} placeholder="WhatsApp com DDD" aria-label="WhatsApp do cliente" autoComplete="off" />
          </>
        )}
        {quem.tipo === 'avulso' && (
          <input value={quem.nome} maxLength={60} onChange={(e) => setQuem({ ...quem, nome: e.target.value })} placeholder="Nome (opcional)" aria-label="Nome do cliente avulso" autoComplete="off" />
        )}
        {!remarcando && (quem.tipo === 'novo' || quem.tipo === 'avulso') && (
          <button type="button" className={estilos.voltar} onClick={() => setQuem({ tipo: 'buscar' })}>Buscar cliente cadastrado</button>
        )}
      </div>

      <Escolhas
        titulo="2. Serviço (pode marcar mais de um)"
        opcoes={oferecidos.map((s) => ({ id: s.id, nome: s.name, detalhe: `${duracao(s.duration)} · ${reais(s.price)}` }))}
        marcadas={servicos}
        aoTocar={(id) => setServicos((l) => alternar(l, id))}
        vazio="Cadastre os serviços primeiro, na tela Serviços."
      />
      {marcados.length > 1 && (
        <p className={estilos.total}>Total: {duracao(tempo)} · {reais(valor)}</p>
      )}

      {!semServicos && (
        <>
          <Escolhas
            titulo="3. Com quem"
            colunas={3}
            opcoes={pros.map((p) => ({ id: p.id, nome: p.name }))}
            marcadas={[proValido]}
            aoTocar={setPro}
          />

          <Escolhas
            titulo="4. Dia"
            colunas={4}
            opcoes={[
              ...dias.map((d, i) => ({ id: d, nome: ['Hoje', 'Amanhã', diaDaSemana(d)][i], detalhe: curta(d) })),
              { id: 'outro', nome: 'Outro dia', detalhe: outro ? curta(data) : 'escolher' },
            ]}
            marcadas={[outro ? 'outro' : data]}
            aoTocar={(id) => {
              setOutro(id === 'outro');
              if (id !== 'outro') setData(id);
            }}
          />
          {outro && (
            <label>
              {porExtenso(data)}
              <input type="date" value={data} min={hoje()} onChange={(e) => e.target.value && setData(e.target.value)} />
            </label>
          )}

          {!proValido || !tempo ? (
            <div className={estilos.campo}>
              <span className={estilos.rotulo}>5. Horários livres</span>
              <p className={estilos.ajuda}>Escolha o serviço e com quem para ver os horários.</p>
            </div>
          ) : (
            <Escolhas
              titulo="5. Horários livres"
              colunas={4}
              opcoes={(livres ?? []).map((h) => ({ id: h, nome: h }))}
              marcadas={[hora]}
              aoTocar={setHora}
              vazio={livres ? 'Nenhum horário livre neste dia.' : 'Procurando…'}
            />
          )}

          {!remarcando && (
            <label>
              Observação (opcional)
              <textarea value={obs} maxLength={500} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: quer o mesmo corte da última vez" />
            </label>
          )}
        </>
      )}
    </Gaveta>
  );
}
