import { ScoreLevelId } from '../state/types.ts';

interface EmblemProps {
  levelId: ScoreLevelId;
  size?: 'sm' | 'md' | 'lg';
}

export function CreatorScoreEmblem({ levelId, size = 'md' }: EmblemProps) {
  const dims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-14 w-14' : 'h-11 w-11';

  if (levelId === 'bronze') {
    return (
      <svg viewBox="0 0 48 48" className={`${dims} shrink-0`} aria-label="Emblema Bronze">
        <defs>
          <linearGradient id="bronzeGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>
        <path
          d="M24 4L40 12V24C40 34 33 41 24 44C15 41 8 34 8 24V12L24 4Z"
          fill="url(#bronzeGrad)"
          stroke="#fef3c7"
          strokeWidth="2"
        />
        <circle cx="24" cy="23" r="7" fill="#fef3c7" fillOpacity="0.22" />
        <path d="M24 17L26 21.5L31 22L27.2 25.3L28.3 30L24 27.4L19.7 30L20.8 25.3L17 22L22 21.5L24 17Z" fill="#fef3c7" />
      </svg>
    );
  }

  if (levelId === 'prata') {
    return (
      <svg viewBox="0 0 48 48" className={`${dims} shrink-0`} aria-label="Emblema Prata">
        <defs>
          <linearGradient id="prataGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
        </defs>
        <path
          d="M24 4L41 11V24C41 34.5 33.5 41.5 24 44.5C14.5 41.5 7 34.5 7 24V11L24 4Z"
          fill="url(#prataGrad)"
          stroke="#f8fafc"
          strokeWidth="2"
        />
        <polygon points="24,13 31,24 24,35 17,24" fill="#ffffff" fillOpacity="0.88" />
        <polygon points="24,17 28,24 24,31 20,24" fill="#475569" />
      </svg>
    );
  }

  if (levelId === 'ouro') {
    return (
      <svg viewBox="0 0 48 48" className={`${dims} shrink-0`} aria-label="Emblema Ouro">
        <defs>
          <linearGradient id="ouroGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>
        </defs>
        <path
          d="M24 3L42 11V24C42 35 34 42 24 45C14 42 6 35 6 24V11L24 3Z"
          fill="url(#ouroGrad)"
          stroke="#fef9c3"
          strokeWidth="2"
        />
        <path
          d="M15 29L17 19L24 23L31 19L33 29H15Z"
          fill="#ffffff"
          fillOpacity="0.92"
        />
        <rect x="15" y="31" width="18" height="3" rx="1.5" fill="#fef9c3" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 48 48" className={`${dims} shrink-0`} aria-label="Emblema Diamante">
      <defs>
        <linearGradient id="diamanteGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="55%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#312e81" />
        </linearGradient>
      </defs>
      <path
        d="M24 3L42 11V24C42 35 34 42 24 45C14 42 6 35 6 24V11L24 3Z"
        fill="url(#diamanteGrad)"
        stroke="#e0f2fe"
        strokeWidth="2"
      />
      <polygon points="16,18 32,18 36,24 24,36 12,24" fill="#e0f2fe" fillOpacity="0.92" />
      <polygon points="19,18 29,18 24,34" fill="#38bdf8" fillOpacity="0.55" />
    </svg>
  );
}

export const SCORE_BENEFIT_MATRIX: Array<{
  benefit: string;
  bronze: string;
  prata: string;
  ouro: string;
  diamante: string;
}> = [
  {
    benefit: 'Amostras',
    bronze: 'Acesso básico',
    prata: 'Leilão liberado',
    ouro: 'Prioridade + Kits',
    diamante: 'Prioridade máxima',
  },
  {
    benefit: 'Kits completos',
    bronze: 'Bloqueado',
    prata: 'Sob convite',
    ouro: 'Liberado',
    diamante: 'Acesso Exclusivo',
  },
  {
    benefit: 'Subsídio de produtos',
    bronze: 'Não elegível',
    prata: 'Até 30%',
    ouro: 'Até 50%',
    diamante: 'Até 100% integral',
  },
  {
    benefit: 'Cupons especiais',
    bronze: 'R$ 10–R$ 20',
    prata: 'Até R$ 50',
    ouro: 'Até R$ 100',
    diamante: 'Cotas exclusivas',
  },
  {
    benefit: 'Campanhas exclusivas',
    bronze: 'Abertas',
    prata: 'Pontuação ≥ 400',
    ouro: 'Pontuação ≥ 600',
    diamante: 'Pontuação ≥ 800 Exclusivo',
  },
  {
    benefit: 'Impulso ao Vivo',
    bronze: 'Revisão antecipada',
    prata: 'Cupom / Amostra',
    ouro: 'Subsídio + Apoio',
    diamante: 'Orçamento prioritário',
  },
  {
    benefit: 'Bônus especiais',
    bronze: 'Pódio Diário',
    prata: 'Desafios + Pódio',
    ouro: 'Multiplicador marcos',
    diamante: 'Bônus Exclusivos',
  },
];
