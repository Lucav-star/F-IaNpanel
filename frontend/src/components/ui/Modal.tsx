import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }: ModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-tinta-900/60"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            className={`relative w-full ${maxWidth} bg-cream-50 rounded-xl border-[3px] border-tinta-900 shadow-brutal-lg overflow-hidden max-h-[90vh] flex flex-col`}
          >
            <div className="batik-stripe w-full shrink-0" />
            <div className="flex items-start justify-between px-6 py-4 bg-cream-100 border-b-2 border-tinta-900">
              <div>
                <h3 className="font-display font-bold text-base text-tinta-900">{title}</h3>
                {subtitle && <p className="text-xs text-sogan font-medium mt-0.5">{subtitle}</p>}
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg border-2 border-tinta-900 bg-cream-50 text-tinta-900 hover:bg-bata-soft hover:text-bata transition-colors shadow-brutal-sm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
