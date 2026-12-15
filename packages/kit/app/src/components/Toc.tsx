import { useEffect, useMemo, useState } from "react";
import type { Chapter } from "../../../shared/types";

function scrollToChapter(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: "start" });
}

export function Toc({
  chapters,
  ready = true,
}: {
  chapters: Chapter[];
  ready?: boolean;
}) {
  const [active, setActive] = useState(chapters[0]?.id ?? "");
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

  useEffect(() => {
    if (!ready) return;

    const nodes = entries
      .map((entry) => document.getElementById(entry.id))
      .filter((node): node is HTMLElement => Boolean(node));

    if (!nodes.length || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (observed) => {
        for (const entry of observed) {
          if (entry.isIntersecting) {
            setActive(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: "-12% 0px -74% 0px", threshold: 0 },
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [entries, ready]);

  return (
    <nav className="toc" aria-label="目录">
      <p className="toc__label">Contents</p>
      <ol>
        {chapters.map((chapter, index) => (
          <li key={chapter.id}>
            <button
              type="button"
              className={active === chapter.id ? "is-active" : undefined}
              onClick={() => scrollToChapter(chapter.id)}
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
                      onClick={() => scrollToChapter(child.id)}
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
    </nav>
  );
}
