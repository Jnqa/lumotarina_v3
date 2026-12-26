import { useEffect, useId, useRef, type ReactNode } from 'react';

interface AdminDialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function AdminDialog({ title, onClose, children }: AdminDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      className="admin-dialog"
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="admin-dialog-inner">
        <header className="admin-dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button className="admin-button admin-close" type="button" aria-label="Закрыть" onClick={onClose}>
            ×
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
