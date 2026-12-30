import { useId, type SVGProps } from 'react';
import { ICON_MARKUP, type IconName } from '@/assets/icons/registry';
import { cn } from '@/lib/cn';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
  strokeWidth?: number;
}

/**
 * Raylight CSS-masked SVG icon primitive:
 * Renders `<mask id="icon-mask-...">` with multi-primitive SVG geometry
 * + `<rect x="-4" y="-4" width="32" height="32" fill="currentColor" mask="url(#...)" />`
 * matching the live Raylight editor 1-to-1.
 */
export function Icon({
  name,
  size = 16,
  strokeWidth = 1.75,
  className,
  style,
  ...props
}: IconProps) {
  const reactId = useId();
  const maskId = `icon-mask-${reactId}`;
  const markup = ICON_MARKUP[name];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0 select-none', className)}
      style={{ '--icon-stroke-width': strokeWidth, ...style } as React.CSSProperties}
      {...props}
    >
      <defs>
        <mask id={maskId}>
          <g
            stroke="#fff"
            strokeWidth="var(--icon-stroke-width, 1.75)"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            dangerouslySetInnerHTML={{ __html: markup }}
          />
        </mask>
      </defs>
      <rect x="-4" y="-4" width="32" height="32" fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}
