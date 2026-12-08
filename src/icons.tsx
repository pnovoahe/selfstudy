import type { ReactNode } from "react";

export type IconName = "home" | "book" | "list" | "chart" | "refresh" | "sun" | "moon" | "clock" | "check";

const paths: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M4 11.2 12 4l8 7.2" />
      <path d="M7 10.5V20h10v-9.5" />
    </>
  ),
  book: (
    <>
      <path d="M5 5.5h9.5A3.5 3.5 0 0 1 18 9v10.5H8.5A3.5 3.5 0 0 0 5 23" />
      <path d="M5 5.5v14" />
    </>
  ),
  list: (
    <>
      <path d="M9 7h11" />
      <path d="M9 12h11" />
      <path d="M9 17h11" />
      <path d="M4.5 7h.01" />
      <path d="M4.5 12h.01" />
      <path d="M4.5 17h.01" />
    </>
  ),
  chart: (
    <>
      <path d="M5 19V5" />
      <path d="M5 19h14" />
      <path d="M9 15v-4" />
      <path d="M13 15V8" />
      <path d="M17 15v-2" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.2-5.5" />
      <path d="M20 4.5V9h-4.5" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3.5v2" />
      <path d="M12 18.5v2" />
      <path d="M3.5 12h2" />
      <path d="M18.5 12h2" />
      <path d="m6 6 1.4 1.4" />
      <path d="m16.6 16.6 1.4 1.4" />
      <path d="m18 6-1.4 1.4" />
      <path d="m7.4 16.6-1.4 1.4" />
    </>
  ),
  moon: <path d="M16.5 14.5A6.5 6.5 0 0 1 9.2 5.2 6.5 6.5 0 1 0 16.5 14.5z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4.5l3 2" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m8.5 12.2 2.4 2.4 4.6-5" />
    </>
  ),
};

export function ExamBadge({ status }: { status: "pending" | "done" }) {
  return (
    <span className={`exam-mark ${status}`}>
      <Icon name={status === "done" ? "check" : "clock"} />
    </span>
  );
}

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function ScreenTitle({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <h1 className="screen-title">
      <Icon name={icon} />
      <span>{children}</span>
    </h1>
  );
}
