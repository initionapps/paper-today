"use client";

/**
 * The two marks a monthly focus action can carry, in one place:
 *
 *   heart  `important` — the Pareto mark (rose)
 *   crown  `completed` — done (gold)
 *
 * Independent: an action can be either, both, or neither, and neither mark
 * ever reorders the list. The editor (`FocusEditor`), the annual matrix's
 * cards and the Project screen's legacy list all draw them through this file,
 * so the colours and the "which surface wins" rule live once.
 *
 * Completion is never a strikethrough or a fade: a finished action is still
 * something the month was about, and the crown is meant to read as a small
 * win, not as an item crossed out of the way.
 */
import { Crown, Heart } from "lucide-react";

import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import type { FocusItem } from "@/lib/types";

/**
 * The card / row surface for an action's marks. Completed wins the surface
 * when both are set — "done" is the state of the whole card, while the heart
 * stays visible beside the crown, so importance is never lost from view.
 * `null` means unmarked: the caller keeps its own neutral surface (a white
 * card in the matrix, a transparent row in the editor).
 *
 * Both pairs are opaque tokens, not opacity modifiers, so they read the same
 * on the white cells and on the current month's blue-tinted column.
 */
export function focusMarkSurface(item: Pick<FocusItem, "important" | "completed">): string | null {
  if (item.completed) return "border-gold-line bg-gold-soft";
  if (item.important) return "border-rose-line bg-rose-soft";
  return null;
}

/**
 * The marks as small inline glyphs at the start of an action's text —
 * read-only, for the matrix cards and the legacy list. Heart first, then
 * crown, the same order as the editor's toggles.
 *
 * `decorative`: in the matrix the cell's screen-reader label already names
 * both marks, so the glyphs are hidden from it; elsewhere they are labelled.
 */
export function FocusMarkIcons({
  item,
  size = 10,
  decorative = false,
}: {
  item: Pick<FocusItem, "important" | "completed">;
  size?: number;
  decorative?: boolean;
}) {
  const a11y = (label: string) =>
    decorative ? ({ "aria-hidden": true } as const) : ({ role: "img", "aria-label": label } as const);
  return (
    <>
      {item.important && (
        <Heart
          {...a11y(copy.a11y.focusImportant)}
          size={size}
          strokeWidth={0}
          className="me-1 inline-block fill-current align-[-1px] text-rose"
        />
      )}
      {item.completed && (
        <Crown
          {...a11y(copy.a11y.focusCompleted)}
          size={size + 1}
          strokeWidth={1.6}
          className="me-1 inline-block fill-gold align-[-1.5px] text-gold-deep"
        />
      )}
    </>
  );
}

/**
 * The crown toggle — `ImportantHeart`'s sibling, same rules so the two sit
 * side by side as a pair: a 20px box (grown by `tap-target`), always visible
 * when set, and otherwise a hollow outline revealed with the row on hover or
 * keyboard focus, and always on touch.
 *
 * Set: a gold-filled crown with a `gold-deep` outline. Plain `gold` alone is
 * ~2.6:1 on white — fine as a fill, too faint as the shape's only edge.
 */
export function CompletedCrown({
  completed,
  text,
  onToggle,
  className,
}: {
  completed: boolean;
  /** The action's text, for the accessible name. */
  text: string;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={completed}
      aria-label={copy.a11y.toggleFocusCompleted(text, completed)}
      onClick={onToggle}
      className={cn(
        "tap-target flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md outline-none",
        "transition-[opacity,transform,color] duration-150 active:scale-90",
        "focus-visible:ring-2 focus-visible:ring-blue/45 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
        completed
          ? "text-gold-deep hover:text-gold-deep/80"
          : "text-text-3/70 opacity-0 hover:text-gold-deep focus-visible:opacity-100 no-hover:opacity-100",
        className,
      )}
    >
      <Crown size={14} strokeWidth={1.7} className={completed ? "fill-gold" : undefined} />
    </button>
  );
}
