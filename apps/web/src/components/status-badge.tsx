import type { ScraperStatus } from "@dhoondlai/contracts";
import { formatRelativeDate } from "../lib/format";

export function StatusBadge({ status }: { status: ScraperStatus }) {
  if (status.lastStatus === "borked") return <span className="status-badge is-borked"><span aria-hidden="true" />Borked</span>;
  const live = !status.isStale && status.lastStatus === "succeeded";
  return <span className={`status-badge ${live ? "is-live" : "is-stale"}`}><span aria-hidden="true" />{live ? "Live" : "Stale"}</span>;
}

export function statusUpdated(status: ScraperStatus) {
  return formatRelativeDate(status.lastSuccessAt);
}
