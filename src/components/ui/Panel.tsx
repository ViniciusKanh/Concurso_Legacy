import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';

type FrameVariant = 'gold' | 'gold-night' | 'stone' | 'violet';

interface PixelPanelProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  variant?: FrameVariant;
  title?: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  as?: 'section' | 'div' | 'article' | 'aside';
  headingLevel?: 2 | 3;
  bodyClassName?: string;
}

/** Painel azul-noturno com moldura pixelada (dourada, pedra ou arcana). */
export function PixelPanel({
  variant = 'gold',
  title,
  icon,
  action,
  as: Tag = 'section',
  headingLevel = 2,
  className,
  bodyClassName,
  children,
  ...rest
}: PixelPanelProps) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Tag className={cn('frame', `frame-${variant}`, 'text-parchment', className)} {...rest}>
      {title ? (
        <div className="mb-3 flex items-center justify-between gap-3 border-b-2 border-outline/60 pb-2">
          <H className="flex items-center gap-2 text-xl font-bold text-gold text-shadow-pixel">
            {icon ? <PixelIcon name={icon} size={28} /> : null}
            {title}
          </H>
          {action}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </Tag>
  );
}

interface ParchmentCardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  ribbon?: 'ruby' | 'violet' | 'blue' | 'emerald';
  as?: 'section' | 'div' | 'article';
  headingLevel?: 2 | 3;
}

const RIBBON = {
  ruby: 'bg-ruby-dark',
  violet: 'bg-violet-dark',
  blue: 'bg-blue-dark',
  emerald: 'bg-emerald-dark',
};

/** Pergaminho para conteúdo legível (texto escuro sobre fundo claro, contraste AA). */
export function ParchmentCard({
  title,
  icon,
  action,
  ribbon = 'ruby',
  as: Tag = 'section',
  headingLevel = 2,
  className,
  children,
  ...rest
}: ParchmentCardProps) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Tag className={cn('frame frame-parchment', className)} {...rest}>
      {title ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <H
            className={cn(
              'inline-flex items-center gap-2 px-3 py-1 text-lg font-bold text-gold-light text-shadow-pixel',
              RIBBON[ribbon],
            )}
            style={{
              clipPath: 'polygon(0 0, 100% 0, calc(100% - 8px) 50%, 100% 100%, 0 100%, 8px 50%)',
              paddingInline: '1.1rem',
            }}
          >
            {icon ? <PixelIcon name={icon} size={24} /> : null}
            {title}
          </H>
          {action}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
