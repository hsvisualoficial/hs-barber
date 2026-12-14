/** Formatos brasileiros. Regra do sistema: todo campo de dinheiro, telefone, CEP e CPF/CNPJ usa estas funções. */

export const soDigitos = (v: string) => v.replace(/\D/g, '');

/* Dinheiro: os números entram pela direita, como na maquininha. "4550" vira "45,50". */
export function dinheiro(digitado: string) {
  const d = soDigitos(digitado).replace(/^0+/, '').slice(0, 11);
  if (d) return (Number(d) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  // Um zero digitado vale 0,00; apagando, o campo esvazia.
  const zeros = soDigitos(digitado).length;
  return zeros === 1 || zeros >= 3 ? '0,00' : '';
}
export const dinheiroDe = (valor: number) => valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const valorDe = (texto: string) => (soDigitos(texto) ? Number(soDigitos(texto)) / 100 : NaN);

export function telefone(v: string) {
  let d = soDigitos(v);
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  const resto = d.slice(2);
  const corte = d.length === 11 ? 5 : 4;
  return `(${d.slice(0, 2)}) ${resto.length > corte ? `${resto.slice(0, corte)}-${resto.slice(corte)}` : resto}`;
}

export function cep(v: string) {
  const d = soDigitos(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/* CPF ou CNPJ, inclusive o CNPJ com letras (Receita Federal, 2026). */
export const limparDocumento = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, '');

export function documento(v: string) {
  const d = limparDocumento(v).slice(0, 14);
  const cpf = d.length <= 11 && /^\d*$/.test(d);
  const separadores: Record<number, string> = cpf ? { 3: '.', 6: '.', 9: '-' } : { 2: '.', 5: '.', 8: '/', 12: '-' };
  return [...d].map((c, i) => (separadores[i] ?? '') + c).join('');
}

function digito(base: string, pesos: number[]) {
  const soma = [...base].reduce((t, c, i) => t + (c.charCodeAt(0) - 48) * pesos[i], 0);
  const resto = soma % 11;
  return String(resto < 2 ? 0 : 11 - resto);
}

export function cpfValido(v: string) {
  const d = limparDocumento(v);
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const pesos = (n: number) => Array.from({ length: n }, (_, i) => n + 1 - i);
  const a = digito(d.slice(0, 9), pesos(9));
  return d.endsWith(a + digito(d.slice(0, 9) + a, pesos(10)));
}

export function cnpjValido(v: string) {
  const d = limparDocumento(v);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(.)\1{13}$/.test(d)) return false;
  const pesos = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const a = digito(d.slice(0, 12), pesos.slice(1));
  return d.endsWith(a + digito(d.slice(0, 12) + a, pesos));
}
