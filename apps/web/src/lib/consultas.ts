/** Consultas públicas e gratuitas de CEP e CNPJ, feitas direto do navegador. Cada uma tem uma reserva. */

async function ler(url: string): Promise<Record<string, unknown> | null> {
  const corte = new AbortController();
  const prazo = setTimeout(() => corte.abort(), 8000);
  try {
    const r = await fetch(url, { signal: corte.signal, referrerPolicy: 'no-referrer' });
    if (r.status === 404 || r.status === 400) return null;
    if (!r.ok) throw new Error('indisponível');
    return await r.json();
  } finally {
    clearTimeout(prazo);
  }
}

const t = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

export interface Endereco { rua: string; bairro: string; cidade: string; uf: string }

/** null = CEP não existe. Erro = os dois serviços fora do ar. */
export async function buscarCep(cep: string): Promise<Endereco | null> {
  try {
    const d = await ler(`https://viacep.com.br/ws/${cep}/json/`);
    if (!d || d.erro) return null;
    return { rua: t(d.logradouro), bairro: t(d.bairro), cidade: t(d.localidade), uf: t(d.uf) };
  } catch {
    const d = await ler(`https://brasilapi.com.br/api/cep/v1/${cep}`);
    return d && { rua: t(d.street), bairro: t(d.neighborhood), cidade: t(d.city), uf: t(d.state) };
  }
}

/** A Receita escreve tudo em maiúsculas. */
export function nomeProprio(v: string) {
  return v
    .toLocaleLowerCase('pt-BR')
    .replace(/(^|[\s(/.-])(\p{L})/gu, (_, antes, letra) => antes + letra.toLocaleUpperCase('pt-BR'))
    .replace(/(\s)(De|Da|Do|Das|Dos|E)(?=\s)/g, (_, espaco, p) => espaco + p.toLocaleLowerCase('pt-BR'))
    .replace(/\b(Ltda|Me|Epp|Eireli|Mei|Sa|Ii|Iii|Iv)\b/g, (p) => (p === 'Ltda' || p === 'Eireli' ? p : p.toUpperCase()));
}

export interface Empresa extends Endereco {
  razaoSocial: string;
  nomeFantasia: string;
  situacao: string;
  atividade: string;
  abertura: string;
  cep: string;
  numero: string;
  complemento: string;
  telefone: string;
}

export async function buscarCnpj(cnpj: string): Promise<Empresa | null> {
  let d: Record<string, unknown> | null;
  try {
    d = await ler(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
  } catch {
    d = await ler(`https://minhareceita.org/${cnpj}`);
  }
  if (!d || !d.razao_social) return null;
  const tipo = t(d.descricao_tipo_de_logradouro);
  const logradouro = t(d.logradouro);
  const rua = tipo && logradouro && !logradouro.toUpperCase().startsWith(tipo.toUpperCase()) ? `${tipo} ${logradouro}` : logradouro;
  const numero = t(d.numero);
  return {
    razaoSocial: nomeProprio(t(d.razao_social)),
    nomeFantasia: nomeProprio(t(d.nome_fantasia)),
    situacao: nomeProprio(t(d.descricao_situacao_cadastral)),
    atividade: t(d.cnae_fiscal_descricao),
    abertura: t(d.data_inicio_atividade).split('-').reverse().join('/'),
    cep: t(d.cep),
    rua: nomeProprio(rua),
    numero: /^s\/?n$/i.test(numero) ? 'S/N' : numero,
    complemento: nomeProprio(t(d.complemento).replace(/\s+/g, ' ')),
    bairro: nomeProprio(t(d.bairro)),
    cidade: nomeProprio(t(d.municipio)),
    uf: t(d.uf),
    telefone: t(d.ddd_telefone_1),
  };
}
