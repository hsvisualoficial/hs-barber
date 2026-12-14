const SECRETO = /password|senha|token|otp|secret|api[-_]?key|authorization/i;

/** Tira senhas e chaves antes de escrever qualquer coisa no registro de erros. */
export function ocultar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ocultar);
  if (!valor || typeof valor !== 'object') return valor;
  return Object.fromEntries(
    Object.entries(valor).map(([chave, v]) => [chave, SECRETO.test(chave) ? '[oculto]' : ocultar(v)])
  );
}
