/**
 * Mansory Intelligence (admin): link stores to AdsPower profiles and run screenshot captures.
 * Orchestrated from the admin's browser: local agent → private Storage → /api/intelligence/extract
 * (Claude, server-side) → intelligence_captures. RLS restricts everything to admins.
 */
import { supabase } from './supabase.ts';
import { authedFetch } from './api.ts';
import { agent, AgentError } from './sellerAgent.ts';
import { sha256Hex, storeMatches } from './intelligenceMatch.ts';

export { sha256Hex, storeMatches };

export const EVIDENCE_BUCKET = 'intelligence-evidence';
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

export type CaptureStatus = 'ok' | 'precisa_login' | 'erro' | 'loja_divergente';

export interface Extraction {
  loja_visivel: string;
  pagina_detectada: string;
  periodo_visivel: string;
  tabelas: { titulo: string; colunas: string[]; linhas: string[][] }[];
  indicadores: { nome: string; valor: string; unidade: string }[];
  paginacao: { atual: number | null; total: number | null; ha_mais: boolean };
  campos_duvidosos: string[];
  confianca: number;
  observacoes: string;
}

export interface CaptureRecord {
  id: string;
  storeId: string;
  profileId: string;
  page: 'produtos';
  status: CaptureStatus;
  capturedAt: string;
  evidencePath: string;
  imageSha256: string;
  visibleStoreName: string;
  storeMatches: boolean | null;
  confidence: number | null;
  extracted: Partial<Extraction>;
  doubtfulFields: string[];
  model: string;
  inputTokens: number;
  outputTokens: number;
  error: string;
  /** True when the extraction was reused from an identical, recent screenshot. */
  reused?: boolean;
}

type Row = Record<string, unknown>;

function fromRow(r: Row): CaptureRecord {
  return {
    id: String(r.id),
    storeId: String(r.store_id),
    profileId: String(r.adspower_profile_id || ''),
    page: 'produtos',
    status: r.status as CaptureStatus,
    capturedAt: String(r.captured_at || ''),
    evidencePath: String(r.evidence_path || ''),
    imageSha256: String(r.image_sha256 || ''),
    visibleStoreName: String(r.visible_store_name || ''),
    storeMatches: typeof r.store_matches === 'boolean' ? r.store_matches : null,
    confidence: r.confidence == null ? null : Number(r.confidence),
    extracted: (r.extracted && typeof r.extracted === 'object' ? r.extracted : {}) as Partial<Extraction>,
    doubtfulFields: Array.isArray(r.doubtful_fields) ? (r.doubtful_fields as string[]) : [],
    model: String(r.model || ''),
    inputTokens: Number(r.input_tokens) || 0,
    outputTokens: Number(r.output_tokens) || 0,
    error: String(r.error || ''),
  };
}

export async function listLinkedProfiles(): Promise<Record<string, { profileId: string; label: string }>> {
  const { data, error } = await supabase.from('store_browser_profiles').select('store_id, adspower_profile_id, profile_label');
  if (error) throw new Error('Não foi possível ler os perfis ligados.');
  const out: Record<string, { profileId: string; label: string }> = {};
  for (const r of (data || []) as Row[]) out[String(r.store_id)] = { profileId: String(r.adspower_profile_id), label: String(r.profile_label || '') };
  return out;
}

export async function linkProfile(storeId: string, profileId: string, label: string): Promise<void> {
  const { error } = await supabase
    .from('store_browser_profiles')
    .upsert({ store_id: storeId, adspower_profile_id: profileId, profile_label: label.slice(0, 120), linked_at: new Date().toISOString() });
  if (error) throw new Error(error.code === '23514' ? 'Perfil do AdsPower com formato inválido.' : 'Não foi possível ligar o perfil.');
}

export async function listCaptures(storeId: string, limit = 20): Promise<CaptureRecord[]> {
  const { data, error } = await supabase
    .from('intelligence_captures')
    .select('*')
    .eq('store_id', storeId)
    .order('captured_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error('Não foi possível ler o histórico de capturas.');
  return ((data || []) as Row[]).map(fromRow);
}

export async function evidenceUrl(path: string): Promise<string> {
  if (!path) return '';
  const { data } = await supabase.storage.from(EVIDENCE_BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl || '';
}

async function saveCapture(fields: Row): Promise<CaptureRecord> {
  const { data, error } = await supabase.from('intelligence_captures').insert(fields).select('*').single();
  if (error || !data) throw new Error('A captura foi feita, mas não foi possível registrá-la no banco.');
  return fromRow(data as Row);
}

const shortError = (e: unknown) => (e instanceof Error ? e.message : 'erro desconhecido').slice(0, 300);

/**
 * Runs one capture end to end and always records the outcome (ok / precisa_login / loja_divergente / erro).
 */
export async function runCapture(params: { token: string; storeId: string; storeName: string; profileId: string }): Promise<CaptureRecord> {
  const base = { store_id: params.storeId, adspower_profile_id: params.profileId, page: 'produtos' };
  let shot;
  try {
    shot = await agent.capture(params.token, { perfil: params.profileId, pagina: 'produtos' });
  } catch (e) {
    if (e instanceof AgentError && e.kind === 'busy') throw e;
    return saveCapture({ ...base, status: 'erro', error: shortError(e) });
  }
  if (shot.sessao === 'precisa_login' || !shot.imagem) {
    return saveCapture({ ...base, status: 'precisa_login', error: 'O perfil não está logado no Seller Center.' });
  }

  try {
    const hash = await sha256Hex(shot.imagem);
    const { data: last } = await supabase
      .from('intelligence_captures')
      .select('*')
      .eq('store_id', params.storeId)
      .eq('page', 'produtos')
      .eq('image_sha256', hash)
      .gte('captured_at', new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString())
      .order('captured_at', { ascending: false })
      .limit(1);
    const previous = ((last || []) as Row[])[0];
    if (previous && previous.status !== 'erro') {
      return { ...fromRow(previous), reused: true };
    }

    const path = `${params.storeId}/${crypto.randomUUID()}.jpg`;
    const bytes = Uint8Array.from(atob(shot.imagem), (c) => c.charCodeAt(0));
    const up = await supabase.storage.from(EVIDENCE_BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
    if (up.error) throw new Error('Não foi possível guardar o print como evidência.');

    const res = await authedFetch('/api/intelligence/extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ imagem: shot.imagem, mediaType: 'image/jpeg', texto: shot.texto || '', pagina: 'produtos', lojaEsperada: params.storeName }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string; extraction?: Extraction; usage?: { input_tokens: number; output_tokens: number }; model?: string };
    if (!res.ok || !body.extraction) {
      return saveCapture({ ...base, status: 'erro', evidence_path: path, image_sha256: hash, error: (body.error || `Falha na leitura (${res.status})`).slice(0, 300) });
    }
    const ex = body.extraction;
    const matches = storeMatches(params.storeName, ex.loja_visivel);
    return saveCapture({
      ...base,
      status: matches === false ? 'loja_divergente' : 'ok',
      evidence_path: path,
      image_sha256: hash,
      visible_store_name: ex.loja_visivel.slice(0, 160),
      store_matches: matches,
      confidence: Math.min(1, Math.max(0, ex.confianca)),
      extracted: ex,
      doubtful_fields: ex.campos_duvidosos.slice(0, 100),
      model: (body.model || '').slice(0, 80),
      input_tokens: body.usage?.input_tokens || 0,
      output_tokens: body.usage?.output_tokens || 0,
    });
  } catch (e) {
    return saveCapture({ ...base, status: 'erro', error: shortError(e) });
  }
}
