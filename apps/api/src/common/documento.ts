/** CPF e CNPJ, inclusive o CNPJ com letras (Receita Federal, 2026). */
export const limparDocumento = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, '');

function digito(base: string, pesos: number[]) {
  const soma = [...base].reduce((t, c, i) => t + (c.charCodeAt(0) - 48) * pesos[i], 0);
  const resto = soma % 11;
  return String(resto < 2 ? 0 : 11 - resto);
}

export function cpfValido(v: string) {
  if (!/^\d{11}$/.test(v) || /^(\d)\1{10}$/.test(v)) return false;
  const pesos = (n: number) => Array.from({ length: n }, (_, i) => n + 1 - i);
  const a = digito(v.slice(0, 9), pesos(9));
  const b = digito(v.slice(0, 9) + a, pesos(10));
  return v.endsWith(a + b);
}

function cnpjValido(v: string) {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(v) || /^(.)\1{13}$/.test(v)) return false;
  const pesos = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const a = digito(v.slice(0, 12), pesos.slice(1));
  const b = digito(v.slice(0, 12) + a, pesos);
  return v.endsWith(a + b);
}

export const documentoValido = (v: string) => cpfValido(v) || cnpjValido(v);
