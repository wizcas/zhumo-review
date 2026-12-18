import { BookOpen, FileText, GitHub, Home, Link } from "react-feather";
import type { QuestionMeta, RecordSummary } from "../../../shared/types";
import { kitConfig } from "../lib/config";
import type { Route } from "../lib/router";
import { GlobalSearch } from "./GlobalSearch";

const ITEMS: Array<{
  key: Route["name"];
  label: string;
  hash: string;
  Icon: typeof Home;
}> = [
  { key: "home", label: "首页", hash: "#/", Icon: Home },
  { key: "bank", label: "题库", hash: "#/bank", Icon: BookOpen },
  { key: "records", label: "评分记录", hash: "#/records", Icon: FileText },
];

function getRepoLink(raw?: string) {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "github.com") {
    const [owner, repo] = url.pathname.split("/").filter(Boolean);
    const name = owner && repo ? `${owner}/${repo.replace(/\.git$/, "")}` : "";
    const title = name ? `GitHub 仓库 · ${name}` : "GitHub 仓库";
    return { href: raw, Icon: GitHub, title };
  }

  return { href: raw, Icon: Link, title: "项目仓库" };
}

export function TopBar({
  route,
  onNavigate,
  title,
  saved,
  questions,
  records,
}: {
  route: Route;
  onNavigate: (hash: string) => void;
  title: string;
  saved?: string;
  questions: QuestionMeta[];
  records: RecordSummary[];
}) {
  const active = route.name === "question" ? "bank" : route.name;
  const repo = getRepoLink(kitConfig.repoUrl);
  const RepoIcon = repo?.Icon;

  return (
    <header className="topbar">
      <a
        className="brand"
        href="#/"
        onClick={(event) => {
          event.preventDefault();
          onNavigate("#/");
        }}
        style={{ color: "inherit" }}
      >
        <svg
          className="brand__mark"
          viewBox="5 4.6 22 22"
          width={26}
          height={26}
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M10.9 6.4H13.6v6.9L16 15.8l2.4-2.5V6.4h2.7A1.5 1.5 0 0 1 22.6 7.9v16a1.5 1.5 0 0 1-1.5 1.5H10.9a1.5 1.5 0 0 1-1.5-1.5v-16a1.5 1.5 0 0 1 1.5-1.5Z"
            fill="currentColor"
          />
        </svg>
        <span className="brand__name">{title}</span>
        {kitConfig.version && (
          <span className="brand__tag" title={`项目版本 v${kitConfig.version}`}>
            v{kitConfig.version}
          </span>
        )}
      </a>

      <nav className="nav">
        {ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav__item${active === item.key ? " is-on" : ""}`}
            aria-label={item.label}
            title={item.label}
            onClick={() => onNavigate(item.hash)}
          >
            <item.Icon size={14} strokeWidth={1.8} aria-hidden="true" />
            <span className="nav__text">{item.label}</span>
          </button>
        ))}
      </nav>

      <GlobalSearch
        questions={questions}
        records={records}
        onNavigate={onNavigate}
      />

      <div className="topbar__right">
        <span className="status">
          <i />
          本地 · {saved ?? "自动保存"}
        </span>
        {repo && RepoIcon && (
          <a
            className="repo-link"
            href={repo.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={repo.title}
            title={repo.title}
          >
            <RepoIcon size={16} strokeWidth={1.8} aria-hidden="true" />
          </a>
        )}
      </div>
    </header>
  );
}
