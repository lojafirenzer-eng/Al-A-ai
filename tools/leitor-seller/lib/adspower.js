'use strict';
/**
 * CLIENTE DA API LOCAL DO ADSPOWER (só neste computador).
 *
 * - O endereço só pode ser local (local.adspower.net / localhost / 127.0.0.1). Padrão: porta 50325.
 * - Chave opcional ADSPOWER_API_KEY (do .env deste PC): vai só no cabeçalho Authorization para o AdsPower,
 *   nunca para o painel da Mansory.
 * - Só abre e lista perfis. Não cria, apaga nem altera perfis (impressão digital, proxy etc.).
 */

const HOSTS_LOCAIS = new Set(['local.adspower.net', 'localhost', '127.0.0.1']);
const PADRAO = 'http://local.adspower.net:50325';
const TEMPO_LIMITE = 15_000;

function adsBase(env = process.env) {
  const bruto = (env.ADSPOWER_URL || PADRAO).trim().replace(/\/+$/, '');
  let u;
  try { u = new URL(bruto); } catch { throw new Error('ADSPOWER_URL inválido'); }
  if (u.protocol !== 'http:' || !HOSTS_LOCAIS.has(u.hostname)) {
    throw new Error('ADSPOWER_URL precisa ser um endereço local (local.adspower.net, localhost ou 127.0.0.1)');
  }
  return `${u.protocol}//${u.host}`;
}

function perfilValido(id) {
  return typeof id === 'string' && /^[a-z0-9]{4,32}$/i.test(id);
}

function parseInicio(json) {
  const ws = json && json.code === 0 && json.data && json.data.ws && json.data.ws.puppeteer;
  if (!ws || typeof ws !== 'string') throw new Error(`AdsPower não abriu o perfil${json && json.msg ? `: ${String(json.msg).slice(0, 120)}` : ''}`);
  return { ws };
}

async function chamar({ base, chave, caminho, fetchImpl = globalThis.fetch }) {
  const headers = chave ? { Authorization: `Bearer ${chave}` } : {};
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TEMPO_LIMITE);
  try {
    const res = await fetchImpl(`${base}${caminho}`, { headers, signal: ctrl.signal });
    return await res.json();
  } catch {
    throw new Error(`AdsPower não respondeu em ${base}. Abra o AdsPower e ligue a API local (Configurações → Local API).`);
  } finally {
    clearTimeout(t);
  }
}

/**
 * Nome do perfil sem dados de conta: muita gente guarda e-mail e "login:senha" no nome do perfil.
 * Esse nome vai para o painel e vira rótulo no banco, então tudo que parece e-mail ou login:senha
 * é retirado. PURA.
 */
function nomeSeguro(p) {
  const bruto = String(p.name || '');
  const limpo = bruto
    .split(/\s+/)
    .filter(t => t && !t.includes('@') && !/\S:\S/.test(t))
    .join(' ')
    .trim();
  const numero = String(p.serial_number || '').replace(/\D/g, '').slice(0, 10);
  const nome = [numero ? `#${numero}` : '', limpo].filter(Boolean).join(' ');
  return (nome || String(p.user_id || '')).slice(0, 120);
}

async function listarPerfis({ base, chave, fetchImpl } = {}) {
  const j = await chamar({ base, chave, fetchImpl, caminho: '/api/v1/user/list?page=1&page_size=100' });
  if (!j || j.code !== 0) throw new Error(`AdsPower recusou a lista de perfis${j && j.msg ? `: ${String(j.msg).slice(0, 120)}` : ''}`);
  const lista = (j.data && Array.isArray(j.data.list)) ? j.data.list : [];
  return lista
    .filter(p => perfilValido(String(p.user_id || '')))
    .map(p => ({ id: String(p.user_id), nome: nomeSeguro(p), grupo: nomeSeguro({ name: p.group_name }) }));
}

/** Usa o perfil já aberto ou abre. `jaAberto` diz se o perfil já estava aberto (então não o fechamos). */
async function abrirPerfil({ base, chave, id, fetchImpl } = {}) {
  if (!perfilValido(id)) throw new Error('perfil inválido');
  const ativo = await chamar({ base, chave, fetchImpl, caminho: `/api/v1/browser/active?user_id=${encodeURIComponent(id)}` });
  if (ativo && ativo.code === 0 && ativo.data && ativo.data.status === 'Active' && ativo.data.ws && ativo.data.ws.puppeteer) {
    return { ws: ativo.data.ws.puppeteer, jaAberto: true };
  }
  const inicio = await chamar({ base, chave, fetchImpl, caminho: `/api/v1/browser/start?user_id=${encodeURIComponent(id)}&open_tabs=1` });
  return { ...parseInicio(inicio), jaAberto: false };
}

module.exports = { adsBase, perfilValido, parseInicio, nomeSeguro, listarPerfis, abrirPerfil };
