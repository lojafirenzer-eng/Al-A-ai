/**
 * TikTok video link normalisation (used to detect duplicate submissions).
 * The database also enforces uniqueness on video_submissions.canonical_url.
 */
export function normalizeTikTokVideoUrl(rawUrl: string): {
  valid: boolean;
  canonicalUrl: string;
  linkLockId: string;
  videoId?: string;
  reason?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      canonicalUrl: '',
      linkLockId: '',
      reason: 'Informe o link público do vídeo no TikTok.',
    };
  }

  let parsed: URL;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    parsed = new URL(withProtocol);
  } catch {
    return {
      valid: false,
      canonicalUrl: '',
      linkLockId: '',
      reason: 'Link inválido. Cole a URL completa começando com https://www.tiktok.com/...',
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const isTikTokHost =
    host === 'tiktok.com' ||
    host.endsWith('.tiktok.com') ||
    host === 'vm.tiktok.com' ||
    host === 'vt.tiktok.com';

  if (!isTikTokHost) {
    return {
      valid: false,
      canonicalUrl: '',
      linkLockId: '',
      reason: 'Somente links oficiais do TikTok (tiktok.com, vm.tiktok.com ou vt.tiktok.com) são aceitos.',
    };
  }

  const videoIdMatch = parsed.pathname.match(/\/(?:video|photo)\/(\d{8,24})/i);
  const videoId = videoIdMatch?.[1];
  const cleanPath = parsed.pathname.replace(/\/+$/, '');

  const canonicalUrl = videoId
    ? `https://www.tiktok.com/video/${videoId}`
    : `https://${host}${cleanPath}`;

  const linkLockId = videoId
    ? `tt_vid_${videoId}`
    : `tt_url_${stableHash32(canonicalUrl.toLowerCase())}`;

  return {
    valid: true,
    canonicalUrl: canonicalUrl.slice(0, 600),
    linkLockId: linkLockId.slice(0, 120),
    videoId,
  };
}

function stableHash32(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}`;
}
