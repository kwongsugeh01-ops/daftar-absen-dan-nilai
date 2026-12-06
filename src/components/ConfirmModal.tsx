import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { AnimatedModal } from './MotionPrimitives';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Ya, Hapus',
  cancelLabel = 'Batal',
  danger = true,
  onConfirm,
  onCancel,
}) => {
  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onCancel}
      maxWidthClass="max-w-md"
      ariaLabelledBy="confirm-modal-title"
    >
      <div className="rounded-[22px] border border-[#D5C6D3] bg-[#FAF8F5] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                danger ? 'bg-red-50 text-red-600' : 'bg-[#ECE4EB] text-[#6D546E]'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 id="confirm-modal-title" className="text-base font-semibold text-[#423243]">
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#756276]">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog"
            className="rounded-lg p-1 text-[#756276] hover:bg-[#ECE4EB] hover:text-[#423243]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#D5C6D3] bg-white px-4 py-2 text-sm font-medium text-[#423243] hover:bg-[#ECE4EB]/50 whitespace-nowrap shrink-0"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors ${
              danger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#6D546E] hover:bg-[#574158]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </AnimatedModal>
  );
};
