import { normalizeReligion, type ReligionKey } from '@/lib/religion';
import { cn } from '@/lib/utils';

interface ReligionIconProps {
  religion: string;
  className?: string;
}

const COLOR_CLASS_BY_RELIGION: Record<ReligionKey, string> = {
  orthodox: 'text-religion-orthodox-fg',
  roman_catholic: 'text-religion-catholic-fg',
  greek_catholic: 'text-religion-greek-fg',
  judaism: 'text-religion-judaism-fg',
  lutheran: 'text-religion-lutheran-fg',
};

/**
 * Crisp custom vector emblems per confession — replaces the external Font Awesome 6.4 CDN stylesheet.
 */
export function ReligionIcon({ religion, className }: ReligionIconProps) {
  const key = normalizeReligion(religion);
  const shared = cn('size-4 shrink-0', COLOR_CLASS_BY_RELIGION[key], className);

  switch (key) {
    case 'orthodox':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={shared} aria-hidden="true">
          <path d="M12 2.5v19" />
          <path d="M9 6h6" />
          <path d="M6.5 10.5h11" />
          <path d="M9 17.5l6-2" />
        </svg>
      );
    case 'roman_catholic':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={shared} aria-hidden="true">
          <path d="M12 3v18" />
          <path d="M6.5 9h11" />
        </svg>
      );
    case 'greek_catholic':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={shared} aria-hidden="true">
          <path d="M12 3v18" />
          <path d="M7 9h10" />
          <path d="M9 5.5h6" />
          <path d="M9.5 16.5l5-1.5" />
        </svg>
      );
    case 'judaism':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={shared} aria-hidden="true">
          <polygon points="12 3 19.5 16.5 4.5 16.5" />
          <polygon points="12 21 4.5 7.5 19.5 7.5" />
        </svg>
      );
    case 'lutheran':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={shared} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 6.5v11" />
          <path d="M8.5 10.5h7" />
        </svg>
      );
  }
}
