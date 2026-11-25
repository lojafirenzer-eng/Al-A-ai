export function safeHttpHref(raw: string | null | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '#';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

export function formatBRL(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  return num.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatNumberBR(value: number | null | undefined): string {
  return Number(value ?? 0).toLocaleString('pt-BR');
}

export function formatRatingBR(rating: number | null | undefined, reviewCount?: number): string {
  const formattedRating = Number(rating ?? 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  if (typeof reviewCount === 'number' && reviewCount > 0) {
    return `★ ${formattedRating} (${reviewCount.toLocaleString('pt-BR')})`;
  }
  return `★ ${formattedRating}`;
}

export function formatPercentBR(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  const hasDecimals = Math.abs(num % 1) > 0.001;
  return `${num.toLocaleString('pt-BR', {
    minimumFractionDigits: hasDecimals ? 1 : 0,
    maximumFractionDigits: hasDecimals ? 1 : 0,
  })}%`;
}

export function formatVolumeCompact(raw: string): string {
  return raw.replace(/(\d+)\s+(ml|g|kg|l)\b/gi, (_, qty: string, unit: string) => {
    return `${qty}${unit.toLowerCase()}`;
  });
}

export function formatDateBR(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('pt-BR');
}

export function formatDateTimeBR(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const normalized = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getNextVideoRewardRate(approvedCount: number): number {
  const nextIdx = approvedCount + 1;
  if (nextIdx <= 9) return 1.0;
  if (nextIdx <= 19) return 1.5;
  return 2.0;
}

export const CREATOR_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  cadastro_incompleto: {
    label: 'Cadastro incompleto',
    tone: 'bg-gray-100 text-[#111111] border-gray-200',
  },
  aguardando_analise: {
    label: 'Aguardando análise',
    tone: 'bg-[#F8F2FC] text-[#70219A] border-[#EEDCFA]',
  },
  em_revisao: {
    label: 'Em revisão',
    tone: 'bg-[#EEDCFA] text-[#70219A] border-[#C45BFA]',
  },
  aprovado: {
    label: 'Aprovado',
    tone: 'bg-[#A82BEF] text-white border-[#A82BEF]',
  },
  reprovado: {
    label: 'Reprovado',
    tone: 'bg-[#111111] text-white border-[#111111]',
  },
  suspenso: {
    label: 'Suspenso',
    tone: 'bg-[#111111] text-[#EEDCFA] border-[#70219A]',
  },
};

export const CREATOR_CATEGORY_LABELS: Record<string, string> = {
  produtor_ia: 'Produtor IA',
  creator_afiliado: 'Creator afiliado',
  creator_verificado: 'Creator verificado',
};

export const VIDEO_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  enviado: { label: 'Enviado', tone: 'bg-gray-100 text-[#111111] border-gray-200' },
  em_analise: { label: 'Em análise', tone: 'bg-[#F8F2FC] text-[#70219A] border-[#EEDCFA]' },
  aprovado: { label: 'Aprovado', tone: 'bg-[#A82BEF] text-white border-[#A82BEF]' },
  reprovado: { label: 'Reprovado', tone: 'bg-[#111111] text-white border-[#111111]' },
  aguardando_correcao: {
    label: 'Aguardando correção',
    tone: 'bg-[#EEDCFA] text-[#70219A] border-[#C45BFA]',
  },
  em_contestacao: {
    label: 'Em contestação',
    tone: 'bg-[#F8F2FC] text-[#70219A] border-[#C45BFA]',
  },
};

export const TX_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  pendente: { label: 'Pendente', tone: 'text-[#70219A]' },
  em_validacao: { label: 'Em validação', tone: 'text-[#70219A]' },
  aprovado: { label: 'Aprovado', tone: 'text-[#A82BEF]' },
  disponivel_pagamento: { label: 'Disponível para pagamento', tone: 'text-[#A82BEF]' },
  processando: { label: 'Processando', tone: 'text-[#70219A]' },
  pago: { label: 'Pago', tone: 'text-[#111111]' },
  bloqueado_analise: { label: 'Bloqueado para análise', tone: 'text-[#111111]' },
  estornado: { label: 'Estornado', tone: 'text-[#70219A]' },
};
