import React from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: React.ReactNode;
  icon: React.ReactNode;
  trend?: string;
  color?: 'brand' | 'blue' | 'amber' | 'emerald' | 'rose' | 'slate' | 'gold';
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  color = 'brand'
}) => {
  const valueStr = String(value ?? '');
  const valueSizeClass =
    valueStr.length >= 15
      ? 'text-lg sm:text-xl'
      : valueStr.length >= 12
        ? 'text-xl sm:text-[22px]'
        : 'text-2xl';

  const colorStyles = {
    brand: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60 shadow-xs shadow-amber-600/10',
    gold: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60 shadow-xs shadow-amber-600/10',
    blue: 'bg-orange-50 text-orange-800 border-orange-200/80 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/60',
    amber: 'bg-yellow-50 text-yellow-800 border-yellow-200/80 dark:bg-yellow-950/40 dark:text-yellow-300 dark:border-yellow-800/60',
    emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
    rose: 'bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
    slate: 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-[#2c1c12] dark:text-stone-300 dark:border-[#442a1b]'
  };

  return (
    <div className="glass-card p-4 sm:p-[18px] rounded-2xl min-w-0 overflow-hidden">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <p className="text-[11px] font-black uppercase tracking-wider text-stone-700 dark:text-stone-200 leading-tight min-w-0 flex-1">
          {title}
        </p>
        <div className={`p-2 rounded-xl border shrink-0 ${colorStyles[color]}`}>
          {icon}
        </div>
      </div>
      <p className={`${valueSizeClass} font-black text-stone-900 dark:text-white tracking-tight leading-tight tabular-nums break-words`}>
        {value}
      </p>
      {subtitle && (
        <div className="text-xs text-stone-600 dark:text-stone-300 mt-1.5 font-medium leading-snug break-words">
          {subtitle}
        </div>
      )}
      {trend && (
        <div className="mt-2.5 pt-2.5 border-t border-[#f4ede1] dark:border-[#442a1b] flex items-center text-xs text-stone-600 dark:text-stone-300 font-medium">
          <span>{trend}</span>
        </div>
      )}
    </div>
  );
};
