"use client";

/**
 * One goal, one month — the compact editor a matrix cell opens.
 *
 * The month panel (`MonthFocus`) answers "what is everything about in March";
 * this answers "what are the actions for *this* goal in March", which is what
 * a click on one cell actually asks. Sending that click to the whole-month
 * panel made a one-line edit cost a full screen change and a trip back.
 *
 * It holds the very same `FocusEditor` the month panel uses — same draft
 * rules, same five-action cap, same heart, same `setGoalMonthlyFocus` write —
 * so nothing about saving differs between the two surfaces; only the wording
 * (`copy.year.cellDialog`) does. Items are read live from the store, so the
 * matrix behind the dialog updates on every commit, not on close.
 *
 * Rendered *beside* the matrix rather than instead of it: the matrix never
 * unmounts, so its horizontal scroll position and its 12-month window are
 * simply still there when this closes — nothing has to be saved and
 * restored.
 *
 * Phone: a bottom sheet (full width, rounded top, thumb-height close).
 * `sm` and up: a small centred card. One element, two layouts.
 *
 * Closing:
 *   - the close button, "סיום", or a tap on the backdrop — each moves focus
 *     off the field being typed in first, so its `onBlur` commit runs before
 *     the dialog goes away; nothing typed is lost.
 *   - Escape — `FocusEditor` first reverts the line being typed (its own
 *     Escape behaviour), then the dialog closes. Everything already committed
 *     stays; Escape means "never mind this line", here as in the month panel.
 *
 * Every path goes through `close`, which blurs the focused field *before*
 * unmounting. Relying on the browser to blur a field as it is removed is not
 * safe — Chrome fires no blur on removal, and iOS does not always move focus
 * to a tapped button — so the commit is made explicit instead.
 */
import { useCallback, useEffect, useRef } from "react";
import { X } from "lucide-react";

import { PROJECT_DOT } from "@/lib/palette";
import { goalFocusItems, useDayStore } from "@/lib/store/day-store";
import { monthName } from "@/lib/date";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import type { Project, ProjectGoal } from "@/lib/types";

import { FocusEditor } from "./focus-editor";

export function FocusCellDialog({
  goal,
  project,
  year,
  month,
  onClose,
}: {
  goal: ProjectGoal;
  project: Project;
  year: number;
  month: number;
  onClose: () => void;
}) {
  const goalMonthlyFocus = useDayStore((s) => s.goalMonthlyFocus);
  const setGoalMonthlyFocus = useDayStore((s) => s.setGoalMonthlyFocus);
  const items = goalFocusItems(goalMonthlyFocus, goal.id, year, month);

  const panelRef = useRef<HTMLDivElement>(null);

  /** Commit whatever is being typed (via the field's own `onBlur`), then go. */
  const close = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    onClose();
  }, [onClose]);
  const titleId = `focus-cell-${goal.id}-${year}-${month}`;

  // Focus moves into the dialog on open and back to the cell that opened it
  // on close — `preventScroll` so returning focus can never nudge the
  // matrix's scroll position, which is the whole point of staying put.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  // A document listener, not an `onKeyDown` on the panel, so it runs after
  // `FocusEditor`'s own Escape (which reverts the line being typed) — React's
  // handlers fire at the root, before this one. Deferred one task so that
  // revert has rendered before `close` blurs the field: blurring first would
  // commit the very text Escape just discarded.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTimeout(close, 0);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close]);

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-end bg-text/25 backdrop-blur-[2px]",
        "sm:items-center sm:justify-center sm:p-6",
      )}
      // `mousedown`, not `click`: it lands before the field being typed in
      // loses focus, so the blur commit always precedes the close — and a
      // drag that starts inside the panel and ends on the backdrop (selecting
      // text) doesn't count as a backdrop click.
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "flex max-h-[85vh] w-full flex-col overflow-hidden bg-surface outline-none",
          "rounded-t-2xl border-t border-line-soft",
          "sm:max-w-[440px] sm:rounded-2xl sm:border sm:shadow-[0_12px_40px_-12px_rgba(31,41,55,0.25)]",
        )}
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {/* The grab bar says "sheet" on a phone; a centred card has no use for it. */}
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line sm:hidden" />

        <header className="relative flex shrink-0 items-start gap-3 px-4 pb-1 pt-3 sm:pt-4">
          {/* The same accent strip, at the same reduced strength, a goal row
              carries in the matrix — so this reads as that row, opened. */}
          <span className={cn("mt-1 h-9 w-[3px] shrink-0 rounded-full opacity-50", PROJECT_DOT[project.color])} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11.5px] text-text-3" title={project.name}>
              {project.name}
            </p>
            <h2 id={titleId} className="mt-0.5 break-words text-[15px] font-semibold leading-snug text-text">
              {goal.title}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-blue">{copy.year.monthOf(monthName(month), year)}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={copy.year.cellDialog.close}
            className={cn(
              "-me-2 -mt-1 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full",
              "text-text-3 transition-colors hover:bg-canvas hover:text-text-2 sm:h-9 sm:w-9",
            )}
          >
            <X size={18} strokeWidth={1.9} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2">
          <FocusEditor
            cellKey={`goal:${goal.id}:${year}:${month}`}
            items={items}
            onCommit={(next) => setGoalMonthlyFocus(goal.id, year, month, next)}
            labels={copy.year.cellDialog}
          />
        </div>

        <footer className="flex shrink-0 justify-end border-t border-line-soft px-4 py-2.5">
          <button
            type="button"
            onClick={close}
            className={cn(
              "h-10 cursor-pointer rounded-full bg-blue px-5 text-[13.5px] font-medium text-white",
              "transition-opacity hover:opacity-90 sm:h-8 sm:px-4 sm:text-[13px]",
            )}
          >
            {copy.year.cellDialog.done}
          </button>
        </footer>
      </div>
    </div>
  );
}
