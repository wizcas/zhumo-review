import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { toBlob } from "html-to-image";
import {
  AlertTriangle,
  Check,
  CheckCircle,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Info,
  XCircle,
} from "react-feather";
import { isLanguageCode, normalizeLanguageCode } from "../../../shared/i18n";
import type { QuestionMeta, Scorecard } from "../../../shared/types";
import {
  buildQuestionHtml,
  collectFontLinks,
  collectPageCss,
  questionLanguages,
} from "../lib/question-html";
import { TABS_SYNC_EVENT, tabsStorageKey } from "../lib/tabs";
import { highlight } from "./highlight";

export const QuestionContext = createContext<{
  meta?: QuestionMeta;
  language?: string | null;
  setLanguage?: (label: string) => void;
}>({});

const CALLOUT_ICON = {
  info: Info,
  good: CheckCircle,
  warn: AlertTriangle,
  bad: XCircle,
};

function Callout({
  tone = "info",
  children,
}: {
  tone?: "info" | "good" | "warn" | "bad";
  children?: ReactNode;
}) {
  const Icon = CALLOUT_ICON[tone];
  return (
    <div className="callout" data-tone={tone}>
      <span className="callout__icon">
        <Icon size={14} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <div>{children}</div>
    </div>
  );
}

function Duo({ children }: { children?: ReactNode }) {
  return <div className="duo">{children}</div>;
}

type TabProps = {
  label?: ReactNode;
  /** Standard i18n language code, e.g. zh, en. The label stays the display text. */
  lang?: string;
  children?: ReactNode;
};

function Tab({ children }: TabProps) {
  return <>{children}</>;
}

function tabLabelText(label: ReactNode): string | null {
  if (typeof label === "string") return label;
  if (typeof label === "number") return String(label);
  return null;
}

function tabLanguage(tab: ReactElement<TabProps> | undefined): string | null {
  const raw = tab?.props.lang;
  if (typeof raw !== "string" || !isLanguageCode(raw)) return null;
  return normalizeLanguageCode(raw);
}

function Tabs({
  children,
  sync,
  persist = true,
  storageKey,
  ariaLabel = "内容切换",
}: {
  children?: ReactNode;
  /** Tabs with the same sync key (or same label set) switch together. */
  sync?: string;
  /** Persist the selected tab label to localStorage. Defaults to true. */
  persist?: boolean;
  /** Override the localStorage key; defaults to one derived from tab labels. */
  storageKey?: string;
  ariaLabel?: string;
}) {
  const tabs = Children.toArray(children).filter(
    (child): child is ReactElement<TabProps> =>
      isValidElement(child) && child.type === Tab,
  );
  const rawLabels = tabs.map((tab) =>
    tabLabelText((tab.props as TabProps).label),
  );
  const textLabels = rawLabels.every((label): label is string => label !== null)
    ? (rawLabels as string[])
    : null;
  const labelSignature = textLabels ? textLabels.join("\u0001") : "";
  const resolvedStorageKey =
    persist && textLabels ? (storageKey ?? tabsStorageKey(textLabels)) : null;
  const syncGroup = sync
    ? `sync:${sync}`
    : textLabels
      ? `labels:${tabsStorageKey(textLabels)}`
      : null;

  const [active, setActive] = useState(() => {
    if (!resolvedStorageKey || typeof window === "undefined") return 0;
    try {
      const saved = window.localStorage.getItem(resolvedStorageKey);
      if (!saved || !textLabels) return 0;
      const index = textLabels.indexOf(saved);
      return index >= 0 ? index : 0;
    } catch {
      return 0;
    }
  });
  const didMountRef = useRef(false);
  const baseId = useId().replace(/:/g, "");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex =
    tabs.length === 0 ? -1 : Math.min(active, tabs.length - 1);
  const activeLabel = textLabels?.[activeIndex] ?? null;
  const activeLanguage =
    activeIndex >= 0 ? tabLanguage(tabs[activeIndex]) : null;
  const { meta: questionMeta, setLanguage } = useContext(QuestionContext);

  useEffect(() => {
    if (!questionMeta || !setLanguage || !activeLanguage) return;
    if (questionLanguages(questionMeta).includes(activeLanguage)) {
      setLanguage(activeLanguage);
    }
  }, [activeLanguage, questionMeta, setLanguage]);

  useEffect(() => {
    if (!resolvedStorageKey || !activeLabel) return;
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    try {
      window.localStorage.setItem(resolvedStorageKey, activeLabel);
    } catch {
      // Ignore unavailable storage / private mode.
    }
  }, [activeLabel, resolvedStorageKey]);

  const select = (index: number, focus = false) => {
    if (tabs.length === 0) return;
    const next = Math.max(0, Math.min(index, tabs.length - 1));
    setActive(next);
    if (focus) tabRefs.current[next]?.focus();
    if (syncGroup && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(TABS_SYNC_EVENT, {
          detail: {
            group: syncGroup,
            index: next,
            label: textLabels?.[next] ?? null,
          },
        }),
      );
    }
  };

  useEffect(() => {
    if (!syncGroup || typeof window === "undefined") return;
    const handler = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          group?: string;
          index?: number;
          label?: string | null;
        }>
      ).detail;
      if (detail?.group !== syncGroup) return;
      let next = -1;
      if (detail.label && textLabels) next = textLabels.indexOf(detail.label);
      if (next < 0 && typeof detail.index === "number") {
        next = Math.max(0, Math.min(detail.index, tabs.length - 1));
      }
      if (next >= 0) setActive(next);
    };
    window.addEventListener(TABS_SYNC_EVENT, handler);
    return () => window.removeEventListener(TABS_SYNC_EVENT, handler);
    // labelSignature keeps the handler in sync when tab labels change order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncGroup, labelSignature, tabs.length]);

  if (tabs.length === 0) return <>{children}</>;

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        select((activeIndex + 1) % tabs.length, true);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        select((activeIndex - 1 + tabs.length) % tabs.length, true);
        break;
      case "Home":
        event.preventDefault();
        select(0, true);
        break;
      case "End":
        event.preventDefault();
        select(tabs.length - 1, true);
        break;
    }
  };

  return (
    <div className="tabs">
      <div
        className="tabs__list"
        role="tablist"
        aria-label={ariaLabel}
        data-tabs-controls
        onKeyDown={handleKeyDown}
      >
        {tabs.map((tab, index) => {
          const selected = index === activeIndex;
          const props = tab.props as TabProps;
          return (
            <button
              key={index}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${index}`}
              className="tabs__tab"
              data-lang={tabLanguage(tab) ?? undefined}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${index}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(index)}
            >
              {props.label ?? `Tab ${index + 1}`}
            </button>
          );
        })}
      </div>
      {tabs.map((tab, index) => {
        const selected = index === activeIndex;
        const props = tab.props as TabProps;
        return (
          <div
            key={index}
            className="tabs__panel"
            role="tabpanel"
            id={`${baseId}-panel-${index}`}
            aria-labelledby={`${baseId}-tab-${index}`}
            data-tabs-panel
            data-active={selected ? "true" : "false"}
            hidden={!selected}
            tabIndex={0}
          >
            {props.children}
          </div>
        );
      })}
    </div>
  );
}

function Panel({
  tone,
  title,
  children,
}: {
  tone?: "good" | "bad";
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="panel" data-tone={tone}>
      {title && <div className="panel__t">{title}</div>}
      {children}
    </div>
  );
}

function Timeline({ children }: { children?: ReactNode }) {
  return <div className="tl">{children}</div>;
}

function Step({
  time,
  title,
  children,
}: {
  time?: string;
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="tl__item">
      {time && <div className="tl__t">{time}</div>}
      {title && <div className="tl__h">{title}</div>}
      <div className="tl__b">{children}</div>
    </div>
  );
}

function Checklist({ children }: { children?: ReactNode }) {
  return <ul className="check">{children}</ul>;
}

function Q({
  label,
  question,
  open,
  children,
}: {
  label?: string;
  question?: string;
  open?: boolean;
  children?: ReactNode;
}) {
  return (
    <details className="qa" open={open}>
      <summary>
        {label && <span className="qidx">{label}</span>}
        <span>{question}</span>
        <span className="chev">
          <ChevronRight size={13} strokeWidth={2} aria-hidden="true" />
        </span>
      </summary>
      <div className="qa__body">{children}</div>
    </details>
  );
}

const TABS_CONTROLS_SELECTOR = "[data-tabs-controls]";
const TABS_INACTIVE_SELECTOR = '[data-tabs-panel][data-active="false"]';

/** i18n language code of the currently visible tab inside a rendered question body. */
function activeTabLanguage(root: HTMLElement): string | null {
  const selected = root.querySelector<HTMLElement>(
    '[role="tab"][aria-selected="true"]',
  );
  const code = selected?.dataset.lang?.trim();
  if (!code || !isLanguageCode(code)) return null;
  return normalizeLanguageCode(code);
}

/** Remove tab controls (and any inactive panels) from a cloned copy target. */
function stripTabsControls(root: HTMLElement): void {
  root
    .querySelectorAll(TABS_CONTROLS_SELECTOR)
    .forEach((element) => element.remove());
  root
    .querySelectorAll(TABS_INACTIVE_SELECTOR)
    .forEach((element) => element.remove());
}

/** Rendered text of a copy target, excluding tab controls. */
function renderedText(node: HTMLElement): string {
  if (!node.querySelector(TABS_CONTROLS_SELECTOR)) {
    return node.innerText.trim();
  }

  const clone = node.cloneNode(true) as HTMLElement;
  stripTabsControls(clone);
  clone.style.position = "fixed";
  clone.style.left = "-10000px";
  clone.style.top = "0";
  // Keep the clone rendered: innerText returns "" for visibility: hidden nodes.
  clone.style.opacity = "0";
  clone.style.pointerEvents = "none";
  clone.setAttribute("aria-hidden", "true");
  document.body.appendChild(clone);
  try {
    return clone.innerText.trim();
  } finally {
    clone.remove();
  }
}

/** 把渲染后的题目节点转成带内联样式的 HTML，粘贴到文档工具时保留格式。 */
function clipboardHtml(node: HTMLElement): string {
  const clone = node.cloneNode(true) as HTMLElement;
  stripTabsControls(clone);

  clone.querySelectorAll("code").forEach((element) => {
    const code = element as HTMLElement;
    code.style.fontFamily =
      "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
    code.style.fontSize = "12.5px";
    code.style.background = "#f2f3f5";
    code.style.color = "#3b4a5a";
    code.style.padding = "1px 4px";
    code.style.borderRadius = "4px";
  });

  clone.querySelectorAll("a").forEach((element) => {
    (element as HTMLElement).style.color = "#45657a";
  });

  const wrapper =
    "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto," +
    "'PingFang SC','Microsoft YaHei',sans-serif;font-size:14px;line-height:1.75;color:#2b323a";

  return `<div style="${wrapper}">${clone.innerHTML}</div>`;
}

/** 不支持 Clipboard API 时的兜底：选中节点后走 execCommand。 */
function copySelection(node: HTMLElement): boolean {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection();
  if (!selection) return false;

  selection.removeAllRanges();
  selection.addRange(range);
  const copied = document.execCommand("copy");
  selection.removeAllRanges();
  return copied;
}

/** Selection fallback that leaves tab labels out of the copied range. */
function copySelectionContent(node: HTMLElement): boolean {
  const controls = Array.from(
    node.querySelectorAll<HTMLElement>(
      `${TABS_CONTROLS_SELECTOR}, ${TABS_INACTIVE_SELECTOR}`,
    ),
  );
  const previous = controls.map((element) => element.style.display);
  controls.forEach((element) => {
    element.style.display = "none";
  });
  try {
    return copySelection(node);
  } finally {
    controls.forEach((element, index) => {
      element.style.display = previous[index];
    });
  }
}

function trimText(text: string): string {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function serializeChildren(node: Node): string {
  return Array.from(node.childNodes)
    .map((child) => serializeNode(child))
    .join("");
}

/** Turn the rendered question back into standard Markdown. */
function serializeNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }
  if (!(node instanceof HTMLElement)) return "";

  const tag = node.tagName.toLowerCase();
  if (node.classList.contains("code__bar")) return "";
  if (
    node.classList.contains("tabs__list") ||
    node.hasAttribute("data-tabs-controls")
  )
    return "";
  if (
    node.hasAttribute("data-tabs-panel") &&
    node.getAttribute("data-active") !== "true"
  ) {
    return "";
  }

  switch (tag) {
    case "p": {
      const content = trimText(serializeChildren(node));
      return content ? `${content}\n\n` : "";
    }
    case "br":
      return "\n";
    case "strong":
    case "b": {
      const content = trimText(serializeChildren(node));
      if (!content) return "";
      return `**${content}**`;
    }
    case "em":
    case "i": {
      const content = trimText(serializeChildren(node));
      if (!content) return "";
      return `*${content}*`;
    }
    case "del":
    case "s": {
      const content = trimText(serializeChildren(node));
      if (!content) return "";
      return `~~${content}~~`;
    }
    case "code": {
      if (node.parentElement?.tagName.toLowerCase() === "pre") return "";
      const text = node.textContent ?? "";
      return text ? `\`${text}\`` : "";
    }
    case "pre": {
      const code = node.querySelector("code");
      const language =
        node.closest(".code")?.querySelector(".lang")?.textContent?.trim() ??
        "";
      const text = (code?.textContent ?? node.textContent ?? "").replace(
        /\n$/,
        "",
      );
      if (!text) return "";
      const fence = "```";
      return `${fence}${language}\n${text}\n${fence}\n\n`;
    }
    case "ul":
    case "ol": {
      const items = Array.from(node.children).filter(
        (child) => child.tagName.toLowerCase() === "li",
      );
      const lines = items.map((item, index) => {
        const marker = tag === "ol" ? `${index + 1}. ` : "- ";
        const content = trimText(serializeChildren(item));
        const indented = content.replace(
          /\n/g,
          `\n${" ".repeat(marker.length)}`,
        );
        return `${marker}${indented}\n`;
      });
      return `${lines.join("")}\n`;
    }
    case "blockquote": {
      const content = trimText(serializeChildren(node));
      if (!content) return "";
      return `${content
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n")}\n\n`;
    }
    case "a": {
      const href = node.getAttribute("href") ?? "";
      const label = trimText(serializeChildren(node)) || href;
      if (!href) return label;
      return `[${label}](${href})`;
    }
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6": {
      const content = trimText(serializeChildren(node));
      if (!content) return "";
      const level = Number(tag[1]);
      return `${"#".repeat(level)} ${content}\n\n`;
    }
    default:
      return serializeChildren(node);
  }
}

function plainText(node: HTMLElement): string {
  return trimText(
    Array.from(node.childNodes)
      .map((child) => serializeNode(child))
      .join(""),
  );
}

async function copyPlainText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // fall through to the selection-based fallback
    }
  }

  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.focus();
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  if (!copied) throw new Error("copy failed");
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

type CopyAction = "rich" | "markdown" | "image" | "html";

function QuestionCard({
  label = "题目原文",
  children,
}: {
  label?: string;
  children?: ReactNode;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const [copied, setCopied] = useState<CopyAction | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageDownloaded, setImageDownloaded] = useState(false);
  const { meta, language } = useContext(QuestionContext);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    };
  }, []);

  const flash = (action: CopyAction) => {
    setCopied(action);
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setCopied(null);
      setImageDownloaded(false);
    }, 1800);
  };

  const handleCopyRich = async () => {
    const body = bodyRef.current;
    if (!body) return;

    const text = renderedText(body);

    try {
      if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([clipboardHtml(body)], { type: "text/html" }),
            "text/plain": new Blob([text], { type: "text/plain" }),
          }),
        ]);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (!copySelectionContent(body)) {
        return;
      }
      flash("rich");
    } catch {
      if (copySelectionContent(body)) flash("rich");
    }
  };

  const handleCopyMarkdown = async () => {
    const body = bodyRef.current;
    if (!body) return;

    try {
      await copyPlainText(plainText(body));
      flash("markdown");
    } catch {
      // Leave the label unchanged when the clipboard is unavailable.
    }
  };

  const handleDownloadHtml = () => {
    const body = bodyRef.current;
    if (!body || !meta) return;

    const activeLanguage = activeTabLanguage(body) ?? language;
    const clone = body.cloneNode(true) as HTMLElement;
    stripTabsControls(clone);
    const html = buildQuestionHtml({
      meta,
      language: activeLanguage,
      bodyHtml: clone.innerHTML,
      styles: collectPageCss(),
      fontLinks: collectFontLinks(),
    });
    downloadBlob(
      new Blob([html], { type: "text/html;charset=utf-8" }),
      `${meta.id}.html`,
    );
    flash("html");
  };

  const handleCopyImage = async () => {
    const body = bodyRef.current;
    if (!body || imageBusy) return;

    setImageBusy(true);
    body.classList.add("qcard__body--capture");

    try {
      // Give the layout a frame to widen the capture area and unclip code.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });

      const blob = await toBlob(body, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        skipFonts: true,
      });
      if (!blob) return;

      try {
        if (
          navigator.clipboard?.write &&
          typeof ClipboardItem !== "undefined"
        ) {
          await navigator.clipboard.write([
            new ClipboardItem({ "image/png": blob }),
          ]);
        } else {
          throw new Error("clipboard images unavailable");
        }
        setImageDownloaded(false);
      } catch {
        downloadBlob(blob, "question.png");
        setImageDownloaded(true);
      }
      flash("image");
    } catch (error) {
      console.error("failed to render the question image", error);
    } finally {
      body.classList.remove("qcard__body--capture");
      setImageBusy(false);
    }
  };

  return (
    <div className="qcard">
      <div className="qcard__bar">
        <span className="qcard__label">{label}</span>
        <div className="qcard__actions">
          <button
            type="button"
            className="btn btn--sm"
            onClick={handleCopyRich}
            title="复制为富文本，适合 Notion、Word、飞书"
          >
            {copied === "rich" ? (
              <Check size={12} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Copy size={12} strokeWidth={1.8} aria-hidden="true" />
            )}
            {copied === "rich" ? "已复制" : "复制题目"}
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={handleCopyMarkdown}
            title="复制为标准 Markdown"
          >
            {copied === "markdown" ? (
              <Check size={12} strokeWidth={2} aria-hidden="true" />
            ) : (
              <FileText size={12} strokeWidth={1.8} aria-hidden="true" />
            )}
            {copied === "markdown" ? "已复制" : "Markdown"}
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={handleCopyImage}
            disabled={imageBusy}
            title="复制为图片，适合 Google Meet"
          >
            {copied === "image" ? (
              <Check size={12} strokeWidth={2} aria-hidden="true" />
            ) : (
              <ImageIcon size={12} strokeWidth={1.8} aria-hidden="true" />
            )}
            {imageBusy
              ? "生成中…"
              : copied === "image"
                ? imageDownloaded
                  ? "已下载"
                  : "已复制"
                : "图片"}
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={handleDownloadHtml}
            title="下载独立 HTML，包含当前语言的标题、副标题和题目原文"
          >
            {copied === "html" ? (
              <Check size={12} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Download size={12} strokeWidth={1.8} aria-hidden="true" />
            )}
            {copied === "html" ? "已下载" : "下载HTML"}
          </button>
        </div>
      </div>
      <div className="qcard__body" ref={bodyRef}>
        {children}
      </div>
    </div>
  );
}

function CopyBlock({
  title = "可复制内容",
  copyLabel = "复制",
  children,
}: {
  title?: string;
  copyLabel?: string;
  children?: ReactNode;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const body = bodyRef.current;
    if (!body) return;
    try {
      await copyPlainText(renderedText(body));
      setCopied(true);
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Keep the button label unchanged when the clipboard is unavailable.
    }
  };

  return (
    <div className="copyblock">
      <div className="copyblock__bar">
        <span className="copyblock__label">{title}</span>
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => void handleCopy()}
        >
          {copied ? (
            <Check size={12} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Copy size={12} strokeWidth={1.8} aria-hidden="true" />
          )}
          {copied ? "已复制" : copyLabel}
        </button>
      </div>
      <div className="copyblock__body" ref={bodyRef}>
        {children}
      </div>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function TestingDownload({ label = "下载测试数据包" }: { label?: string }) {
  const { meta } = useContext(QuestionContext);
  const info = meta?.testing;
  if (!meta || !info || info.fileCount === 0) return null;

  const href = `/__kit/api/questions/${encodeURIComponent(meta.id)}/testing.zip`;
  return (
    <div className="download-card">
      <div className="download-card__info">
        <div className="download-card__title">{label}</div>
        <div className="download-card__meta">
          {info.fileCount} 个文件 · {formatBytes(info.bytes)} · testing/
        </div>
      </div>
      <a
        className="btn btn--primary download-card__btn"
        href={href}
        download={`${meta.id}-testing.zip`}
      >
        <Download size={13} strokeWidth={1.8} aria-hidden="true" />
        下载 zip
      </a>
    </div>
  );
}

function RubricTable({ card }: { card: Scorecard }) {
  return (
    <div className="table-wrap" data-rubric-table>
      <table className="tbl">
        <thead>
          <tr>
            <th style={{ width: "26%" }}>维度</th>
            <th style={{ width: "10%" }}>分值</th>
            <th>拿满分的要求</th>
          </tr>
        </thead>
        <tbody>
          {card.groups.flatMap((group) =>
            group.items.map((item) => (
              <tr
                key={item.id}
                id={`rubric-${item.id}`}
                data-rubric-row={item.id}
              >
                <td>{item.label}</td>
                <td>
                  <span className="num">{item.max}</span>
                </td>
                <td>{item.fullCredit ?? "—"}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  );
}

function Rubric() {
  const { meta } = useContext(QuestionContext);
  if (!meta) return null;
  return <RubricTable card={meta.scorecard} />;
}

function collectText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join("");
  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode };
    return collectText(props.children);
  }
  return "";
}

function Pre({ children }: { children?: ReactNode }) {
  const child = Children.toArray(children)[0];
  const props = isValidElement(child)
    ? (child.props as { className?: string; children?: ReactNode })
    : ({} as { className?: string; children?: ReactNode });

  const language = (props.className ?? "").replace("language-", "") || "text";
  const raw = collectText(props.children).replace(/\n$/, "");
  const name = `snippet.${language === "text" ? "txt" : language}`;

  return (
    <div className="code">
      <div className="code__bar">
        <span className="dot" />
        <span>{name}</span>
        <span className="lang">{language}</span>
      </div>
      <pre>
        <code dangerouslySetInnerHTML={{ __html: highlight(raw) }} />
      </pre>
    </div>
  );
}

function H2({ id, children }: { id?: string; children?: ReactNode }) {
  const { meta } = useContext(QuestionContext);
  const index = id
    ? (meta?.chapters.findIndex((chapter) => chapter.id === id) ?? -1)
    : -1;

  return (
    <h2 id={id}>
      {index >= 0 && (
        <span className="sec__num">{String(index + 1).padStart(2, "0")}</span>
      )}
      {children}
    </h2>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const mdxComponents: Record<string, any> = {
  h2: H2,
  a: ({ href, children }: { href?: string; children?: ReactNode }) => (
    <a
      href={href}
      target={href?.startsWith("http") ? "_blank" : undefined}
      rel="noreferrer"
    >
      {children}
    </a>
  ),
  table: ({ children }: { children?: ReactNode }) => (
    <div className="table-wrap">
      <table className="tbl">{children}</table>
    </div>
  ),
  pre: Pre,
  code: ({ children }: { children?: ReactNode }) => (
    <code className="inline">{children}</code>
  ),
  Callout,
  Duo,
  Tabs,
  Tab,
  Panel,
  Timeline,
  Step,
  Checklist,
  Q,
  QuestionCard,
  CopyBlock,
  TestingDownload,
  Rubric,
};
