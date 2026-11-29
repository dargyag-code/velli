import React from 'react';

export type ChipTone = 'green' | 'gold' | 'blue' | 'purple' | 'amber' | 'ghost';

interface ChipProps {
  children: React.ReactNode;
  tone?: ChipTone;
  dot?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

const toneMap: Record<ChipTone, { bg: string; fg: string; bd: string }> = {
  green:  { bg: '#F0FDF4', fg: '#15803D', bd: '#BBF7D0' },
  gold:   { bg: '#F4F4F5', fg: '#111111', bd: '#E4E4E7' },
  blue:   { bg: '#F4F4F5', fg: '#52525B', bd: '#E4E4E7' },
  purple: { bg: '#F4F4F5', fg: '#111111', bd: '#E4E4E7' },
  amber:  { bg: '#FFFBEB', fg: '#B45309', bd: '#FDE68A' },
  ghost:  { bg: 'transparent', fg: '#52525B', bd: '#E4E4E7' },
};

export default function Chip({ children, tone = 'green', dot, style, className = '' }: ChipProps) {
  const t = toneMap[tone];
  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '4px 9px',
        borderRadius: 8,
        fontSize: 11,
        fontWeight: 600,
        background: t.bg,
        color: t.fg,
        border: `1px solid ${t.bd}`,
        fontFamily: 'var(--font-sans)',
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {dot && <span style={{ width: 5, height: 5, borderRadius: '50%', background: t.fg, flexShrink: 0 }} />}
      {children}
    </span>
  );
}
