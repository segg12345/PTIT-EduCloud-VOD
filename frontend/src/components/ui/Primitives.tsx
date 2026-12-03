import React from "react";
import { Loader2 } from "lucide-react";

export type BadgeVariant =
  | "neutral"
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "mono";

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
  title?: string;
}

const BADGE_STYLES: Record<BadgeVariant, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  brand: "bg-indigo-50 text-indigo-700 border-indigo-200",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  danger: "bg-rose-50 text-rose-700 border-rose-200",
  mono: "bg-slate-100 text-slate-700 border-slate-200 font-mono",
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = "neutral",
  className = "",
  title,
}) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap transition-colors duration-micro ease-in-out-cubic ${BADGE_STYLES[variant]} ${className}`}
  >
    {children}
  </span>
);

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-brand hover:bg-brand-hover text-white border border-transparent shadow-sm hover:shadow-[0_6px_16px_-4px_rgba(91,70,246,0.42)]",
  secondary:
    "bg-slate-100 hover:bg-slate-200/90 text-slate-800 border border-slate-200",
  outline:
    "bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700 border border-line",
  ghost:
    "bg-transparent hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-transparent",
  danger:
    "bg-rose-600 hover:bg-rose-500 text-white border border-transparent shadow-sm hover:shadow-[0_6px_16px_-4px_rgba(225,29,72,0.38)]",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs rounded-lg gap-1.5",
  md: "h-9 px-4 text-xs sm:text-sm rounded-xl gap-2",
  lg: "h-10 px-5 text-sm rounded-xl gap-2",
};

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  loading = false,
  leftIcon,
  disabled,
  className = "",
  children,
  ...rest
}) => (
  <button
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    className={`inline-flex items-center justify-center font-medium cursor-pointer select-none transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-micro ease-out-quart active:scale-[0.975] disabled:active:scale-100 disabled:opacity-50 disabled:cursor-not-allowed ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
    {...rest}
  >
    {loading ? (
      <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
    ) : (
      leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
    )}
    {children}
  </button>
);

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => (
  <div className="motion-panel-enter py-12 px-6 rounded-2xl bg-white border border-line-subtle flex flex-col items-center justify-center text-center">
    <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 mb-3">
      {icon}
    </div>
    <h3 className="text-sm font-semibold text-content-primary">{title}</h3>
    <p className="text-xs text-content-secondary max-w-md mt-1 leading-relaxed">
      {description}
    </p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
