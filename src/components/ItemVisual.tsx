import { useState } from "react";
import {
  BookOpen,
  Briefcase,
  CreditCard,
  Headphones,
  KeyRound,
  Sparkles,
} from "lucide-react";
import type { ItemCategory } from "../types";

interface ItemVisualProps {
  imageUrl?: string;
  title: string;
  category: ItemCategory;
  className?: string;
}

function getCategoryGlyph(category: ItemCategory) {
  switch (category) {
    case "Electronics":
      return Headphones;
    case "IDs & Cards":
      return CreditCard;
    case "Wallets & Bags":
      return Briefcase;
    case "Keys":
      return KeyRound;
    case "Books & Notes":
      return BookOpen;
    default:
      return Sparkles;
  }
}

function getCategorySurface(category: ItemCategory): string {
  switch (category) {
    case "Electronics":
      return "from-[#EEF2F7] to-[#E5ECF4] text-[#334E68]";
    case "IDs & Cards":
      return "from-[#F7F3E8] to-[#EFE8D6] text-[#6B532C]";
    case "Wallets & Bags":
      return "from-[#F5EFEA] to-[#ECE2DA] text-[#5C4638]";
    case "Keys":
      return "from-[#EFF1F3] to-[#E3E7EB] text-[#3E4C59]";
    case "Books & Notes":
      return "from-[#EDF4F0] to-[#E1ECE5] text-[#2F5241]";
    default:
      return "from-[#F6EEF0] to-[#EDE1E5] text-[#6B3B48]";
  }
}

export function ItemVisual({ imageUrl, title, category, className = "" }: ItemVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#F2EEE6] ${className}`}>
        <img
          src={imageUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  const Icon = getCategoryGlyph(category);
  const surface = getCategorySurface(category);

  return (
    <div
      className={`relative flex flex-col items-center justify-center bg-gradient-to-br ${surface} p-6 ${className}`}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-black/8 bg-white/85 shadow-xs">
        <Icon className="h-7 w-7 stroke-[1.75]" aria-hidden="true" />
      </div>
      <span className="mt-3 max-w-[18ch] truncate text-xs font-medium text-[#57534E]">
        {category}
      </span>
    </div>
  );
}
