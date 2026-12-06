import React from 'react';
import { motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col items-center justify-center rounded-[22px] border border-dashed border-[#D5C6D3] bg-[#ECE4EB]/45 px-6 py-14 text-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#6D546E] text-white shadow-sm">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#423243]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#756276]">{description}</p>
      {(actionLabel || secondaryLabel) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onAction}
              className="rounded-xl bg-[#6D546E] px-4 py-2 text-sm font-medium text-white hover:bg-[#574158] transition-colors whitespace-nowrap shrink-0"
            >
              {actionLabel}
            </motion.button>
          )}
          {secondaryLabel && onSecondaryAction && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onSecondaryAction}
              className="rounded-xl border border-[#D5C6D3] bg-[#FAF8F5] px-4 py-2 text-sm font-medium text-[#423243] hover:bg-[#ECE4EB] transition-colors whitespace-nowrap shrink-0"
            >
              {secondaryLabel}
            </motion.button>
          )}
        </div>
      )}
    </motion.div>
  );
};
