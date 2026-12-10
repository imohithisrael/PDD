import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Kind = 'success' | 'error' | 'info';
interface Toast { id: number; kind: Kind; text: string }

const ToastCtx = createContext<{ notify: (text: string, kind?: Kind) => void }>({ notify: () => {} });
export const useToast = () => useContext(ToastCtx);

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));
  const notify = useCallback((text: string, kind: Kind = 'success') => {
    const id = nextId++;
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4000);
  }, []);

  const Icon = { success: CheckCircle2, error: CircleAlert, info: Info };
  return (
    <ToastCtx.Provider value={{ notify }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(92vw,380px)] flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => {
            const I = Icon[t.kind];
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                role={t.kind === 'error' ? 'alert' : 'status'}
                className="pointer-events-auto flex items-start gap-2.5 rounded-md border border-line bg-surface px-3.5 py-3 text-sm shadow-lg"
              >
                <I className={t.kind === 'error' ? 'mt-0.5 h-4 w-4 shrink-0 text-danger' : t.kind === 'info' ? 'mt-0.5 h-4 w-4 shrink-0 text-secondary' : 'mt-0.5 h-4 w-4 shrink-0 text-good'} />
                <span className="flex-1 text-ink">{t.text}</span>
                <button onClick={() => dismiss(t.id)} aria-label="Dismiss message" className="text-muted hover:text-ink">
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
