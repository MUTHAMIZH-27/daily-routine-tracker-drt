import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-fg border border-primary hover:opacity-90 active:scale-[0.99]',
  secondary:
    'bg-secondary text-secondary-fg border border-secondary hover:opacity-90 active:scale-[0.99]',
  outline:
    'bg-surface text-text border border-border hover:bg-surface-2',
  danger:
    'bg-danger text-white border border-danger hover:opacity-90 active:scale-[0.99]',
  ghost:
    'bg-transparent text-text border border-transparent hover:bg-surface-2'
};

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const sizeClass =
    size === 'sm' ? 'min-h-[38px] px-3 py-1.5 text-sm' : 'min-h-[44px] px-4 py-2 text-sm';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${sizeClass} ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
