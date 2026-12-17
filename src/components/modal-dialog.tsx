"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function useModalDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  return ref;
}

export function FormDialog({ titleId, onDismiss, children }: {
  titleId: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const ref = useModalDialog();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-3 text-ink open:flex open:items-end open:justify-center backdrop:bg-brand-deep/35 backdrop:backdrop-blur-sm sm:p-5 sm:open:items-center"
    >
      {children}
    </dialog>
  );
}
