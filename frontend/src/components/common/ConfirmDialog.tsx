import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';

export function ConfirmDialog({ open, title, children, confirmLabel = 'Delete', onConfirm, onCancel, busy = false }: {
  open: boolean; title: string; children?: ReactNode; confirmLabel?: string; onConfirm: () => void; onCancel: () => void; busy?: boolean;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Kept in a ref so a new onCancel function on each render does not re-run the effect. Re-running it
  // moved focus back to Cancel after every key press, so a field inside the dialog lost its typing.
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    if (!open) return;
    const field = document.querySelector<HTMLElement>('[role="alertdialog"] input');
    (field ?? cancelRef.current)?.focus(); // a field to fill comes first, otherwise the safe choice
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cancel.current();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[55] grid place-items-center px-4">
          <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onCancel} />
          <motion.div role="alertdialog" aria-modal="true" aria-label={title} initial={{ scale: 0.97, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
            className="relative w-full max-w-sm rounded-md border border-line bg-surface p-5 shadow-xl">
            <h2 className="text-base font-semibold">{title}</h2>
            {children && <div className="mt-2 text-sm text-muted">{children}</div>}
            <div className="mt-5 flex justify-end gap-2">
              <button ref={cancelRef} className="btn-quiet" onClick={onCancel}>Cancel</button>
              <button className="btn-danger" onClick={onConfirm} disabled={busy}>{busy ? 'Working' : confirmLabel}</button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
