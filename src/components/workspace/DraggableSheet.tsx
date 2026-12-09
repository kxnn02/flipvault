"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useDialogFocus } from "./shared";

const DESKTOP_MEDIA_QUERY = "(min-width: 640px)";

function subscribeDesktopQuery(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
}

function getDesktopSnapshot() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(DESKTOP_MEDIA_QUERY).matches
  );
}

// Propagates open=false immediately during AnimatePresence exit, since exiting children freeze props.
const SheetOpenContext = createContext(true);

/**
 * Retains the last non-null deal/item while a sheet animates out, then clears it
 * once AnimatePresence finishes exiting.
 */
export function useRetainedValue<T>(value: T | null): [T | null, () => void] {
  const [retained, setRetained] = useState<T | null>(value);
  const latestRef = useRef(value);

  useEffect(() => {
    latestRef.current = value;
    if (value !== null) {
      setRetained(value);
    }
  }, [value]);

  const handleExitComplete = useCallback(() => {
    if (latestRef.current === null) {
      setRetained(null);
    }
  }, []);

  return [value ?? retained, handleExitComplete];
}

interface DraggableSheetProps {
  open: boolean;
  onClose: () => void;
  onExitComplete?: () => void;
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
  onExitComplete,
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
  const isDesktop = useSyncExternalStore(
    subscribeDesktopQuery,
    getDesktopSnapshot,
    () => false
  );
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const dragStartRef = useRef<{ y: number; time: number } | null>(null);

  useEffect(() => {
    if (open) {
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

  function requestDismiss(preserveDrag = false) {
    if (isDirty) {
      setDragY(0);
      setConfirmDiscard(true);
      return;
    }
    if (!preserveDrag) {
      setDragY(0);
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

  function handleExitComplete() {
    setDragY(0);
    setDragging(false);
    setConfirmDiscard(false);
    onExitComplete?.();
  }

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
      requestDismiss(true);
      return;
    }
    setDragY(0);
  }

  const panelInitial = prefersReducedMotion
    ? { opacity: 0 }
    : isDesktop
      ? { opacity: 0, scale: 0.98, y: 12 }
      : { y: 40, opacity: 0.9 };

  const panelAnimate = prefersReducedMotion
    ? { opacity: 1 }
    : isDesktop
      ? { opacity: 1, scale: 1, y: dragY }
      : { y: dragY, opacity: 1 };

  const panelExit = prefersReducedMotion
    ? {
        opacity: 0,
        transition: { duration: 0.15, ease: "easeOut" as const },
      }
    : isDesktop
      ? {
          scale: 0.99,
          opacity: 0,
          transition: { duration: 0.15, ease: "easeOut" as const },
        }
      : {
          y: "100%",
          opacity: 0,
          transition: { duration: 0.2, ease: "easeOut" as const },
        };

  const panelTransition = prefersReducedMotion
    ? { duration: 0.15, ease: "easeOut" as const }
    : dragging
      ? { duration: 0 }
      : { type: "spring" as const, bounce: 0, duration: 0.35 };

  const content = (
    <SheetOpenContext.Provider value={open}>
      <AnimatePresence onExitComplete={handleExitComplete}>
        {open && (
          <SheetDialogFrame
            key="sheet-dialog"
            dialogRef={dialogRef}
            testId={testId}
            titleId={titleId}
          >
            <motion.div
              data-testid="sheet-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{
                opacity: 0,
                transition: { duration: 0.15, ease: "easeOut" },
              }}
              transition={{
                duration: prefersReducedMotion ? 0.15 : 0.18,
                ease: "easeOut",
              }}
              onClick={confirmDiscard ? undefined : () => requestDismiss()}
              className="absolute inset-0 bg-black/45"
              aria-hidden="true"
            />

            <motion.div
              data-testid="sheet-panel"
              initial={panelInitial}
              animate={panelAnimate}
              exit={panelExit}
              transition={panelTransition}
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
                      <p className="text-xs fv-muted mt-0.5 fv-tabular">
                        {subtitle}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => requestDismiss()}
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
                    paddingBottom:
                      "calc(0.9rem + env(safe-area-inset-bottom, 0px))",
                  }}
                >
                  {footer}
                </div>
              )}
            </motion.div>
          </SheetDialogFrame>
        )}
      </AnimatePresence>
    </SheetOpenContext.Provider>
  );

  return typeof document !== "undefined"
    ? createPortal(content, document.body)
    : content;
}

function SheetDialogFrame({
  dialogRef,
  testId,
  titleId,
  children,
}: {
  dialogRef: React.RefObject<HTMLDivElement | null>;
  testId?: string;
  titleId: string;
  children: ReactNode;
}) {
  const isOpen = useContext(SheetOpenContext);

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 outline-none ${
        isOpen ? "" : "pointer-events-none"
      }`}
      role={isOpen ? "dialog" : undefined}
      aria-modal={isOpen ? "true" : undefined}
      aria-labelledby={isOpen ? titleId : undefined}
      aria-hidden={isOpen ? undefined : "true"}
      data-testid={testId}
    >
      {children}
    </div>
  );
}
