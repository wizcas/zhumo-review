import { useEffect, useMemo, useState } from "react";
import { questions as questionEntries } from "virtual:zhumo/questions";
import { config } from "virtual:zhumo/config";
import { PRODUCT_NAME } from "../../shared/brand";
import type { RecordSummary } from "../../shared/types";
import { Footer } from "./components/Footer";
import { TopBar } from "./components/TopBar";
import { ScoreDock } from "./components/ScoreDock";
import { api } from "./lib/api";
import { isEditableTarget } from "./lib/keyboard";
import { closeTocPopover } from "./lib/overlays";
import { navigate, useRoute } from "./lib/router";
import { HomePage } from "./pages/HomePage";
import { BankPage } from "./pages/BankPage";
import { RecordsPage } from "./pages/RecordsPage";
import { QuestionPage } from "./pages/QuestionPage";

export function App() {
  const route = useRoute();
  const [records, setRecords] = useState<RecordSummary[]>([]);
  const [dockClosed, setDockClosed] = useState(false);
  const [narrowDockOpen, setNarrowDockOpen] = useState(false);

  const metas = useMemo(() => questionEntries.map((entry) => entry.meta), []);
  const entry =
    route.name === "question"
      ? questionEntries.find((item) => item.meta.id === route.id)
      : undefined;
  const showDock = route.name === "question" && Boolean(entry) && !dockClosed;
  const routeQuestionId = route.name === "question" ? route.id : "";

  useEffect(() => {
    document.title = config.title ?? PRODUCT_NAME;
  }, []);

  useEffect(() => {
    api
      .records()
      .then(setRecords)
      .catch(() => setRecords([]));
  }, [route.name]);

  useEffect(() => {
    document.body.classList.toggle("dock-closed", dockClosed);
  }, [dockClosed]);

  useEffect(() => {
    document.body.classList.toggle("dock-open", narrowDockOpen);
  }, [narrowDockOpen]);

  useEffect(() => {
    setNarrowDockOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [route.name, routeQuestionId]);

  // `]` toggles the scorecard; single-key shortcuts stay out of text fields and editors.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.key !== "]"
      ) {
        return;
      }
      if (route.name !== "question" || !entry) return;
      if (isEditableTarget(event.target)) return;
      if (document.querySelector("[data-search-popover]")) return;

      event.preventDefault();
      closeTocPopover();
      if (window.innerWidth >= 1180) {
        setDockClosed((closed) => !closed);
      } else if (narrowDockOpen) {
        setNarrowDockOpen(false);
      } else {
        setDockClosed(false);
        setNarrowDockOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [route.name, entry, narrowDockOpen]);

  const closeDock = () => {
    if (window.innerWidth >= 1180) setDockClosed(true);
    else setNarrowDockOpen(false);
  };

  const openDock = () => {
    closeTocPopover();
    if (window.innerWidth >= 1180) {
      setDockClosed(false);
    } else {
      setDockClosed(false);
      setNarrowDockOpen(true);
    }
  };

  const revealTarget = () => {
    if (window.innerWidth < 1180) setNarrowDockOpen(false);
  };

  const openToc = () => {
    if (window.innerWidth < 1180) setNarrowDockOpen(false);
  };

  return (
    <>
      <TopBar
        route={route}
        onNavigate={navigate}
        title={config.title ?? PRODUCT_NAME}
        questions={metas}
        records={records}
      />

      <div className={`app${showDock ? " has-dock" : ""}`}>
        {route.name === "home" && (
          <HomePage questions={metas} onNavigate={navigate} />
        )}

        {route.name === "bank" && (
          <BankPage questions={metas} records={records} onNavigate={navigate} />
        )}

        {route.name === "records" && (
          <RecordsPage
            questions={metas}
            initialQuestion={route.question}
            onNavigate={navigate}
          />
        )}

        {route.name === "question" &&
          (entry ? (
            <QuestionPage
              entry={entry}
              onNavigate={navigate}
              onTocOpen={openToc}
              dockOpen={narrowDockOpen}
            />
          ) : (
            <div className="page">
              <h1 className="page__title">题目不存在</h1>
              <p className="page__desc">没有找到 id 为 “{route.id}” 的题目。</p>
            </div>
          ))}
        <Footer title={config.title ?? PRODUCT_NAME} />
      </div>

      {route.name === "question" && entry && (
        <ScoreDock
          question={entry.meta}
          recordId={route.record}
          onClose={closeDock}
          onRevealTarget={revealTarget}
        />
      )}

      {route.name === "question" && entry && (
        <button
          type="button"
          className="dock-fab"
          title="打开评分表（]）"
          onClick={openDock}
        >
          ✎ 评分表
          <kbd>]</kbd>
        </button>
      )}

      <div className="scrim" onClick={closeDock} />
    </>
  );
}
