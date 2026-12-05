"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { motion } from "motion/react";

interface DraggableSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  children: ReactNode;
  testId?: string;
}

export function DraggableSheet({
  open,
  onClose,
  title,
  subtitle,
  footer,
  children,
  testId,
}: DraggableSheetProps) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ y: number; time: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setDragY(0);
    setDragging(false);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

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
      setDragY(0);
      onClose();
      return;
    }
    setDragY(0);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fv-sheet-title"
      data-testid={testId}
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/45"
        aria-hidden="true"
      />

      <motion.div
        initial={{ y: 40, opacity: 0.9 }}
        animate={{ y: dragY, opacity: 1 }}
        transition={
          dragging
            ? { duration: 0 }
            : { type: "spring", bounce: 0, duration: 0.35 }
        }
        className="relative w-full sm:max-w-lg max-h-[90dvh] rounded-t-[24px] sm:rounded-[24px] fv-surface flex flex-col overflow-hidden"
        style={{ overscrollBehavior: "contain" }}
      >
        {/* 1:1 Drag Handle Zone */}
        <div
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
                id="fv-sheet-title"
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
              onClick={onClose}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={`Close ${title}`}
              className="min-w-[44px] min-h-[44px] -mr-2 -mt-1.5 rounded-full fv-btn-secondary inline-flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>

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
}
