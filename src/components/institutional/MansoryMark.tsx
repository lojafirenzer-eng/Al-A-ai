import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

export const MANSORY_LOGO_URL =
  '/assets/aistudio/MANSORY_CO_-_32px_Black_on_White_43c95961.png';

interface MansoryLogoProps {
  tone?: 'dark' | 'light';
  showMark?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function MansoryGeometricMark({
  className = 'h-7 w-7',
  strokeColor = '#111111',
  accentColor = '#A82BEF',
}: {
  className?: string;
  strokeColor?: string;
  accentColor?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8 38V11L24 26L40 11V38"
        stroke={strokeColor}
        strokeWidth="3.6"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M15 38V23L24 31.5L33 23V38"
        stroke={accentColor}
        strokeWidth="3.2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

const TEXT_SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-[1rem]',
  md: 'text-[1.12rem]',
  lg: 'text-[1.38rem]',
};

export function MansoryWordmark({
  tone = 'dark',
  showMark = false,
  size = 'md',
  className = '',
}: MansoryLogoProps) {
  const isLight = tone === 'light';
  const textColor = isLight ? 'text-white' : 'text-[#111111]';
  const boxStyle = isLight
    ? 'border-[#C45BFA]/80 bg-[#A82BEF] text-white'
    : 'border-[#EEDCFA] bg-[#F8F2FC] text-[#70219A]';
  const strokeColor = isLight ? '#FFFFFF' : '#111111';
  const accentColor = isLight ? '#C45BFA' : '#A82BEF';

  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none ${className}`}>
      {showMark && (
        <MansoryGeometricMark
          className="h-5 w-5 shrink-0"
          strokeColor={strokeColor}
          accentColor={accentColor}
        />
      )}
      <span
        className={`inline-flex items-center gap-1.5 font-display font-extrabold tracking-[-0.02em] uppercase ${TEXT_SIZE_CLASSES[size]} ${textColor}`}
      >
        <span>MANSORY</span>
        <span
          className={`inline-flex items-center justify-center rounded-md border px-1.5 py-0.5 text-[0.6em] font-extrabold leading-none tracking-[0.06em] ${boxStyle}`}
        >
          CO
        </span>
      </span>
    </span>
  );
}

interface EditorialImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackLabel?: string;
  priority?: boolean;
}

export function EditorialImage({
  src,
  alt,
  className = '',
  imgClassName = '',
  fallbackLabel = 'MANSORY CO',
  priority = false,
}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#111111] text-white p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageIcon className="h-7 w-7 text-[#C45BFA] mb-2" aria-hidden="true" />
        <span className="font-display text-xs font-bold uppercase tracking-[0.12em] text-white/80">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-[#F8F2FC] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${imgClassName}`}
      />
    </div>
  );
}
