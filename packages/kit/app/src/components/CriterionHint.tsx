import { useRef, useState } from "react";
import { BookOpen } from "react-feather";
import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  safePolygon,
  shift,
  size,
  useDismiss,
  useFloating,
  useFocus,
  useHover,
  useInteractions,
  useRole,
} from "@floating-ui/react";
import type { ScoreItem } from "../../../shared/types";
import { resolveRubricTarget, type RubricTarget } from "../lib/rubric-link";

const SOURCE_LABEL = {
  prose: "正文评分标准",
  rubric: "评分标准表",
  summary: "满分标准",
} as const;

export function CriterionHint({
  item,
  open,
  onOpenChange,
  onJump,
}: {
  item: ScoreItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onJump: (element: HTMLElement) => void;
}) {
  // Resolved when the popover opens (or the criterion is clicked), never during render:
  // the article may still be loading when the scorecard first mounts.
  const [target, setTarget] = useState<RubricTarget | null>(null);
  // Clicking jumps to the article and closes the popover. Keep it closed while the pointer
  // still rests on (or focus stays on) the label, even if scrolling fires a synthetic mouseenter.
  const suppressOpen = useRef(false);
  const releaseSuppression = () => {
    suppressOpen.current = false;
  };

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange(next) {
      if (next) {
        if (suppressOpen.current) return;
        setTarget(resolveRubricTarget(item));
      }
      onOpenChange(next);
    },
    placement: "left",
    strategy: "fixed",
    middleware: [
      offset(12),
      flip({
        fallbackPlacements: [
          "left-start",
          "left-end",
          "top",
          "bottom",
          "right",
        ],
        padding: 8,
      }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ availableHeight, elements }) {
          elements.floating.style.maxHeight = `${Math.max(
            120,
            Math.min(availableHeight, 420),
          )}px`;
        },
      }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const hover = useHover(context, {
    delay: { open: 120, close: 100 },
    handleClose: safePolygon(),
  });
  const focus = useFocus(context, { visibleOnly: true });
  // Escape is handled by ScoreDock so the first press only closes the popover, not the whole panel.
  const dismiss = useDismiss(context, { escapeKey: false });
  const role = useRole(context, { role: "dialog" });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    focus,
    dismiss,
    role,
  ]);

  const handleClick = () => {
    const resolved = target ?? resolveRubricTarget(item);
    setTarget(resolved);
    suppressOpen.current = true;
    onOpenChange(false);
    if (resolved.element) onJump(resolved.element);
  };

  const shown = open ? target : null;
  const html = shown?.html || "";

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        className="item__label item__label--hint"
        {...getReferenceProps({
          onClick: handleClick,
          onMouseLeave: releaseSuppression,
          onBlur: releaseSuppression,
          "aria-label": `${item.label}，查看评分标准`,
        })}
      >
        <span>{item.label}</span>
        <BookOpen
          className="item__hintIcon"
          size={12}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </button>

      {open && shown && (
        <FloatingPortal>
          <FloatingFocusManager
            context={context}
            modal={false}
            initialFocus={-1}
            returnFocus={false}
          >
            <div
              ref={refs.setFloating}
              style={{ ...floatingStyles, zIndex: 95 }}
              className="criterion-pop"
              {...getFloatingProps({
                "aria-label": `${item.label}评分标准`,
              })}
            >
              <div className="criterion-pop__head">
                <span className="criterion-pop__eyebrow">
                  {SOURCE_LABEL[shown.source]}
                </span>
                <strong>{item.label}</strong>
                <span className="criterion-pop__max">{item.max} 分</span>
              </div>
              <div className="criterion-pop__body">
                {html ? (
                  <div dangerouslySetInnerHTML={{ __html: html }} />
                ) : (
                  <p>正文中暂无对应的评分标准。</p>
                )}
              </div>
              <div className="criterion-pop__foot">
                {shown.element ? (
                  <>
                    点击跳到正文
                    <span aria-hidden="true">↗</span>
                  </>
                ) : (
                  "正文中未找到对应位置"
                )}
              </div>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}
