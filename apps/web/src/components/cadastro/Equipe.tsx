'use client';

import { telefone as formatarTelefone } from '@/lib/formatos';
import { useCallback, useRef, useState } from 'react';
import { digitos, Foto, mostrarTelefone, reduzirFoto } from '@/components/clientes/Clientes';
import base from '../clientes/Clientes.module.css';
import estilos from './cadastro.module.css';
import { AcessoEquipe } from './AcessoEquipe';
import { NovoServico } from './NovoServico';
import { alternar, chamar, Escolhas, Etiqueta, Gaveta, Pagina, SITUACOES, useAviso, useDados } from './comum';

interface Membro {
  id: string;
  name: string;
  phone: string;
  role: string;
  commission: number | null;
  isActive: boolean;
  photo: string | null;
  serviceIds: string[];
  email: string | null;
  hasAccess: boolean;
}

interface Servico {
  id: string;
  name: string;
  isActive: boolean;
}

interface Ficha {
  id: string | null;
  dono: boolean;
  nome: string;
  telefone: string;
  telefoneOriginal: string;
  comissao: string;
  servicos: string[];
  ativo: boolean;
  foto: string | null;
  fotoMudou: boolean;
}

export function Equipe() {
  const buscar = useCallback(
    async () => {
      const [equipe, servicos] = await Promise.all([
        chamar<Membro[]>('/api/team'),
        chamar<Servico[]>('/api/services?includeInactive=true'),
      ]);
      return { equipe, servicos };
    },
    []
  );
  const { dados, erro, carregar } = useDados(buscar);
  const [aviso, setAviso] = useAviso();
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [erroFicha, setErroFicha] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const fechar = useCallback(() => setFicha(null), []);

  const equipe = dados?.equipe ?? [];
  const servicos = (dados?.servicos ?? []).filter((s) => s.isActive);
  const ativos = equipe.filter((m) => m.isActive).length;
  const idsAtivos = new Set(servicos.map((s) => s.id));
  const quantos = (m: Membro) => {
    const n = m.serviceIds.filter((id) => idsAtivos.has(id)).length;
    return n === 1 ? '1 serviço' : `${n} serviços`;
  };
  const comissao = (m: Membro) => (m.commission === null ? '—' : `${String(m.commission).replace('.', ',')}%`);

  function abrir(m: Membro | null) {
    setErroFicha('');
    const telefone = m ? mostrarTelefone(m.phone) : '';
    setFicha({
      id: m?.id ?? null,
      dono: m?.role === 'OWNER',
      nome: m?.name ?? '',
      telefone,
      telefoneOriginal: telefone,
      comissao: m?.commission == null ? '' : String(m.commission).replace('.', ','),
      servicos: m?.serviceIds ?? [],
      ativo: m?.isActive ?? true,
      foto: m?.photo ?? null,
      fotoMudou: false,
    });
  }

  const mudar = (parte: Partial<Ficha>) => setFicha((f) => (f ? { ...f, ...parte } : f));

  async function escolherFoto(f: File | undefined) {
    if (!f) return;
    try {
      mudar({ foto: await reduzirFoto(f), fotoMudou: true });
      setErroFicha('');
    } catch {
      setErroFicha('Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.');
    }
  }

  async function salvar() {
    if (!ficha) return;
    const telefone = digitos(ficha.telefone);
    const trocouTelefone = !ficha.id || ficha.telefone !== ficha.telefoneOriginal;
    const valor = ficha.comissao.trim() ? Number(ficha.comissao.replace('%', '').replace(',', '.')) : null;
    if (ficha.nome.trim().length < 2) return setErroFicha('Escreva o nome do colaborador.');
    if (trocouTelefone && (telefone.length < 10 || telefone.length > 13)) {
      return setErroFicha('Confira o WhatsApp: DDD e número.');
    }
    if (valor !== null && !(valor >= 0 && valor <= 100)) return setErroFicha('A comissão vai de 0 a 100.');

    setOcupado(true);
    setErroFicha('');
    try {
      await chamar(ficha.id ? `/api/team/${ficha.id}` : '/api/team', {
        method: ficha.id ? 'PUT' : 'POST',
        body: JSON.stringify({
          name: ficha.nome.trim(),
          ...(trocouTelefone && { phone: telefone }),
          commission: valor,
          serviceIds: ficha.servicos,
          isActive: ficha.ativo,
          ...(ficha.fotoMudou && { photo: ficha.foto }),
        }),
      });
      setFicha(null);
      setAviso(ficha.id ? 'Colaborador atualizado.' : 'Colaborador cadastrado.');
      carregar();
    } catch (e) {
      setErroFicha((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const editar = (m: Membro) => (
    <button type="button" className={base.secundario} onClick={() => abrir(m)} aria-label={`Editar ${m.name}`}>
      Editar
    </button>
  );

  return (
    <Pagina
      titulo="Equipe"
      novo="+ Novo colaborador"
      aoCriar={() => abrir(null)}
      pronto={!!dados}
      numeros={[
        ['Colaboradores', equipe.length],
        ['Ativos', ativos],
        ['Inativos', equipe.length - ativos],
      ]}
      erro={erro}
      tentar={carregar}
      aviso={aviso}
    >
      {!!equipe.length && (
        <>
          <ul className={base.cartoes}>
            {equipe.map((m) => (
              <li key={m.id}>
                <div className={estilos.linha}>
                  <div className={base.quem}>
                    <Foto nome={m.name} foto={m.photo} />
                    <div>
                      <strong>{m.name}</strong>
                      <span>
                        {quantos(m)} · {comissao(m)}
                      </span>
                    </div>
                  </div>
                  <Etiqueta ativo={m.isActive} />
                </div>
                {editar(m)}
              </li>
            ))}
          </ul>
          <div className={base.tabela}>
            <table className={estilos.fixa}>
              <thead>
                <tr>
                  <th scope="col">Colaborador</th>
                  <th scope="col">WhatsApp</th>
                  <th scope="col">Faz</th>
                  <th scope="col">Comissão</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {equipe.map((m) => (
                  <tr key={m.id}>
                    <th scope="row">
                      <div className={base.quem}>
                        <Foto nome={m.name} foto={m.photo} />
                        <strong>{m.name}</strong>
                      </div>
                    </th>
                    <td>{mostrarTelefone(m.phone)}</td>
                    <td>{quantos(m)}</td>
                    <td>{comissao(m)}</td>
                    <td>
                      <Etiqueta ativo={m.isActive} />
                    </td>
                    <td>{editar(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {ficha && (
        <Gaveta
          titulo={ficha.id ? 'Editar colaborador' : 'Novo colaborador'}
          erro={erroFicha}
          ocupado={ocupado}
          aoFechar={fechar}
          aoSalvar={salvar}
        >
          <div className={base.linhaFoto}>
            <Foto nome={ficha.nome} foto={ficha.foto} grande />
            <div>
              <button type="button" className={base.secundario} onClick={() => arquivo.current?.click()}>
                {ficha.foto ? 'Trocar foto' : 'Adicionar foto'}
              </button>
              {ficha.foto && (
                <button type="button" className={base.secundario} onClick={() => mudar({ foto: null, fotoMudou: true })}>
                  Remover foto
                </button>
              )}
            </div>
            <input
              ref={arquivo}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                escolherFoto(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          <label>
            Nome
            <input value={ficha.nome} maxLength={100} onChange={(e) => mudar({ nome: e.target.value })} placeholder="Nome do colaborador" autoComplete="off" />
          </label>
          <div className={estilos.par}>
            <label>
              WhatsApp
              <input type="tel" value={ficha.telefone} maxLength={20} onChange={(e) => mudar({ telefone: formatarTelefone(e.target.value) })} placeholder="(11) 90000-0000" autoComplete="off" />
            </label>
            <label>
              Comissão (%)
              <input inputMode="decimal" value={ficha.comissao} maxLength={6} onChange={(e) => mudar({ comissao: e.target.value })} placeholder="40" autoComplete="off" />
            </label>
          </div>
          <Escolhas
            titulo="Serviços que faz"
            opcoes={servicos.map((s) => ({ id: s.id, nome: s.name }))}
            marcadas={ficha.servicos}
            aoTocar={(id) => mudar({ servicos: alternar(ficha.servicos, id) })}
            aoMarcarTodos={() => mudar({ servicos: [...new Set([...ficha.servicos, ...idsAtivos])] })}
            vazio="Ainda não há serviços. Crie o primeiro aqui embaixo."
          />
          <NovoServico
            aoCriar={async (s) => {
              await carregar();
              setFicha((f) => (f ? { ...f, servicos: [...f.servicos, s.id] } : f));
            }}
          />
          {/* O dono fica sempre ativo, para não perder o acesso. */}
          {!ficha.dono && (
            <Escolhas
              titulo="Situação"
              opcoes={SITUACOES}
              marcadas={[ficha.ativo ? 'sim' : 'nao']}
              aoTocar={(id) => mudar({ ativo: id === 'sim' })}
            />
          )}
          {ficha.id && !ficha.dono && (
            <AcessoEquipe key={ficha.id} membro={equipe.find((m) => m.id === ficha.id)!} aoMudar={carregar} />
          )}
        </Gaveta>
      )}
    </Pagina>
  );
}
