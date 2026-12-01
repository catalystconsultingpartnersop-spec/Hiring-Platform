"use client";

import { useFormStatus } from "react-dom";

// A submit button that shows it's working and can't be pressed twice.
export function PendingButton({ children, pendingText, className, style, title }: { children: React.ReactNode; pendingText: string; className?: string; style?: React.CSSProperties; title?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} title={title} type="submit" disabled={pending} aria-busy={pending} style={{ ...style, opacity: pending ? 0.7 : 1 }}>
      {pending ? pendingText : children}
    </button>
  );
}
