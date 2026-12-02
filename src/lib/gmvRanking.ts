/**
 * Creator GMV ranking + top-selling videos (data from the Leitor do Seller, table video_metrics).
 * The ranking links a creator to a video by the TikTok video ID inside the link the creator sent
 * (video_submissions.canonical_url). All numbers come from the database functions
 * public.creator_gmv_ranking / public.top_selling_videos; nothing here is simulated.
 */
const VIDEO_ID_IN_URL = /\/video\/(\d{15,22})(?:[/?#]|$)/;
const TIKTOK_PROFILE = /^https:\/\/www\.tiktok\.com\/@[A-Za-z0-9._-]{1,40}$/;

export type GmvPeriod = '7d' | '28d';

export interface CreatorGmvRow {
  rank: number;
  creatorId: string;
  name: string;
  tiktokHandle: string;
  gmvBrl: number;
  orders: number;
  videos: number;
  isMe: boolean;
}

export interface TopVideo {
  tiktokVideoId: string;
  title: string | null;
  gmvBrl: number;
  orders: number | null;
  views: number | null;
  ctr: number | null;
  conversionRate: number | null;
  storeName: string | null;
  creatorName: string | null;
  videoUrl: string | null;
  collectedOn: string;
}

/** TikTok video ID inside a video link, or null. PURE. */
export function tiktokVideoIdFromUrl(url: string): string | null {
  const m = VIDEO_ID_IN_URL.exec(String(url || ''));
  return m ? m[1] : null;
}

/** Link to watch the video: the author's profile when known, otherwise TikTok resolves by ID. PURE. */
export function tiktokVideoUrl(videoId: string, authorUrl: string | null | undefined): string {
  const base = authorUrl && TIKTOK_PROFILE.test(authorUrl) ? authorUrl : 'https://www.tiktok.com/@_';
  return `${base}/video/${videoId}`;
}

export const rankLabel = (n: number) => `${n}º`;

const num = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function mapRankingRow(r: Record<string, unknown>): CreatorGmvRow {
  return {
    rank: Number(r.rank) || 0,
    creatorId: String(r.creator_id ?? ''),
    name: String(r.name ?? ''),
    tiktokHandle: String(r.tiktok_handle ?? ''),
    gmvBrl: num(r.gmv_brl) ?? 0,
    orders: num(r.orders) ?? 0,
    videos: num(r.videos) ?? 0,
    isMe: r.is_me === true,
  };
}

export function mapTopVideoRow(r: Record<string, unknown>): TopVideo {
  return {
    tiktokVideoId: String(r.tiktok_video_id ?? ''),
    title: r.title ? String(r.title) : null,
    gmvBrl: num(r.gmv_brl) ?? 0,
    orders: num(r.orders),
    views: num(r.views),
    ctr: num(r.ctr),
    conversionRate: num(r.conversion_rate),
    storeName: r.store_name ? String(r.store_name) : null,
    creatorName: r.creator_name ? String(r.creator_name) : null,
    videoUrl: r.video_url ? String(r.video_url) : null,
    collectedOn: String(r.collected_on ?? ''),
  };
}
