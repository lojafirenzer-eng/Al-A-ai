/**
 * Parser/validator for the "Leitor do Seller" export (tools/leitor-seller, format
 * mansory.seller-video-metrics.v1). Pure: no Supabase imports, unit-tested.
 * Everything is re-validated by the database (checks + RLS + guard triggers).
 */
export const SELLER_EXPORT_FORMAT = 'mansory.seller-video-metrics.v1';
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 20000;

export interface VideoMetricRow {
  tiktok_video_id: string;
  kind: 'organic' | 'ad';
  period: '1d' | '7d' | '28d';
  collected_on: string;
  source: 'tiktok_seller_center_local';
  gmv_brl: number | null;
  orders: number | null;
  items_sold: number | null;
  views: number | null;
  impressions: number | null;
  clicks: number | null;
  ctr: number | null;
  conversion_rate: number | null;
  ad_cost_brl: number | null;
  ad_roi: number | null;
  title: string | null;
  posted_on: string | null;
  metrics: Record<string, number>;
}

export interface ParsedSellerExport {
  rows: VideoMetricRow[];
  readAt: string | null;
  organicCount: number;
  adCount: number;
  skipped: number;
}

const VIDEO_ID = /^\d{15,22}$/;
const KEY = /^[a-zA-Z0-9_]{1,60}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const nonNeg = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
const int = (v: unknown): number | null => {
  const n = nonNeg(v);
  return n == null ? null : Math.round(n);
};
const anyNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function numbersOnly(o: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const [k, v] of Object.entries(o as Record<string, unknown>).slice(0, 80)) {
    if (KEY.test(k) && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

/** Brasília calendar day of a reading (the collector runs in Brazil). */
export function collectedOn(iso: string | null | undefined, fallback = new Date()): string {
  const ms = iso ? Date.parse(iso) : NaN;
  const base = Number.isFinite(ms) ? ms : fallback.getTime();
  return new Date(base - 3 * 3600_000).toISOString().slice(0, 10);
}

function toRow(raw: Record<string, unknown>, kind: 'organic' | 'ad', fallbackRead: string | null): VideoMetricRow | null {
  const id = String(raw.video_id ?? '');
  const period = raw.period === '7d' || raw.period === '1d' ? raw.period : raw.period === '28d' ? '28d' : null;
  if (!VIDEO_ID.test(id) || !period) return null;
  const posted = typeof raw.posted_on === 'string' && DATE.test(raw.posted_on) ? raw.posted_on : null;
  return {
    tiktok_video_id: id,
    kind,
    period,
    collected_on: collectedOn((raw.read_at as string) || fallbackRead),
    source: 'tiktok_seller_center_local',
    gmv_brl: nonNeg(raw.gmv_brl),
    orders: int(raw.orders),
    items_sold: int(raw.items_sold),
    views: int(raw.views),
    impressions: int(raw.impressions),
    clicks: int(raw.clicks),
    ctr: nonNeg(raw.ctr),
    conversion_rate: nonNeg(raw.conversion_rate),
    ad_cost_brl: nonNeg(raw.ad_cost_brl),
    ad_roi: anyNum(raw.ad_roi),
    title: kind === 'ad' && typeof raw.title === 'string' ? raw.title.slice(0, 90) : null,
    posted_on: posted,
    metrics: numbersOnly(raw.metrics),
  };
}

/** Throws an Error with a Portuguese message when the file is not a valid export. */
export function parseSellerExport(text: string): ParsedSellerExport {
  if (text.length > MAX_IMPORT_BYTES) throw new Error('Arquivo grande demais (máximo 5 MB).');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um JSON válido. Use o "mansory-videos.json" gerado pelo Leitor do Seller.');
  }
  const d = data as Record<string, unknown>;
  if (!d || d.format !== SELLER_EXPORT_FORMAT) {
    throw new Error('Formato não reconhecido. Gere o arquivo com "4 - Exportar para a Mansory".');
  }
  const readAt = typeof d.last_read_at === 'string' ? d.last_read_at : typeof d.exported_at === 'string' ? d.exported_at : null;
  const videos = Array.isArray(d.videos) ? d.videos : [];
  const ads = Array.isArray(d.ads) ? d.ads : [];
  if (videos.length + ads.length > MAX_IMPORT_ROWS) throw new Error('Arquivo com linhas demais para uma importação.');

  const byKey = new Map<string, VideoMetricRow>();
  let skipped = 0;
  for (const [list, kind] of [[videos, 'organic'], [ads, 'ad']] as const) {
    for (const item of list) {
      const row = item && typeof item === 'object' ? toRow(item as Record<string, unknown>, kind, readAt) : null;
      if (!row) {
        skipped++;
        continue;
      }
      // Same video/kind/period/day twice in one file: keep the last one (DB is unique on it).
      byKey.set(`${row.tiktok_video_id}|${row.kind}|${row.period}|${row.collected_on}`, row);
    }
  }
  const rows = [...byKey.values()];
  return {
    rows,
    readAt,
    organicCount: rows.filter((r) => r.kind === 'organic').length,
    adCount: rows.filter((r) => r.kind === 'ad').length,
    skipped,
  };
}
