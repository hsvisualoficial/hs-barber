'use client';

/** O dono libera ou tira o acesso do colaborador. Vale na hora, sem “Salvar”. */
import { useState } from 'react';
import base from '../clientes/Clientes.module.css';
import estilos from './cadastro.module.css';
import { chamar, Escolhas } from './comum';

interface Props {
  membro: { id: string; email: string | null; hasAccess: boolean; isActive: boolean };
  aoMudar: () => void;
}

const OPCOES = [
  { id: 'sim', nome: 'Sim' },
  { id: 'nao', nome: 'Não' },
];

export function AcessoEquipe({ membro, aoMudar }: Props) {
  const [quer, setQuer] = useState(membro.hasAccess);
  const [email, setEmail] = useState(membro.email ?? '');
  const [senha, setSenha] = useState('');
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function executar(acao: () => Promise<void>) {
    setErro('');
    setAviso('');
    setOcupado(true);
    try {
      await acao();
      aoMudar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  function gerar() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErro('Escreva o e-mail que ele vai usar para entrar.');
    executar(async () => {
      const r = await chamar<{ password: string }>(`/api/team/${membro.id}/access`, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setSenha(r.password);
    });
  }

  function escolher(id: string) {
    if (ocupado) return;
    setQuer(id === 'sim');
    setSenha('');
    setErro('');
    setAviso('');
    if (id === 'nao' && membro.hasAccess) {
      executar(async () => {
        await chamar(`/api/team/${membro.id}/access`, { method: 'DELETE' });
        setAviso('Acesso bloqueado.');
      });
    }
  }

  if (!membro.isActive) {
    return <p className={base.nota}>Para liberar o acesso, deixe o colaborador Ativo e salve.</p>;
  }

  return (
    <div className={estilos.acesso}>
      <Escolhas titulo="Pode entrar no sistema?" opcoes={OPCOES} marcadas={[quer ? 'sim' : 'nao']} aoTocar={escolher} />
      {aviso && (
        <p className={base.nota} role="status">
          {aviso}
        </p>
      )}
      {quer && (
        <>
          <label>
            E-mail para entrar
            <input
              type="email"
              value={email}
              maxLength={120}
              onChange={(e) => setEmail(e.target.value)}
              // O Enter aqui não pode salvar a ficha inteira.
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), gerar())}
              placeholder="nome@email.com"
              autoComplete="off"
            />
          </label>
          <button type="button" className={base.primario} onClick={gerar} disabled={ocupado}>
            {ocupado ? 'Aguarde…' : membro.hasAccess ? 'Gerar outra senha provisória' : 'Gerar senha provisória'}
          </button>
          {senha ? (
            <p className={estilos.senha} role="status">
              Senha provisória: <strong>{senha}</strong>
              <span>Anote e entregue a ele. Ela aparece só desta vez.</span>
            </p>
          ) : (
            <p className={base.nota}>No primeiro acesso ele cria a senha dele.</p>
          )}
        </>
      )}
      {erro && (
        <p className={base.erro} role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}
