import { useEffect } from 'react';

export interface ToastMessage { id: number; text: string; action?: { label: string; run: () => void } }

export function Toast({ toast, onDone }: { toast: ToastMessage | null; onDone: () => void }) {
  const id = toast?.id;
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(onDone, 9000);
    return () => clearTimeout(timer);
  }, [id]);
  return (
    <div className="toast-area" role="status">
      {toast && (
        <div className="toast" key={toast.id}>
          <span>{toast.text}</span>
          {toast.action && <button className="btn" onClick={() => { onDone(); toast.action!.run(); }}>{toast.action.label}</button>}
        </div>
      )}
    </div>
  );
}
