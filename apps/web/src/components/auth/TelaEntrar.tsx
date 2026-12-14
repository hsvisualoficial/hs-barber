'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Figtree } from 'next/font/google';
import { chamarComSessao, obterSessao } from '@/lib/sessao';
import estilos from './TelaEntrar.module.css';

const figtree = Figtree({ subsets: ['latin'], weight: ['400', '600', '700'] });

type Tipo = 'estabelecimento' | 'gestor';
type Passo = 'entrar' | 'trocar';

async function chamar(caminho: string, corpo: unknown, token?: string) {
  let resposta: Response;
  try {
    resposta = await fetch(`/api/auth/${caminho}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new Error('Sem conexão. Confira sua internet e tente de novo.');
  }

  const json = await resposta.json().catch(() => null);
  if (!resposta.ok || !json?.success) {
    throw new Error(json?.error?.message || json?.message || 'Não foi possível concluir. Tente de novo.');
  }
  return json.data;
}

function Olho() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function CampoSenha(props: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  autoComplete: string;
  dica?: string;
}) {
  const [ver, setVer] = useState(false);
  return (
    <div className={estilos.grupo}>
      <label htmlFor={props.id}>{props.rotulo}</label>
      <div className={estilos.campo}>
        <input
          id={props.id}
          type={ver ? 'text' : 'password'}
          value={props.valor}
          onChange={(e) => props.aoMudar(e.target.value)}
          autoComplete={props.autoComplete}
          placeholder={props.dica}
          required
        />
        <button type="button" className={estilos.olho} aria-label={ver ? 'Esconder a senha' : 'Mostrar a senha'} onClick={() => setVer(!ver)}>
          <Olho />
        </button>
      </div>
    </div>
  );
}

export function TelaEntrar({ tipo }: { tipo: Tipo }) {
  const router = useRouter();
  const gestor = tipo === 'gestor';
  const rotaLogin = gestor ? 'manager/login' : 'login';
  const rotaTroca = gestor ? 'manager/change-password' : 'change-password';

  const [passo, setPasso] = useState<Passo>('entrar');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [nova, setNova] = useState('');
  const [repetida, setRepetida] = useState('');
  const [token, setToken] = useState('');
  const [erro, setErro] = useState('');
  const [ajuda, setAjuda] = useState(false);
  const [enviando, setEnviando] = useState(false);

  function concluir(dados: any) {
    if (gestor) {
      localStorage.setItem('managerAccessToken', dados.accessToken);
      localStorage.setItem('managerRefreshToken', dados.refreshToken);
      router.push('/gestor/painel');
      return;
    }
    localStorage.setItem('accessToken', dados.accessToken);
    localStorage.setItem('refreshToken', dados.refreshToken);
    localStorage.setItem('userRole', dados.user.role);
    router.push(dados.user.role === 'PROFESSIONAL' ? '/profissional/meu-painel' : '/dashboard');
  }

  async function executar(acao: () => Promise<void>) {
    setErro('');
    setEnviando(true);
    try {
      await acao();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  function entrar(e: React.FormEvent) {
    e.preventDefault();
    executar(async () => {
      const dados = await chamar(rotaLogin, { email: email.trim(), password: senha });
      const provisoria = gestor ? dados.manager.isProvisional : dados.user.isProvisional;
      if (provisoria) {
        setToken(dados.accessToken);
        setPasso('trocar');
      } else {
        concluir(dados);
      }
    });
  }

  function trocar(e: React.FormEvent) {
    e.preventDefault();
    if (nova.length < 8) return setErro('A nova senha precisa ter pelo menos 8 caracteres.');
    if (nova !== repetida) return setErro('As duas senhas não são iguais.');
    if (nova === senha) return setErro('A nova senha precisa ser diferente da provisória.');
    executar(async () => {
      await chamar(rotaTroca, { currentPassword: senha, newPassword: nova }, token);
      // A troca encerra a sessão: entra de novo com a senha nova.
      concluir(await chamar(rotaLogin, { email: email.trim(), password: nova }));
      setSenha('');
      setNova('');
      setRepetida('');
    });
  }

  // Quem já está conectado não precisa digitar a senha de novo.
  useEffect(() => {
    async function seguir() {
      if (gestor) {
        if (!localStorage.getItem('managerAccessToken')) return;
        const r = await chamarComSessao('gestor', '/api/auth/manager/me');
        const j = r.ok ? await r.json() : null;
        if (j?.success && !j.data.manager.isProvisional) router.replace('/gestor/painel');
        return;
      }
      const atual = await obterSessao();
      if (atual && !atual.user.passwordProvisional) {
        router.replace(atual.user.role === 'PROFESSIONAL' ? '/profissional/meu-painel' : '/dashboard');
      }
    }
    seguir().catch(() => {});
  }, [gestor, router]);

  return (
    <main className={`${estilos.pagina} ${figtree.className}`}>
      <img className={estilos.fundo} src="/auth/fundo.jpg" alt="" />
      <div className={estilos.canto} aria-hidden="true" />
      <img className={estilos.logo} src="/auth/logo.png" alt="HS Barber, sistema de gestão para barbearia" />

      <div className={estilos.coluna}>
        {passo === 'entrar' && (
          <form onSubmit={entrar} className={estilos.form}>
            <div>
              <h1>{gestor ? 'Acesso do gestor' : 'Entrar'}</h1>
              <p className={estilos.sub}>{gestor ? 'Administração geral do sistema.' : 'Acesse o painel da sua barbearia.'}</p>
            </div>
            <div className={estilos.grupo}>
              <label htmlFor="email">E-mail</label>
              <div className={estilos.campo}>
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="seu@email.com" required />
              </div>
            </div>
            <CampoSenha id="senha" rotulo="Senha" valor={senha} aoMudar={setSenha} autoComplete="current-password" dica="Sua senha" />
            <div className={estilos.linha}>
              <button type="button" className={estilos.link} onClick={() => setAjuda(!ajuda)}>Esqueci minha senha</button>
            </div>
            {ajuda && (
              <p className={estilos.aviso}>
                {gestor ? 'Peça o suporte técnico para redefinir a senha do gestor.' : 'Peça uma senha provisória ao gestor do sistema.'}
              </p>
            )}
            {erro && <p className={estilos.erro} role="alert">{erro}</p>}
            <button type="submit" className={estilos.botao} disabled={enviando}>{enviando ? 'Entrando...' : 'Entrar'}</button>
          </form>
        )}

        {passo === 'trocar' && (
          <form onSubmit={trocar} className={estilos.form}>
            <div>
              <h1>Crie sua senha</h1>
              <p className={estilos.sub}>A senha provisória só vale uma vez.</p>
            </div>
            <CampoSenha id="nova" rotulo="Nova senha" valor={nova} aoMudar={setNova} autoComplete="new-password" dica="Pelo menos 8 caracteres" />
            <CampoSenha id="repetida" rotulo="Repita a nova senha" valor={repetida} aoMudar={setRepetida} autoComplete="new-password" />
            {erro && <p className={estilos.erro} role="alert">{erro}</p>}
            <button type="submit" className={estilos.botao} disabled={enviando}>{enviando ? 'Salvando...' : 'Salvar e entrar'}</button>
          </form>
        )}
      </div>

      <div className={estilos.busto} aria-hidden="true">
        <img src="/auth/fundo-celular.jpg" alt="" />
      </div>
    </main>
  );
}
