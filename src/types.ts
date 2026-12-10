export type ItemCategory =
  | "Electronics"
  | "IDs & Cards"
  | "Wallets & Bags"
  | "Keys"
  | "Books & Notes"
  | "Accessories";

export type ReportType = "lost" | "found";
export type ItemStatus = "open" | "matched" | "reunited";

export interface ItemAiAttributes {
  colors: string[];
  brandOrModel: string;
  distinguishingMarks: string;
}

export interface CommunityTip {
  id: string;
  authorName: string;
  message: string;
  createdAt: string;
}

export interface RecoveryHandoff {
  handoffCode: string;
  meetupWindow: string;
  pickupNote: string;
  safeMeetupSuggestion: string;
  confirmedAt: string;
}

export interface CommunityItem {
  id: string;
  type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  locationName: string;
  locationArea: string;
  occurredAt: string;
  imageUrl?: string;
  hiddenClue?: string;
  sampleOwnerAnswer?: string;
  aiAttributes?: ItemAiAttributes;
  status: ItemStatus;
  reporterName: string;
  contactHint: string;
  tips?: CommunityTip[];
  handoff?: RecoveryHandoff;
  isUserSubmitted?: boolean;
  isDemoSeed?: boolean;
  createdAt: string;
}

export interface MatchSignals {
  visual: string;
  description: string;
  location: string;
  timing: string;
}

export interface MatchAlert {
  id: string;
  lostItemId: string;
  foundItemId: string;
  confidenceScore: number;
  matchSummary: string;
  matchingSignals: MatchSignals;
  status: "unread" | "verifying" | "verified" | "dismissed";
  createdAt: string;
}

export interface VerificationQuestion {
  id: string;
  question: string;
  hint: string;
}

export interface VerificationResult {
  verified: boolean;
  confidence: number;
  feedback: string;
  safeMeetupSuggestion: string;
  handoffCode?: string;
}

export interface VenueFacility {
  locationName: string;
  deskName: string;
  hours: string;
  tip: string;
  accentHex: string;
}

export interface ColorOption {
  id: string;
  label: string;
  swatchHex: string;
  keywords: string[];
}

export const COLOR_OPTIONS: ColorOption[] = [
  {
    id: "navy-blue",
    label: "Navy / Blue",
    swatchHex: "#2563EB",
    keywords: ["navy", "blue", "cobalt", "indigo", "denim"],
  },
  {
    id: "brown-tan",
    label: "Brown / Tan",
    swatchHex: "#B45309",
    keywords: ["brown", "cognac", "tan", "leather", "camel", "amber", "brass"],
  },
  {
    id: "green-mint",
    label: "Green / Mint",
    swatchHex: "#0D9488",
    keywords: ["green", "mint", "sage", "emerald", "olive", "teal"],
  },
  {
    id: "red-coral",
    label: "Red / Coral",
    swatchHex: "#E11D48",
    keywords: ["red", "coral", "crimson", "burgundy", "maroon", "rose"],
  },
  {
    id: "black-gray",
    label: "Black / Gray",
    swatchHex: "#334155",
    keywords: ["black", "charcoal", "gray", "grey", "gunmetal", "dark"],
  },
  {
    id: "white-silver",
    label: "White / Silver",
    swatchHex: "#CBD5E1",
    keywords: ["white", "silver", "clear", "cream", "ivory"],
  },
];

export const ITEM_CATEGORIES: ItemCategory[] = [
  "Electronics",
  "IDs & Cards",
  "Wallets & Bags",
  "Keys",
  "Books & Notes",
  "Accessories",
];

export const COMMUNITY_LOCATIONS: string[] = [
  "University Union",
  "Central Rail Station",
  "Oakridge Public Library",
  "Riverside Farmers Market",
  "Civic Arts Center",
  "Harbor Coffee Roasters",
  "Northgate Transit Hub",
];
