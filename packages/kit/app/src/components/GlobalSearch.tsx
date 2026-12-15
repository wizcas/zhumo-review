import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import Fuse from "fuse.js";
import { ArrowRight, FileText, Search, X } from "react-feather";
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
import type { QuestionMeta, RecordSummary } from "../../../shared/types";
import { api } from "../lib/api";
import { isEditableTarget, modKeyLabel } from "../lib/keyboard";
import { closeTocPopover } from "../lib/overlays";
import { questionHref } from "../lib/router";

type SearchResult =
  | { key: string; kind: "question"; question: QuestionMeta }
  | { key: string; kind: "record"; record: RecordSummary };

const GROUP_LIMIT = 6;

function recentFirst(records: RecordSummary[]): RecordSummary[] {
  return [...records].sort((a, b) => {
    const left = `${a.date} ${a.time} ${a.updatedAt}`;
    const right = `${b.date} ${b.time} ${b.updatedAt}`;
    return left < right ? 1 : left > right ? -1 : 0;
  });
}

export function GlobalSearch({
  questions,
  records,
  onNavigate,
}: {
  questions: QuestionMeta[];
  records: RecordSummary[];
  onNavigate: (hash: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [liveRecords, setLiveRecords] = useState(records);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const mod = modKeyLabel();

  useEffect(() => {
    setLiveRecords(records);
  }, [records]);

  const questionFuse = useMemo(
    () =>
      new Fuse(questions, {
        keys: [
          { name: "title", weight: 0.65 },
          { name: "role", weight: 0.25 },
          { name: "tags", weight: 0.2 },
        ],
        threshold: 0.38,
        ignoreLocation: true,
        minMatchCharLength: 1,
      }),
    [questions],
  );

  const sortedRecords = useMemo(() => recentFirst(liveRecords), [liveRecords]);

  const recordFuse = useMemo(
    () =>
      new Fuse(sortedRecords, {
        keys: [
          { name: "candidate", weight: 0.6 },
          { name: "interviewer", weight: 0.4 },
        ],
        threshold: 0.38,
        ignoreLocation: true,
        minMatchCharLength: 1,
      }),
    [sortedRecords],
  );

  // Pull fresh records whenever the palette opens, so a just-saved scorecard is searchable.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    api
      .records()
      .then((list) => {
        if (alive) setLiveRecords(list);
      })
      .catch(() => {
        // Search still works with the records already in memory.
      });
    return () => {
      alive = false;
    };
  }, [open]);

  const openSearch = useCallback(() => {
    closeTocPopover();
    setQuery("");
    setActive(0);
    setOpen(true);
  }, []);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange(next) {
      if (next) openSearch();
      else setOpen(false);
    },
    placement: "bottom",
    strategy: "fixed",
    middleware: [
      offset(12),
      flip({ padding: 12 }),
      shift({ padding: 12 }),
      size({
        padding: 12,
        apply({ availableHeight, elements }) {
          elements.floating.style.maxHeight = `${Math.max(
            180,
            Math.min(availableHeight, 560),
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const modPressed = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (modPressed && !event.altKey && key === "k") {
        event.preventDefault();
        if (open) {
          inputRef.current?.focus();
          inputRef.current?.select();
        } else {
          openSearch();
        }
        return;
      }

      if (
        event.key === "/" &&
        !modPressed &&
        !event.altKey &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        if (open) {
          inputRef.current?.focus();
          inputRef.current?.select();
        } else {
          openSearch();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, openSearch]);

  const needle = query.trim();

  const questionMatches = useMemo(() => {
    if (!needle) return questions;
    return questionFuse.search(needle).map((result) => result.item);
  }, [needle, questionFuse, questions]);

  const recordMatches = useMemo(() => {
    if (!needle) return sortedRecords;
    return recordFuse.search(needle).map((result) => result.item);
  }, [needle, recordFuse, sortedRecords]);

  const flat = useMemo<SearchResult[]>(
    () => [
      ...questionMatches.slice(0, GROUP_LIMIT).map((question) => ({
        key: `q:${question.id}`,
        kind: "question" as const,
        question,
      })),
      ...recordMatches.slice(0, GROUP_LIMIT).map((record) => ({
        key: `r:${record.id}`,
        kind: "record" as const,
        record,
      })),
    ],
    [questionMatches, recordMatches],
  );

  const activeIndex =
    flat.length === 0 ? -1 : Math.min(active, flat.length - 1);

  useEffect(() => {
    setActive(0);
  }, [needle]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLElement>('[data-active="true"]')
        ?.scrollIntoView({ block: "nearest" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeIndex, open]);

  const choose = (result: SearchResult) => {
    setOpen(false);
    if (result.kind === "question") {
      onNavigate(questionHref(result.question.id));
    } else {
      onNavigate(questionHref(result.record.questionId, result.record.id));
    }
  };

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!flat.length) return;
      setActive(
        (index) => (Math.min(index, flat.length - 1) + 1) % flat.length,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!flat.length) return;
      setActive(
        (index) =>
          (Math.min(index, flat.length - 1) - 1 + flat.length) % flat.length,
      );
    } else if (event.key === "Home" && query) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End" && query) {
      event.preventDefault();
      if (flat.length) setActive(flat.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const result = flat[activeIndex];
      if (result) choose(result);
    }
  };

  const questionOptions = flat
    .map((result, index) => ({ result, index }))
    .filter((entry) => entry.result.kind === "question");
  const recordOptions = flat
    .map((result, index) => ({ result, index }))
    .filter((entry) => entry.result.kind === "record");

  return (
    <>
      <div className="topbar-search">
        <button
          ref={refs.setReference}
          type="button"
          className="topbar-search__trigger"
          aria-label="搜索题目和评分记录"
          title={`搜索（${mod}+K 或 /）`}
          {...getReferenceProps()}
        >
          <Search size={14} strokeWidth={1.8} aria-hidden="true" />
          <span className="topbar-search__label">搜索题目、评分记录…</span>
          <span className="topbar-search__keys" aria-hidden="true">
            <kbd>/</kbd>
            <kbd>{mod} K</kbd>
          </span>
        </button>
      </div>

      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal initialFocus={inputRef}>
            <div
              ref={refs.setFloating}
              style={{ ...floatingStyles, zIndex: 98 }}
              className="search-pop"
              data-search-popover
              {...getFloatingProps({ "aria-label": "搜索" })}
            >
              <div className="search-pop__bar">
                <Search size={16} strokeWidth={1.8} aria-hidden="true" />
                <input
                  ref={inputRef}
                  type="text"
                  role="combobox"
                  aria-label="搜索题目和评分记录"
                  aria-expanded="true"
                  aria-controls="global-search-results"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    activeIndex >= 0
                      ? `global-search-option-${activeIndex}`
                      : undefined
                  }
                  placeholder="搜索题目标题、标签，或评分记录的候选人、面试官…"
                  autoComplete="off"
                  spellCheck={false}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={onInputKeyDown}
                />
                {query && (
                  <button
                    type="button"
                    className="search-pop__clear"
                    aria-label="清空搜索"
                    onClick={() => {
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                  >
                    <X size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div
                ref={listRef}
                id="global-search-results"
                className="search-pop__results"
                role="listbox"
                aria-label="搜索结果"
              >
                {flat.length === 0 && (
                  <p className="search-pop__empty">
                    {needle
                      ? "没有找到匹配的题目或评分记录。"
                      : "还没有题目或评分记录。"}
                  </p>
                )}

                {questionOptions.length > 0 && (
                  <div
                    className="search-group"
                    role="group"
                    aria-labelledby="search-group-questions"
                  >
                    <div
                      className="search-group__head"
                      id="search-group-questions"
                    >
                      题目
                      <span>{questionMatches.length}</span>
                    </div>
                    {questionOptions.map(({ result, index }) => {
                      if (result.kind !== "question") return null;
                      const question = result.question;
                      const selected = index === activeIndex;
                      return (
                        <button
                          key={result.key}
                          id={`global-search-option-${index}`}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          className={`search-option${selected ? " is-active" : ""}`}
                          data-active={selected ? "true" : undefined}
                          onMouseDown={(event) => event.preventDefault()}
                          onMouseEnter={() => setActive(index)}
                          onClick={() => choose(result)}
                        >
                          <span className="search-option__icon">
                            <FileText
                              size={14}
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                          </span>
                          <span className="search-option__main">
                            <span className="search-option__title">
                              {question.title}
                            </span>
                            <span className="search-option__meta">
                              {[
                                question.role,
                                question.level,
                                question.stack,
                                question.tags.length
                                  ? question.tags
                                      .map((tag) => `#${tag}`)
                                      .join(" ")
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <ArrowRight
                            className="search-option__arrow"
                            size={13}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                    {questionMatches.length > GROUP_LIMIT && (
                      <div className="search-group__more">
                        显示前 {GROUP_LIMIT} 条，共 {questionMatches.length} 条
                      </div>
                    )}
                  </div>
                )}

                {recordOptions.length > 0 && (
                  <div
                    className="search-group"
                    role="group"
                    aria-labelledby="search-group-records"
                  >
                    <div
                      className="search-group__head"
                      id="search-group-records"
                    >
                      评分记录
                      <span>{recordMatches.length}</span>
                    </div>
                    {recordOptions.map(({ result, index }) => {
                      if (result.kind !== "record") return null;
                      const record = result.record;
                      const selected = index === activeIndex;
                      return (
                        <button
                          key={result.key}
                          id={`global-search-option-${index}`}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          className={`search-option${selected ? " is-active" : ""}`}
                          data-active={selected ? "true" : undefined}
                          onMouseDown={(event) => event.preventDefault()}
                          onMouseEnter={() => setActive(index)}
                          onClick={() => choose(result)}
                        >
                          <span className="search-option__icon">
                            <FileText
                              size={14}
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                          </span>
                          <span className="search-option__main">
                            <span className="search-option__title">
                              {record.candidate || "未命名"}
                              <span className="search-option__score">
                                {record.total}/{record.max}
                              </span>
                            </span>
                            <span className="search-option__meta">
                              {[
                                record.questionTitle,
                                record.interviewer
                                  ? `面试官 ${record.interviewer}`
                                  : "",
                                `${record.date.slice(5)} ${record.time}`,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <span className="badge" data-tone={record.tone}>
                            {record.band}
                          </span>
                        </button>
                      );
                    })}
                    {recordMatches.length > GROUP_LIMIT && (
                      <div className="search-group__more">
                        显示前 {GROUP_LIMIT} 条，共 {recordMatches.length} 条
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="search-pop__foot">
                <span>
                  <kbd>↑</kbd>
                  <kbd>↓</kbd> 选择
                </span>
                <span>
                  <kbd>Enter</kbd> 打开
                </span>
                <span>
                  <kbd>Esc</kbd> 关闭
                </span>
              </div>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}
