import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Modal({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // Only a press that starts on the backdrop closes it, so dragging a text selection outside doesn't.
  const pressedOutside = useRef(false);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="modal" aria-labelledby={id} onClose={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (pressedOutside.current && e.target === e.currentTarget) ref.current?.close(); }}>
      <div className="modal-box">
        <div className="panel-head">
          <h2 id={id}>{title}</h2>
          <button className="btn" onClick={() => ref.current?.close()}>Close</button>
        </div>
        <div className="modal-body">{children}</div>
        {actions && <div className="actions">{actions}</div>}
      </div>
    </dialog>
  );
}
