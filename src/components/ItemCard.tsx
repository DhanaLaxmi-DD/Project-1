import { CheckCircle2, Compass, MapPin, MessageSquare, Search, Sparkles } from "lucide-react";
import { COLOR_OPTIONS, type CommunityItem, type MatchAlert } from "../types";
import { formatRelativeTime } from "../utils/storage";
import { ItemVisual } from "./ItemVisual";

interface ItemCardProps {
  item: CommunityItem;
  matchAlert?: MatchAlert;
  onSelect: (item: CommunityItem) => void;
  onOpenMatch?: (alert: MatchAlert) => void;
}

function getSwatchHexForColorName(colorName: string): string | null {
  const lower = colorName.toLowerCase();
  const matched = COLOR_OPTIONS.find(
    (opt) =>
      lower === opt.label.toLowerCase() ||
      opt.keywords.some((kw) => lower.includes(kw))
  );
  return matched ? matched.swatchHex : null;
}

export function ItemCard({ item, matchAlert, onSelect, onOpenMatch }: ItemCardProps) {
  const isReunited = item.status === "reunited";
  const isLost = item.type === "lost";
  const tipCount = item.tips?.length ?? 0;

  const swatches = Array.from(
    new Set(
      (item.aiAttributes?.colors || [])
        .map(getSwatchHexForColorName)
        .filter((hex): hex is string => Boolean(hex))
    )
  ).slice(0, 3);

  return (
    <article
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[0_1px_3px_rgba(28,25,23,0.04)] transition-all duration-150 ease-out hover:-translate-y-0.5 hover:border-[#CFC6B4] hover:shadow-[0_8px_20px_rgba(28,25,23,0.06)]"
    >
      {/* Subtle muted top status strip */}
      <div
        className={`flex items-center justify-between gap-2 border-b border-[#EFEAE0] px-4 py-2 text-xs font-medium ${
          isReunited
            ? "bg-[#EFF5F0] text-[#2F5E41]"
            : isLost
              ? "bg-[#FBF6EC] text-[#9A5B13]"
              : "bg-[#EEF4F3] text-[#285E5A]"
        }`}
      >
        <div className="flex items-center gap-1.5">
          {isReunited ? (
            <span className="inline-flex items-center gap-1 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Reunited
            </span>
          ) : isLost ? (
            <span className="inline-flex items-center gap-1 font-semibold">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Lost
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Found
            </span>
          )}
          <span className="opacity-40" aria-hidden="true">
            ·
          </span>
          <span className="text-[#57534E]">{item.category}</span>
        </div>

        <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
          {formatRelativeTime(item.occurredAt)}
        </span>
      </div>

      <button
        type="button"
        onClick={() => onSelect(item)}
        className="flex flex-1 flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#3B5BDB]"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#EFEAE0]">
          <ItemVisual
            imageUrl={item.imageUrl}
            title={item.title}
            category={item.category}
            className="h-full w-full"
          />
        </div>

        <div className="flex flex-1 flex-col p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-display text-lg leading-snug font-bold tracking-tight text-[#1C1917] group-hover:text-[#3B5BDB]">
              {item.title}
            </h3>

            {swatches.length > 0 && (
              <div className="mt-1 flex shrink-0 items-center gap-1" aria-label="Item colors">
                {swatches.map((hex) => (
                  <span
                    key={hex}
                    className="h-2.5 w-2.5 rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            )}
          </div>

          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#57534E]">
            {item.description}
          </p>

          <div className="mt-auto pt-4">
            <div className="flex items-center justify-between gap-2 border-t border-[#F2EEE6] pt-3 text-xs text-[#57534E]">
              <div className="flex min-w-0 items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#78716C]" aria-hidden="true" />
                <span className="truncate font-medium text-[#1C1917]">{item.locationName}</span>
                {item.locationArea && (
                  <>
                    <span className="text-[#D6CCB2]" aria-hidden="true">
                      /
                    </span>
                    <span className="truncate text-[#78716C]">{item.locationArea}</span>
                  </>
                )}
              </div>

              {tipCount > 0 && (
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[#57534E] tabular-nums">
                  <MessageSquare className="h-3 w-3" aria-hidden="true" />
                  {tipCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </button>

      {matchAlert && !isReunited && matchAlert.status !== "dismissed" && onOpenMatch && (
        <div className="border-t border-[#F2E2E2] bg-[#FDF6F6] px-5 py-2.5">
          <button
            type="button"
            onClick={() => onOpenMatch(matchAlert)}
            className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-[#9F1239] transition-colors hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#3B5BDB]"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Match spotted
            </span>
            <span className="font-mono shrink-0 tabular-nums">
              {matchAlert.confidenceScore}% match →
            </span>
          </button>
        </div>
      )}
    </article>
  );
}
