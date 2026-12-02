/**
 * Reads the GMV ranking and the top-selling videos from Supabase (functions in
 * supabase/migrations/20261202010000_creator_gmv_lives.sql), plus preview/remix from the API.
 */
import { authedFetch } from './api.ts';
import { supabase } from './supabase.ts';
import { CreatorGmvRow, GmvPeriod, TopVideo, mapRankingRow, mapTopVideoRow } from './gmvRanking.ts';

export async function fetchCreatorGmvRanking(period: GmvPeriod, limit = 20): Promise<CreatorGmvRow[]> {
  const { data, error } = await supabase.rpc('creator_gmv_ranking', { p_period: period, p_limit: limit });
  if (error) throw new Error('Não foi possível carregar o ranking de vendas.');
  return (Array.isArray(data) ? data : []).map((r) => mapRankingRow(r as Record<string, unknown>));
}

export async function fetchTopSellingVideos(period: GmvPeriod, limit = 12): Promise<TopVideo[]> {
  const { data, error } = await supabase.rpc('top_selling_videos', { p_period: period, p_limit: limit });
  if (error) throw new Error('Não foi possível carregar os vídeos que mais vendem.');
  return (Array.isArray(data) ? data : []).map((r) => mapTopVideoRow(r as Record<string, unknown>));
}

export interface VideoPreview {
  thumbnailUrl: string | null;
  authorName: string;
  authorUrl: string | null;
  title: string;
}

export async function fetchVideoPreview(videoId: string): Promise<VideoPreview | null> {
  try {
    const res = await authedFetch(`/api/tiktok/video-preview?id=${encodeURIComponent(videoId)}`);
    if (!res.ok) return null;
    return (await res.json()) as VideoPreview;
  } catch {
    return null;
  }
}

export interface RemixScript {
  whatWorked: string[];
  hook: string;
  scenes: Array<{ time: string; show: string; say: string }>;
  cta: string;
  caption: string;
}

export async function requestRemix(video: TopVideo, period: GmvPeriod): Promise<RemixScript> {
  const res = await authedFetch('/api/creator/remix-script', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      videoId: video.tiktokVideoId,
      title: video.title || '',
      period,
      gmvBrl: video.gmvBrl,
      orders: video.orders,
      views: video.views,
      ctr: video.ctr,
      conversionRate: video.conversionRate,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { remix?: RemixScript; error?: string };
  if (!res.ok || !body.remix) throw new Error(body.error || 'Não foi possível gerar o roteiro agora.');
  return body.remix;
}
