// タブ用アイコン。選択中は塗り、それ以外は線で描き、色だけに頼らず見分けられるようにする。
import type { SVGAttributes } from 'preact';

type IconProps = { filled?: boolean } & SVGAttributes<SVGSVGElement>;

function Svg({ children, ...rest }: SVGAttributes<SVGSVGElement>) {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function HomeIcon({ filled, ...rest }: IconProps) {
  return (
    <Svg {...rest}>
      <path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z" fill={filled ? 'currentColor' : 'none'} />
    </Svg>
  );
}

export function MemoIcon({ filled, ...rest }: IconProps) {
  return (
    <Svg {...rest}>
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" fill={filled ? 'currentColor' : 'none'} />
      <path d="M14.5 5.5l3 3" stroke={filled ? 'var(--tab-bg)' : 'currentColor'} />
    </Svg>
  );
}

export function BookIcon({ filled, ...rest }: IconProps) {
  return (
    <Svg {...rest}>
      <path d="M4 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4z" fill={filled ? 'currentColor' : 'none'} />
      <path d="M20 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z" fill={filled ? 'currentColor' : 'none'} />
    </Svg>
  );
}

export function CalendarIcon({ filled, ...rest }: IconProps) {
  return (
    <Svg {...rest}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" fill={filled ? 'currentColor' : 'none'} />
      <path d="M3.5 10h17" stroke={filled ? 'var(--tab-bg)' : 'currentColor'} />
      <path d="M8 3v4M16 3v4" />
    </Svg>
  );
}

export function SpeakerIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </Svg>
  );
}

export function StopIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" />
    </Svg>
  );
}

export function SearchIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Svg>
  );
}

export function CloseIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}

export function EditIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" />
    </Svg>
  );
}

export function GearIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </Svg>
  );
}

export function BackIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <path d="M15 5l-7 7 7 7" stroke-width="2.2" />
    </Svg>
  );
}

export function MicIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </Svg>
  );
}

export function PlayIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <Svg {...props}>
      <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
    </Svg>
  );
}
