import { PRODUCT_HOMEPAGE, PRODUCT_NAME } from "../../../shared/brand";

export function Footer({ title }: { title: string }) {
  const year = new Date().getFullYear();
  return (
    <footer className="app-footer">
      <span>
        © {year} {title}
      </span>
      <span>
        基于{" "}
        <a href={PRODUCT_HOMEPAGE} target="_blank" rel="noopener noreferrer">
          {PRODUCT_NAME}
        </a>{" "}
        引擎构建
      </span>
    </footer>
  );
}
