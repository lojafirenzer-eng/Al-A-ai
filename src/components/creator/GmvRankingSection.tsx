import { useEffect, useState } from 'react';
import { Copy, ExternalLink, PlayCircle, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import { formatBRL } from '../../lib/format.ts';
import { CreatorGmvRow, GmvPeriod, TopVideo, rankLabel, tiktokVideoUrl } from '../../lib/gmvRanking.ts';
import {
  RemixScript,
  VideoPreview,
  fetchCreatorGmvRanking,
  fetchTopSellingVideos,
  fetchVideoPreview,
  requestRemix,
} from '../../lib/gmvRankingService.ts';
import { BTN_PRIMARY, BTN_SECONDARY, DetailDrawer, EmptyState } from '../ui/MansoryUI.tsx';

const PERIODS: Array<{ id: GmvPeriod; label: string }> = [
  { id: '7d', label: 'Últimos 7 dias' },
  { id: '28d', label: 'Últimos 28 dias' },
];

const int = (n: number | null) => (n == null ? '—' : n.toLocaleString('pt-BR'));

function VideoCard({ video, onRemix }: { video: TopVideo; onRemix: (v: TopVideo) => void }) {
  const [preview, setPreview] = useState<VideoPreview | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetchVideoPreview(video.tiktokVideoId).then((p) => alive && setPreview(p));
    return () => {
      alive = false;
    };
  }, [video.tiktokVideoId]);

  const href = video.videoUrl || tiktokVideoUrl(video.tiktokVideoId, preview?.authorUrl);
  const title = video.title || preview?.title || 'Vídeo do TikTok Shop';

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="relative block aspect-[9/16] max-h-80 w-full bg-subtle"
        aria-label={`Ver no TikTok: ${title}`}
      >
        {preview?.thumbnailUrl && !imgFailed ? (
          <img
            src={preview.thumbnailUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-faint">
            <PlayCircle className="h-10 w-10" aria-hidden="true" />
          </span>
        )}
        <span className="absolute left-2 top-2 rounded-md bg-ink/80 px-2 py-1 text-xs font-semibold text-white tabular-nums">
          {formatBRL(video.gmvBrl)}
        </span>
      </a>
      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <p className="line-clamp-2 text-sm font-semibold text-ink">{title}</p>
        <p className="text-xs text-muted">
          {[video.storeName, video.creatorName || preview?.authorName].filter(Boolean).join(' · ') || 'Loja parceira'}
        </p>
        <dl className="grid grid-cols-3 gap-1.5 text-xs">
          <div>
            <dt className="text-faint">Pedidos</dt>
            <dd className="font-semibold text-ink tabular-nums">{int(video.orders)}</dd>
          </div>
          <div>
            <dt className="text-faint">Views</dt>
            <dd className="font-semibold text-ink tabular-nums">{int(video.views)}</dd>
          </div>
          <div>
            <dt className="text-faint"><abbr title="Conversão" className="no-underline">Conv.</abbr></dt>
            <dd className="font-semibold text-ink tabular-nums">
              {video.conversionRate == null ? '—' : `${(video.conversionRate * 100).toFixed(1)}%`}
            </dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-col gap-2 pt-2 sm:flex-row">
          <a href={href} target="_blank" rel="noopener noreferrer" className={`${BTN_SECONDARY} flex-1`}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Ver vídeo
          </a>
          <button type="button" onClick={() => onRemix(video)} className={`${BTN_PRIMARY} flex-1`}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Remodelar
          </button>
        </div>
      </div>
    </article>
  );
}

function scriptAsText(s: RemixScript): string {
  return [
    `Gancho: ${s.hook}`,
    '',
    ...s.scenes.map((c) => `[${c.time || '—'}] Mostrar: ${c.show}${c.say ? `\nFalar: ${c.say}` : ''}`),
    '',
    `Chamada: ${s.cta}`,
    `Legenda: ${s.caption}`,
  ].join('\n');
}

export function GmvRankingSection({ prizes }: { prizes: { first: number; second: number; third: number } }) {
  const [period, setPeriod] = useState<GmvPeriod>('28d');
  const [ranking, setRanking] = useState<CreatorGmvRow[]>([]);
  const [videos, setVideos] = useState<TopVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  const [remixVideo, setRemixVideo] = useState<TopVideo | null>(null);
  const [remix, setRemix] = useState<RemixScript | null>(null);
  const [remixBusy, setRemixBusy] = useState(false);
  const [remixError, setRemixError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    Promise.all([fetchCreatorGmvRanking(period, 20), fetchTopSellingVideos(period, 12)])
      .then(([r, v]) => {
        if (!alive) return;
        setRanking(r);
        setVideos(v);
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'Falha ao carregar.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [period, reload]);

  async function openRemix(video: TopVideo) {
    setRemixVideo(video);
    setRemix(null);
    setRemixError('');
    setCopied(false);
    setRemixBusy(true);
    try {
      setRemix(await requestRemix(video, period));
    } catch (err) {
      setRemixError(err instanceof Error ? err.message : 'Não foi possível gerar o roteiro agora.');
    } finally {
      setRemixBusy(false);
    }
  }

  async function copyScript() {
    if (!remix) return;
    try {
      await navigator.clipboard.writeText(scriptAsText(remix));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const me = ranking.find((r) => r.isMe);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-5" aria-labelledby="gmv-ranking-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-warning" aria-hidden="true" />
              <h2 id="gmv-ranking-title" className="text-lg font-semibold text-ink">
                Ranking de vendas (GMV)
              </h2>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              A premiação da Mansory é pelo GMV: o total vendido com os seus vídeos aprovados, lido do TikTok Shop.
              Quanto mais seus vídeos vendem, mais alto você fica.
            </p>
          </div>
          <div role="group" aria-label="Período" className="flex items-center gap-0.5 rounded-lg border border-line bg-subtle p-0.5">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={period === p.id}
                onClick={() => setPeriod(p.id)}
                className={`min-h-9 rounded-md px-3 text-[0.8rem] font-semibold whitespace-nowrap ${
                  period === p.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-sm">
          {[prizes.first, prizes.second, prizes.third].map((v, i) => (
            <span key={i} className="rounded-lg border border-line bg-subtle px-3 py-1.5 font-semibold text-ink tabular-nums">
              {rankLabel(i + 1)} {formatBRL(v)}
            </span>
          ))}
          <span className="self-center text-xs text-faint">Prêmios do Top 3, valores configurados pela Mansory.</span>
        </div>

        {loading ? (
          <div className="space-y-2" aria-busy="true" aria-label="Carregando ranking">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 animate-pulse rounded-lg bg-subtle" />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
            <button type="button" onClick={() => setReload((n) => n + 1)} className={BTN_SECONDARY}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Tentar de novo
            </button>
          </div>
        ) : ranking.length === 0 ? (
          <EmptyState
            title="Ainda não há vendas lidas neste período"
            description="O ranking aparece quando os vídeos aprovados de criadores tiverem vendas registradas pelo leitor do TikTok Shop."
          />
        ) : (
          <>
            {me && (
              <p className="rounded-lg bg-brand-soft px-4 py-2.5 text-sm text-brand-ink">
                Você está em <strong>{rankLabel(me.rank)}</strong> com {formatBRL(me.gmvBrl)} em vendas.
              </p>
            )}
            <ol className="divide-y divide-line rounded-xl border border-line">
              {ranking.map((r) => (
                <li
                  key={r.creatorId}
                  className={`flex items-center gap-3 px-4 py-3 ${r.isMe ? 'bg-brand-soft/50' : ''}`}
                  aria-current={r.isMe ? 'true' : undefined}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                      r.rank <= 3 ? 'bg-warning-soft text-warning' : 'bg-subtle text-muted'
                    }`}
                  >
                    {r.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {r.name} {r.isMe && <span className="font-normal text-brand-strong">(você)</span>}
                    </p>
                    <p className="truncate text-xs text-faint">
                      {r.tiktokHandle} · {r.videos} vídeo{r.videos === 1 ? '' : 's'} · {r.orders.toLocaleString('pt-BR')} pedidos
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">{formatBRL(r.gmvBrl)}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="top-videos-title">
        <div>
          <h2 id="top-videos-title" className="text-lg font-semibold text-ink">Vídeos que mais vendem</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Veja o que está vendendo no TikTok Shop das lojas parceiras. Toque em “Remodelar” para receber um roteiro
            novo inspirado no que deu certo no vídeo.
          </p>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true" aria-label="Carregando vídeos">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="aspect-[9/16] max-h-80 animate-pulse rounded-xl bg-subtle" />
            ))}
          </div>
        ) : !error && videos.length === 0 ? (
          <EmptyState
            title="Nenhum vídeo com vendas ainda"
            description="Os vídeos aparecem aqui assim que o leitor do TikTok Shop registrar vendas das lojas parceiras."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {videos.map((v) => (
              <VideoCard key={v.tiktokVideoId} video={v} onRemix={(x) => void openRemix(x)} />
            ))}
          </div>
        )}
      </section>

      <DetailDrawer
        open={Boolean(remixVideo)}
        title="Roteiro remodelado"
        subtitle={remixVideo ? `Inspirado em: ${remixVideo.title || 'vídeo do TikTok Shop'} · ${formatBRL(remixVideo.gmvBrl)}` : undefined}
        onClose={() => setRemixVideo(null)}
        footer={
          remix && (
            <button type="button" onClick={() => void copyScript()} className={`${BTN_PRIMARY} w-full`}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              {copied ? 'Roteiro copiado' : 'Copiar roteiro'}
            </button>
          )
        }
      >
        {remixBusy && (
          <div className="space-y-2" aria-busy="true" aria-label="Gerando roteiro">
            <p className="text-sm text-muted">Analisando o vídeo e escrevendo o roteiro…</p>
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 animate-pulse rounded-lg bg-subtle" />
            ))}
          </div>
        )}
        {remixError && (
          <div role="alert" className="space-y-3 rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
            <p>{remixError}</p>
            {remixVideo && (
              <button type="button" onClick={() => void openRemix(remixVideo)} className={BTN_SECONDARY}>
                Tentar de novo
              </button>
            )}
          </div>
        )}
        {remix && (
          <div className="space-y-5 text-sm">
            {remix.whatWorked.length > 0 && (
              <div>
                <h3 className="font-semibold text-ink">O que deu certo</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                  {remix.whatWorked.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <h3 className="font-semibold text-ink">Gancho (primeiros 3 segundos)</h3>
              <p className="mt-1 rounded-lg bg-brand-soft px-3 py-2 text-brand-ink">{remix.hook}</p>
            </div>
            <div>
              <h3 className="font-semibold text-ink">Cenas</h3>
              <ol className="mt-2 space-y-2">
                {remix.scenes.map((c, i) => (
                  <li key={i} className="rounded-lg border border-line px-3 py-2">
                    <p className="text-xs font-semibold text-faint tabular-nums">{c.time || `Cena ${i + 1}`}</p>
                    <p className="mt-0.5 text-ink">{c.show}</p>
                    {c.say && <p className="mt-1 text-muted">“{c.say}”</p>}
                  </li>
                ))}
              </ol>
            </div>
            {remix.cta && (
              <div>
                <h3 className="font-semibold text-ink">Chamada para compra</h3>
                <p className="mt-1 text-muted">{remix.cta}</p>
              </div>
            )}
            {remix.caption && (
              <div>
                <h3 className="font-semibold text-ink">Legenda</h3>
                <p className="mt-1 text-muted">{remix.caption}</p>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
