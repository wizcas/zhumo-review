import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import type { AttachedModuleMeta, QuestionMeta } from "../../../shared/types";
import { api } from "../lib/api";
import { localizedQuestionText, questionLanguages } from "../lib/question-html";
import { readStoredTabLabel } from "../lib/tabs";
import { QuestionHero } from "../components/Hero";
import { Toc } from "../components/Toc";
import { QuestionContext } from "../mdx/components";

export interface QuestionModuleEntry {
  meta: AttachedModuleMeta;
  load: () => Promise<{
    default: ComponentType;
  }>;
}

export interface QuestionEntry {
  meta: QuestionMeta;
  load: () => Promise<{
    default: ComponentType;
    frontmatter: Record<string, unknown>;
  }>;
  modules?: QuestionModuleEntry[];
}

interface LoadedModuleView {
  meta: AttachedModuleMeta;
  Component: ComponentType;
}

function initialLanguage(
  meta: QuestionMeta,
  languages: string[],
): string | null {
  const tabs = meta.statementLanguages ?? [];
  const tabLabels = tabs.map((tab) => tab.label).filter(Boolean);
  const storedLabel = readStoredTabLabel(tabLabels);
  if (storedLabel) {
    const matched = tabs.find(
      (tab) =>
        tab.label === storedLabel && tab.lang && languages.includes(tab.lang),
    );
    if (matched?.lang) return matched.lang;
  }
  return languages[0] ?? null;
}

export function QuestionPage({
  entry,
  onNavigate,
  onTocOpen,
  dockOpen = false,
}: {
  entry: QuestionEntry;
  onNavigate: (hash: string) => void;
  onTocOpen?: () => void;
  dockOpen?: boolean;
}) {
  const [Content, setContent] = useState<ComponentType | null>(null);
  const [moduleViews, setModuleViews] = useState<LoadedModuleView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [recordCount, setRecordCount] = useState(0);
  const languages = useMemo(() => questionLanguages(entry.meta), [entry.meta]);
  const tocChapters = useMemo(
    () => [
      ...entry.meta.chapters,
      ...(entry.modules ?? []).map((module) => ({
        id: `module-${module.meta.id}`,
        title: module.meta.title,
        children: (module.meta.chapters ?? []).flatMap((chapter, index) => [
          ...(index === 0 ? [] : [{ id: chapter.id, title: chapter.title }]),
          ...(chapter.children ?? []),
        ]),
      })),
    ],
    [entry],
  );
  const [language, setLanguage] = useState<string | null>(() =>
    initialLanguage(entry.meta, languages),
  );
  const metaRef = useRef(entry.meta);

  useEffect(() => {
    if (metaRef.current === entry.meta) return;
    metaRef.current = entry.meta;
    setLanguage(initialLanguage(entry.meta, languages));
  }, [entry.meta, languages]);

  const handleLanguage = useCallback((label: string) => setLanguage(label), []);
  const contextValue = useMemo(
    () => ({ meta: entry.meta, language, setLanguage: handleLanguage }),
    [entry.meta, language, handleLanguage],
  );

  useEffect(() => {
    let alive = true;
    setContent(null);
    setModuleViews([]);
    setError(null);

    const moduleEntries = entry.modules ?? [];
    Promise.all([
      entry.load(),
      Promise.all(
        moduleEntries.map(async (module) => ({
          meta: module.meta,
          Component: (await module.load()).default,
        })),
      ),
    ])
      .then(([mod, views]) => {
        if (!alive) return;
        setContent(() => mod.default);
        setModuleViews(views);
      })
      .catch((cause) => {
        if (alive) setError((cause as Error).message);
      });

    return () => {
      alive = false;
    };
  }, [entry]);

  useEffect(() => {
    api
      .records()
      .then((list) =>
        setRecordCount(
          list.filter((item) => item.questionId === entry.meta.id).length,
        ),
      )
      .catch(() => setRecordCount(0));
  }, [entry.meta.id]);

  return (
    <QuestionContext.Provider value={contextValue}>
      <QuestionHero
        question={entry.meta}
        title={localizedQuestionText(entry.meta, "title", language)}
        subtitle={localizedQuestionText(entry.meta, "subtitle", language)}
        recordCount={recordCount}
        onNavigate={onNavigate}
      />

      <div className="wrap">
        <div className="layout">
          <Toc
            chapters={tocChapters}
            ready={Boolean(Content)}
            onOpen={onTocOpen}
            dockOpen={dockOpen}
          />

          <article className="article">
            {error && <div className="notice">题目加载失败：{error}</div>}
            {!error && !Content && <p className="empty">载入中…</p>}
            {Content && <Content />}
            {!error &&
              moduleViews.map(({ meta, Component }) => (
                <section
                  className="attached-module"
                  id={`module-${meta.id}`}
                  key={meta.id}
                  data-module-kind={meta.kind}
                >
                  {meta.collapsed ? (
                    <details className="attached-module__details">
                      <summary>{meta.title}</summary>
                      <Component />
                    </details>
                  ) : (
                    <Component />
                  )}
                </section>
              ))}
          </article>
        </div>
      </div>
    </QuestionContext.Provider>
  );
}
