/** Sessão de quem está no navegador: confere, renova sozinha e encerra. */

type Perfil = 'usuario' | 'gestor';

const CHAVES = {
  usuario: { acesso: 'accessToken', renovacao: 'refreshToken', extra: ['userRole'] },
  gestor: { acesso: 'managerAccessToken', renovacao: 'managerRefreshToken', extra: [] },
};

export function limparSessao(perfil: Perfil) {
  const c = CHAVES[perfil];
  [c.acesso, c.renovacao, ...c.extra].forEach((chave) => localStorage.removeItem(chave));
}

// Uma renovação por vez: o servidor troca o token a cada renovação.
const renovando: Partial<Record<Perfil, Promise<boolean>>> = {};

function renovar(perfil: Perfil): Promise<boolean> {
  const c = CHAVES[perfil];
  renovando[perfil] ??= (async () => {
    const refreshToken = localStorage.getItem(c.renovacao);
    if (!refreshToken) return false;
    const resposta = await fetch('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (resposta.status === 401) return false;
    const json = await resposta.json().catch(() => null);
    if (!resposta.ok || !json?.data?.accessToken) throw new Error('Servidor indisponível');
    localStorage.setItem(c.acesso, json.data.accessToken);
    localStorage.setItem(c.renovacao, json.data.refreshToken);
    return true;
  })().finally(() => {
    delete renovando[perfil];
  });
  return renovando[perfil]!;
}

/** Chamada com o token; se venceu, renova uma vez e repete. */
export async function chamarComSessao(perfil: Perfil, url: string, opcoes: RequestInit = {}) {
  const pedir = () =>
    fetch(url, {
      ...opcoes,
      cache: 'no-store',
      headers: { ...opcoes.headers, Authorization: `Bearer ${localStorage.getItem(CHAVES[perfil].acesso)}` },
    });
  const resposta = await pedir();
  if (resposta.status === 401 && (await renovar(perfil))) return pedir();
  return resposta;
}

export interface Sessao {
  user: { name: string; email: string | null; role: string; passwordProvisional: boolean };
  business: { name: string };
}

/** null = precisa entrar. Erro = servidor ou internet fora (não derruba o login). */
export async function obterSessao(): Promise<Sessao | null> {
  if (!localStorage.getItem(CHAVES.usuario.acesso)) return null;
  const resposta = await chamarComSessao('usuario', '/api/auth/me');
  if ([401, 403, 404].includes(resposta.status)) return null;
  const json = await resposta.json().catch(() => null);
  if (!resposta.ok || !json?.success) throw new Error('Servidor indisponível');
  return json.data;
}

export async function sairDaSessao() {
  await chamarComSessao('usuario', '/api/auth/logout', { method: 'POST' }).catch(() => {});
  limparSessao('usuario');
}
