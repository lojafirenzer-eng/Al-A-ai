/**
 * Writes a parsed "Leitor do Seller" export into Supabase (video_metrics).
 * RLS + guard triggers decide who may write for which store.
 */
import { supabase } from './supabase.ts';
import { SELLER_EXPORT_FORMAT, type ParsedSellerExport } from './sellerImport.ts';

const CHUNK = 500;

export async function importSellerExport(params: {
  parsed: ParsedSellerExport;
  storeId: string | null;
  userId: string;
  fileName: string;
}): Promise<number> {
  const { parsed, storeId, userId, fileName } = params;
  const { data: batch, error: batchErr } = await supabase
    .from('metric_import_batches')
    .insert({
      store_id: storeId,
      source: 'tiktok_seller_center_local',
      file_name: fileName.slice(0, 200),
      format: SELLER_EXPORT_FORMAT,
      rows_count: parsed.rows.length,
      read_at: parsed.readAt,
      imported_by: userId,
    })
    .select('id')
    .single();
  if (batchErr || !batch) throw batchErr || new Error('batch');
  for (let i = 0; i < parsed.rows.length; i += CHUNK) {
    const chunk = parsed.rows.slice(i, i + CHUNK).map((r) => ({
      ...r,
      store_id: storeId,
      batch_id: batch.id,
      imported_by: userId,
    }));
    const { error } = await supabase
      .from('video_metrics')
      .upsert(chunk, { onConflict: 'store_id,tiktok_video_id,kind,period,collected_on,source' });
    if (error) throw error;
  }
  return parsed.rows.length;
}
