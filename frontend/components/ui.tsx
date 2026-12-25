"use client";

import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { Icon } from "./icon";

export function Button({ className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { ref?: Ref<HTMLButtonElement> }) {
  return <button type="button" className={`button ${className}`} {...props} />;
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input className={`input ${className}`} {...props} />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
}

export function Dialog({ title, open, onClose, children, className = "", icon }: {
  title: string; open: boolean; onClose: () => void; children: ReactNode; className?: string; icon?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} aria-label={title} className={`dialog ${className}`}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="dialog-heading">
        {icon && <span className="dialog-heading-icon" aria-hidden="true">{icon}</span>}
        <h2>{title}</h2>
        <Button className="icon-button" aria-label={`Close ${title}`} onClick={onClose}><Icon name="close" size={18} /></Button>
      </div>
      {children}
    </dialog>
  );
}

export function Drawer(props: Parameters<typeof Dialog>[0] & { side?: "left" | "right" }) {
  const { side = "right", className = "", ...dialog } = props;
  return <Dialog {...dialog} className={`drawer drawer-${side} ${className}`.trim()} />;
}

export function Skeleton({ label = "Loading" }: { label?: string }) {
  return <div className="skeleton" role="status" aria-label={label} />;
}

export function EmptyState({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{description}</p></div>;
}

export function ErrorState({ message }: { message: string }) {
  return <p className="error-state" role="alert">{message}</p>;
}
