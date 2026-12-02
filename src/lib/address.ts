/**
 * Endereço postal do criador (dado pessoal: fica em creator_private, visível só para o dono e o admin).
 * Puro: sem Supabase. O banco revalida tamanhos e formato do CEP (migração 20261202020000).
 */
export const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export interface PostalAddress {
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  uf: string;
}

export type AddressErrors = Partial<Record<keyof PostalAddress, string>>;

export const ADDRESS_LIMITS = { street: 160, number: 20, complement: 80, district: 100, city: 100 } as const;

export function emptyAddress(uf = 'SP'): PostalAddress {
  return { cep: '', street: '', number: '', complement: '', district: '', city: '', uf };
}

/** Só os dígitos, no máximo 8. PURE. */
export function normalizeCep(v: string): string {
  return String(v || '').replace(/\D/g, '').slice(0, 8);
}

export function formatCep(v: string): string {
  const d = normalizeCep(v);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

const clean = (v: string) => String(v || '').replace(/\s+/g, ' ').trim();

export function validateAddress(a: PostalAddress): AddressErrors {
  const e: AddressErrors = {};
  if (normalizeCep(a.cep).length !== 8) e.cep = 'Informe o CEP com 8 números.';
  if (clean(a.street).length < 3) e.street = 'Informe a rua, avenida ou travessa.';
  else if (clean(a.street).length > ADDRESS_LIMITS.street) e.street = 'Endereço longo demais.';
  const num = clean(a.number);
  if (!num) e.number = 'Informe o número (ou S/N se não houver).';
  else if (num.length > ADDRESS_LIMITS.number) e.number = 'Número longo demais.';
  if (clean(a.complement).length > ADDRESS_LIMITS.complement) e.complement = 'Complemento longo demais.';
  if (clean(a.district).length < 2) e.district = 'Informe o bairro.';
  else if (clean(a.district).length > ADDRESS_LIMITS.district) e.district = 'Bairro longo demais.';
  if (clean(a.city).length < 2) e.city = 'Informe a cidade.';
  else if (clean(a.city).length > ADDRESS_LIMITS.city) e.city = 'Cidade longa demais.';
  if (!(BRAZIL_UFS as readonly string[]).includes(a.uf)) e.uf = 'Escolha o estado.';
  return e;
}

/** Versão limpa para gravar. PURE. */
export function cleanAddress(a: PostalAddress): PostalAddress {
  return {
    cep: normalizeCep(a.cep),
    street: clean(a.street).slice(0, ADDRESS_LIMITS.street),
    number: clean(a.number).slice(0, ADDRESS_LIMITS.number),
    complement: clean(a.complement).slice(0, ADDRESS_LIMITS.complement),
    district: clean(a.district).slice(0, ADDRESS_LIMITS.district),
    city: clean(a.city).slice(0, ADDRESS_LIMITS.city),
    uf: a.uf,
  };
}

export function formatAddress(a: PostalAddress): string {
  const first = [clean(a.street), clean(a.number), clean(a.complement)].filter(Boolean).join(', ');
  return [first, clean(a.district), `${clean(a.city)}/${a.uf}`, `CEP ${formatCep(a.cep)}`].filter(Boolean).join(' · ');
}

/** URL pública do ViaCEP, só com CEP de 8 dígitos. PURE. */
export function viaCepUrl(cep: string): string | null {
  const d = normalizeCep(cep);
  return d.length === 8 ? `https://viacep.com.br/ws/${d}/json/` : null;
}

export function parseViaCep(json: unknown): Partial<Pick<PostalAddress, 'street' | 'district' | 'city' | 'uf'>> | null {
  const j = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
  if (j.erro) return null;
  const out: Partial<Pick<PostalAddress, 'street' | 'district' | 'city' | 'uf'>> = {};
  if (typeof j.logradouro === 'string' && j.logradouro.trim()) out.street = clean(j.logradouro);
  if (typeof j.bairro === 'string' && j.bairro.trim()) out.district = clean(j.bairro);
  if (typeof j.localidade === 'string' && j.localidade.trim()) out.city = clean(j.localidade);
  if (typeof j.uf === 'string' && (BRAZIL_UFS as readonly string[]).includes(j.uf)) out.uf = j.uf;
  return out;
}

/** Busca no ViaCEP (preenchimento opcional; o criador pode corrigir). Nunca lança erro. */
export async function lookupCep(cep: string, fetchImpl: typeof fetch = fetch) {
  const url = viaCepUrl(cep);
  if (!url) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetchImpl(url, { signal: ctrl.signal });
    clearTimeout(t);
    return res.ok ? parseViaCep(await res.json()) : null;
  } catch {
    return null;
  }
}

/** Colunas de creator_private. PURE. */
export function addressToRow(a: PostalAddress) {
  const c = cleanAddress(a);
  return { cep: c.cep, street: c.street, street_number: c.number, complement: c.complement, district: c.district, city: c.city, uf: c.uf };
}

/** Endereço salvo, ou null quando o criador ainda não informou (cadastros antigos). PURE. */
export function addressFromRow(r: Record<string, unknown> | null | undefined): PostalAddress | null {
  if (!r || !r.cep) return null;
  return {
    cep: String(r.cep || ''),
    street: String(r.street || ''),
    number: String(r.street_number || ''),
    complement: String(r.complement || ''),
    district: String(r.district || ''),
    city: String(r.city || ''),
    uf: String(r.uf || ''),
  };
}
