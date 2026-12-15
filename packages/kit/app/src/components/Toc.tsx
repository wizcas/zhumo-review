import { useEffect, useMemo, useRef, useState } from "react";
import { List, X } from "react-feather";
import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  shift,
  size,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from "@floating-ui/react";
import type { Chapter } from "../../../shared/types";
import { onCloseTocPopover } from "../lib/overlays";

function scrollToChapter(id: string): void {
  document.getElementById(id)?.scrollIntoView({ block: "start" });
}

export function Toc({
  chapters,
  ready = true,
  onOpen,
  dockOpen = false,
}: {
  chapters: Chapter[];
  ready?: boolean;
  onOpen?: () => void;
  dockOpen?: boolean;
}) {
  const [active, setActive] = useState(chapters[0]?.id ?? "");
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const entries = useMemo(
    () =>
      chapters.flatMap((chapter) => [
        { id: chapter.id, title: chapter.title },
        ...(chapter.children ?? []).map((child) => ({
          id: child.id,
          title: child.title,
        })),
      ]),
    [chapters],
  );

  useEffect(() => {
    setActive(chapters[0]?.id ?? "");
  }, [chapters]);

  // Scroll position decides the active entry. Unlike an IntersectionObserver band, this still
  // follows fast scrolls that skip over a heading, and reaches the final section at page bottom.
  useEffect(() => {
    if (!ready) return;

    const nodes = entries
      .map((entry) => {
        const element = document.getElementById(entry.id);
        return element ? { id: entry.id, element } : null;
      })
      .filter(
        (entry): entry is { id: string; element: HTMLElement } =>
          entry !== null,
      );

    if (!nodes.length) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const topbar = document.querySelector<HTMLElement>(".topbar");
      const threshold = (topbar?.getBoundingClientRect().height ?? 56) + 44;
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;

      let next = nodes[0].id;
      if (atBottom) {
        next = nodes[nodes.length - 1].id;
      } else {
        for (const node of nodes) {
          if (node.element.getBoundingClientRect().top <= threshold) {
            next = node.id;
          } else {
            break;
          }
        }
      }
      setActive((current) => (current === next ? current : next));
    };
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);

    const article = document.querySelector<HTMLElement>(".article");
    const observer =
      article && "ResizeObserver" in window
        ? new ResizeObserver(schedule)
        : null;
    if (article && observer) observer.observe(article);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, [entries, ready]);

  // The sidebar TOC returns above this width; a popover anchored to the hidden button must not linger.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1241px)");
    const onChange = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (dockOpen) setOpen(false);
  }, [dockOpen]);

  useEffect(() => onCloseTocPopover(() => setOpen(false)), []);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      popoverRef.current
        ?.querySelector<HTMLElement>(".is-active")
        ?.scrollIntoView({ block: "nearest" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange(next) {
      if (next && !open) onOpen?.();
      setOpen(next);
    },
    placement: "top-start",
    strategy: "fixed",
    middleware: [
      offset(10),
      flip({ fallbackPlacements: ["top-end", "bottom-start", "bottom-end"] }),
      shift({ padding: 12 }),
      size({
        padding: 12,
        apply({ availableHeight, elements }) {
          elements.floating.style.maxHeight = `${Math.max(
            160,
            Math.min(availableHeight, 460),
          )}px`;
        },
      }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const click = useClick(context);
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: "dialog" });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    click,
    dismiss,
    role,
  ]);

  const select = (id: string) => {
    setActive(id);
    setOpen(false);
    scrollToChapter(id);
  };

  const chapterList = (
    <ol>
      {chapters.map((chapter, index) => (
        <li key={chapter.id}>
          <button
            type="button"
            className={active === chapter.id ? "is-active" : undefined}
            aria-current={active === chapter.id ? "location" : undefined}
            onClick={() => select(chapter.id)}
          >
            <span className="n">{String(index + 1).padStart(2, "0")}</span>
            {chapter.title}
          </button>
          {chapter.children?.length ? (
            <ol className="toc__sub">
              {chapter.children.map((child) => (
                <li key={child.id}>
                  <button
                    type="button"
                    className={active === child.id ? "is-active" : undefined}
                    aria-current={active === child.id ? "location" : undefined}
                    onClick={() => select(child.id)}
                  >
                    {child.title}
                  </button>
                </li>
              ))}
            </ol>
          ) : null}
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <nav className="toc" aria-label="目录">
        <p className="toc__label">Contents</p>
        {chapterList}
      </nav>

      <button
        ref={refs.setReference}
        type="button"
        className={`toc-fab${open ? " is-open" : ""}`}
        title="目录"
        {...getReferenceProps({ "aria-label": "打开目录" })}
      >
        <List size={14} strokeWidth={1.8} aria-hidden="true" />
        目录
      </button>

      {open && (
        <>
          <div
            className="toc-scrim"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <FloatingPortal>
            <FloatingFocusManager
              context={context}
              modal
              initialFocus={refs.floating}
            >
              <div
                ref={(node) => {
                  refs.setFloating(node);
                  popoverRef.current = node;
                }}
                style={{ ...floatingStyles, zIndex: 96 }}
                className="toc-pop"
                tabIndex={-1}
                {...getFloatingProps({ "aria-label": "目录" })}
              >
                <div className="toc-pop__head">
                  <div>
                    <span className="toc__label">Contents</span>
                    <strong>目录</strong>
                  </div>
                  <button
                    type="button"
                    className="toc-pop__close"
                    aria-label="关闭目录"
                    onClick={() => setOpen(false)}
                  >
                    <X size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
                <nav className="toc-pop__nav" aria-label="目录">
                  {chapterList}
                </nav>
              </div>
            </FloatingFocusManager>
          </FloatingPortal>
        </>
      )}
    </>
  );
}
