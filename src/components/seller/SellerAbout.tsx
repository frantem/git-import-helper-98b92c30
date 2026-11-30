import { memo, useEffect, useRef, useState } from "react";
import type { HTMLAttributes, KeyboardEvent } from "react";
import { cdnImage } from "@/lib/imageCdn";
import { cleanSellerAbout } from "@/lib/apparelContent";
import { cn } from "@/lib/utils";

interface SellerAboutProps {
  name: string;
  aboutText?: string | null;
  photoUrl?: string | null;
  isApparel?: boolean;
}

const MAX_LINES = 3;

/** История бренда без служебной разметки Instagram и лишних карточек. */
export const SellerAbout = memo(function SellerAbout({
  name,
  aboutText,
  photoUrl,
  isApparel = false,
}: SellerAboutProps) {
  const cleanedAbout = cleanSellerAbout(aboutText);
  const hasAbout = !!cleanedAbout;
  const measureRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [cleanedAbout]);

  useEffect(() => {
    const el = measureRef.current;
    if (!el) return;

    const check = () => {
      if (!el.isConnected) return;
      const style = window.getComputedStyle(el);
      const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.625;
      if (!Number.isFinite(lineHeight) || lineHeight <= 0) return;
      setClipped(el.scrollHeight > lineHeight * MAX_LINES + 2);
    };
    check();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [cleanedAbout]);

  if (!hasAbout) return null;

  const toggle = () => setExpanded((value) => !value);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggle();
    }
  };

  const interactive: HTMLAttributes<HTMLDivElement> = clipped
    ? { role: "button", tabIndex: 0, "aria-expanded": expanded, onClick: toggle, onKeyDown }
    : {};

  return (
    <section className={isApparel ? "" : "mb-6"}>
      <div
        {...interactive}
        className={cn(
          "text-left",
          isApparel ? "py-5" : "rounded-2xl bg-card",
          clipped && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          clipped && !isApparel && "transition-colors duration-200 hover:bg-accent/10 active:bg-accent/20",
        )}
      >
        <div className={cn("flex items-start gap-3", isApparel ? "px-0" : "p-4")}>
          {photoUrl && (
            <img
              src={cdnImage(photoUrl, "thumb")}
              alt={name}
              loading="lazy"
              decoding="async"
              className={cn("flex-shrink-0 rounded-full object-cover", isApparel ? "h-12 w-12" : "h-16 w-16")}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="relative">
              <p
                ref={measureRef}
                aria-hidden
                className="invisible pointer-events-none absolute inset-x-0 top-0 m-0 whitespace-pre-wrap text-[14px] leading-relaxed"
              >
                {cleanedAbout}
              </p>
              <p className={cn("whitespace-pre-wrap text-[14px] leading-relaxed text-foreground", clipped && !expanded && "line-clamp-3")}>
                {cleanedAbout}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
