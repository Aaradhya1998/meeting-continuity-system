import Link from "next/link";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

type BreadcrumbTone = "light" | "sky" | "dark";

const TONE_STYLES: Record<
  BreadcrumbTone,
  {
    nav: string;
    sep: string;
    link: string;
    last: string;
    rest: string;
  }
> = {
  light: {
    nav: "text-cocoa",
    sep: "text-cocoa/80",
    link: "text-denim focus-visible:ring-sky focus-visible:ring-offset-cloud",
    last: "text-cocoa",
    rest: "text-cocoa/80",
  },
  sky: {
    nav: "text-cocoa",
    sep: "text-cocoa/70",
    link: "text-cocoa underline-offset-2 focus-visible:ring-cocoa focus-visible:ring-offset-sky",
    last: "text-cocoa",
    rest: "text-cocoa/80",
  },
  dark: {
    nav: "text-cloud",
    sep: "text-cloud/60",
    link: "text-cloud underline-offset-2 focus-visible:ring-sky focus-visible:ring-offset-cocoa",
    last: "text-cloud",
    rest: "text-cloud/80",
  },
};

export function Breadcrumbs({
  items,
  tone = "light",
}: {
  items: BreadcrumbItem[];
  tone?: BreadcrumbTone;
}) {
  const styles = TONE_STYLES[tone];

  return (
    <nav aria-label="Breadcrumb" className={`text-sm ${styles.nav}`}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              {index > 0 && (
                <span aria-hidden="true" className={styles.sep}>
                  /
                </span>
              )}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className={`font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${styles.link}`}
                >
                  {item.label}
                </Link>
              ) : (
                <span className={isLast ? `font-medium ${styles.last}` : styles.rest}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
