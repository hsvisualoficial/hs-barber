'use client';

/** Partes iguais das telas de Equipe e Serviços. */
import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { chamarComSessao } from '@/lib/sessao';
import base from '../clientes/Clientes.module.css';
import estilos from './cadastro.module.css';

export async function chamar<T = unknown>(url: string, opcoes: RequestInit = {}): Promise<T> {
  const resposta = await chamarComSessao('usuario', url, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json' },
  }).catch(() => {
    throw new Error('Sem conexão. Verifique a internet e tente de novo.');
  });
  if (resposta.status === 401) {
    window.location.href = '/';
    throw new Error('Entre novamente.');
  }
  const json = await resposta.json().catch(() => null);
  if (resposta.status === 429) throw new Error('Muitos acessos seguidos. Espere um minuto e tente de novo.');
  if (!resposta.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Não deu certo. Tente de novo.');
  }
  return json.data as T;
}

/** Carrega uma vez e permite recarregar depois de salvar. */
export function useDados<T>(buscar: () => Promise<T>) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState('');
  const carregar = useCallback(async () => {
    setErro('');
    try {
      setDados(await buscar());
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [buscar]);
  useEffect(() => {
    carregar();
  }, [carregar]);
  return { dados, erro, setErro, carregar };
}

export function useAviso() {
  const [aviso, setAviso] = useState('');
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(''), 3500);
    return () => clearTimeout(t);
  }, [aviso]);
  return [aviso, setAviso] as const;
}

export function Pagina(props: {
  titulo: string;
  novo: string;
  aoCriar: () => void;
  pronto: boolean;
  numeros: [string, string | number][];
  erro: string;
  tentar: () => void;
  aviso: string;
  children: ReactNode;
}) {
  return (
    <div className={base.pagina}>
      <div className={base.titulo}>
        <h1>{props.titulo}</h1>
        <div className={estilos.novo}>
          <button type="button" className={base.primario} onClick={props.aoCriar} disabled={!props.pronto}>
            {props.novo}
          </button>
        </div>
      </div>
      <div className={base.numeros}>
        {props.numeros.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <strong>{props.pronto ? valor : '–'}</strong>
            <span>{rotulo}</span>
          </div>
        ))}
      </div>
      {props.erro && (
        <div className={base.falha} role="alert">
          <p>{props.erro}</p>
          <button type="button" className={base.secundario} onClick={props.tentar}>
            Tentar de novo
          </button>
        </div>
      )}
      {!props.pronto && !props.erro && <p className={base.vazio}>Carregando…</p>}
      {props.children}
      {props.aviso && (
        <p className={base.aviso} role="status">
          {props.aviso}
        </p>
      )}
    </div>
  );
}

export function Etiqueta({ ativo }: { ativo: boolean }) {
  return <span className={ativo ? estilos.ativo : estilos.inativo}>{ativo ? 'Ativo' : 'Inativo'}</span>;
}

/** Painel lateral (no celular, tela inteira) com Cancelar e Salvar. */
export function Gaveta(props: {
  titulo: string;
  erro: string;
  ocupado: boolean;
  aoFechar: () => void;
  aoSalvar: () => void;
  /** Texto do botão principal. */
  salvar?: string;
  /** Painéis que têm os próprios botões. */
  semRodape?: boolean;
  children: ReactNode;
}) {
  const { aoFechar } = props;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    document.addEventListener('keydown', tecla);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = '';
    };
  }, [aoFechar]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!props.ocupado) props.aoSalvar();
  }

  return (
    <div className={base.fundo}>
      <section className={base.gaveta} role="dialog" aria-modal="true" aria-labelledby="titulo-gaveta">
        <h2 id="titulo-gaveta">{props.titulo}</h2>
        <form onSubmit={enviar} noValidate>
          {props.children}
          {props.erro && (
            <p className={base.erro} role="alert">
              {props.erro}
            </p>
          )}
          {!props.semRodape && (
            <div className={base.dupla}>
              <button type="button" className={base.secundario} onClick={aoFechar}>
                Cancelar
              </button>
              <button type="submit" className={base.primario} disabled={props.ocupado}>
                {props.ocupado ? 'Salvando…' : (props.salvar ?? 'Salvar')}
              </button>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}

/** Miniatura da foto com “Escolher foto” e “Remover” do mesmo tamanho. */
export function LinhaFoto(props: {
  amostra: ReactNode;
  temFoto: boolean;
  aoEscolher: (arquivo: File) => void;
  aoRemover: () => void;
}) {
  const arquivo = useRef<HTMLInputElement>(null);
  return (
    <div className={base.linhaFoto}>
      {props.amostra}
      <div>
        <button type="button" className={base.secundario} onClick={() => arquivo.current?.click()}>
          Escolher foto
        </button>
        <button type="button" className={base.secundario} onClick={props.aoRemover} disabled={!props.temFoto}>
          Remover
        </button>
      </div>
      <input
        ref={arquivo}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const escolhido = e.target.files?.[0];
          if (escolhido) props.aoEscolher(escolhido);
          e.target.value = '';
        }}
      />
    </div>
  );
}

/** Botões de escolha: o mesmo controle para várias opções ou uma só. */
export function Escolhas(props: {
  titulo: string;
  opcoes: { id: string; nome: string; detalhe?: string }[];
  colunas?: 3 | 4;
  marcadas: string[];
  aoTocar: (id: string) => void;
  aoMarcarTodos?: () => void;
  vazio?: string;
}) {
  return (
    <fieldset className={estilos.escolhas}>
      <legend>{props.titulo}</legend>
      {!props.opcoes.length && <p>{props.vazio}</p>}
      <div className={props.colunas === 3 ? estilos.tres : props.colunas === 4 ? estilos.quatro : undefined}>
        {props.opcoes.map((o) => (
          <button key={o.id} type="button" aria-pressed={props.marcadas.includes(o.id)} onClick={() => props.aoTocar(o.id)}>
            {o.nome}
            {o.detalhe && <small>{o.detalhe}</small>}
          </button>
        ))}
      </div>
      {props.aoMarcarTodos && props.opcoes.length > 1 && (
        <button type="button" className={estilos.todos} onClick={props.aoMarcarTodos}>
          Marcar todos
        </button>
      )}
    </fieldset>
  );
}

export const SITUACOES = [
  { id: 'sim', nome: 'Ativo' },
  { id: 'nao', nome: 'Inativo' },
];

export const alternar = (lista: string[], id: string) =>
  lista.includes(id) ? lista.filter((i) => i !== id) : [...lista, id];
