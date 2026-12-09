"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useDialogFocus } from "./shared";

interface DraggableSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  children: ReactNode;
  testId?: string;
  isDirty?: boolean;
}

export function DraggableSheet({
  open,
  onClose,
  title,
  subtitle,
  footer,
  children,
  testId,
  isDirty = false,
}: DraggableSheetProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const dragStartRef = useRef<{ y: number; time: number } | null>(null);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      setDragging(false);
      setConfirmDiscard(false);
    }
  }, [open]);

  useEffect(() => {
    if (!isDirty) {
      setConfirmDiscard(false);
    }
  }, [isDirty]);

  function requestDismiss() {
    setDragY(0);
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }

  useDialogFocus(open, dialogRef, () => {
    if (confirmDiscard) {
      setConfirmDiscard(false);
      return;
    }
    requestDismiss();
  });

  if (!open) return null;

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStartRef.current = { y: event.clientY, time: performance.now() };
    setDragging(true);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current) return;
    const delta = event.clientY - dragStartRef.current.y;
    // Rubber-band upward drag; 1:1 downward tracking
    setDragY(delta < 0 ? delta * 0.2 : delta);
  }

  function handlePointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current) return;
    const delta = event.clientY - dragStartRef.current.y;
    const elapsed = Math.max(16, performance.now() - dragStartRef.current.time);
    const velocity = delta / elapsed; // px/ms
    dragStartRef.current = null;
    setDragging(false);

    if (delta > 110 || velocity > 0.55) {
      requestDismiss();
      return;
    }
    setDragY(0);
  }

  const content = (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid={testId}
    >
      <motion.div
        data-testid="sheet-backdrop"
        initial={prefersReducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.18 }}
        onClick={confirmDiscard ? undefined : requestDismiss}
        className="absolute inset-0 bg-black/45"
        aria-hidden="true"
      />

      <motion.div
        initial={prefersReducedMotion ? false : { y: 40, opacity: 0.9 }}
        animate={{ y: dragY, opacity: 1 }}
        transition={
          dragging || prefersReducedMotion
            ? { duration: 0 }
            : { type: "spring", bounce: 0, duration: 0.35 }
        }
        className="relative w-full sm:max-w-lg max-h-[90dvh] rounded-t-[24px] sm:rounded-[24px] fv-surface flex flex-col overflow-hidden"
        style={{ overscrollBehavior: "contain" }}
      >
        {/* 1:1 Drag Handle Zone */}
        <div
          data-testid="sheet-drag-handle"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="pt-3 pb-2 px-5 cursor-grab active:cursor-grabbing select-none shrink-0 touch-none"
        >
          <div className="w-10 h-1.5 rounded-full mx-auto mb-3 fv-subtle" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-base font-bold tracking-tight"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs fv-muted mt-0.5">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={requestDismiss}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={`Close ${title}`}
              className="min-w-[44px] min-h-[44px] -mr-2 -mt-1.5 rounded-full fv-btn-secondary inline-flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>

        {confirmDiscard && (
          <div
            role="alert"
            data-testid="sheet-discard-guard"
            className="px-5 py-3 border-t fv-divider flex flex-wrap items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: "var(--fv-amber-soft)",
              color: "var(--fv-amber)",
            }}
          >
            <span className="text-xs font-semibold">
              Discard unsaved changes?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-[44px] px-3.5 rounded-full fv-btn-secondary text-xs font-semibold"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="min-h-[44px] px-3.5 rounded-full text-xs font-bold fv-press"
                style={{
                  backgroundColor: "var(--fv-red)",
                  color: "var(--fv-danger-fg)",
                }}
              >
                Discard
              </button>
            </div>
          </div>
        )}

        <div
          className="flex-1 overflow-y-auto px-5 pb-4 space-y-4 border-t fv-divider pt-4"
          style={{ overscrollBehavior: "contain" }}
        >
          {children}
        </div>

        {footer && (
          <div
            className="px-5 pt-3 border-t fv-divider shrink-0"
            style={{
              backgroundColor: "var(--fv-surface)",
              paddingBottom: "calc(0.9rem + env(safe-area-inset-bottom, 0px))",
            }}
          >
            {footer}
          </div>
        )}
      </motion.div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(content, document.body)
    : content;
}
