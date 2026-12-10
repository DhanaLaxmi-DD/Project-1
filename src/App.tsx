import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ItemCard } from "./components/ItemCard";
import { ItemDetailModal } from "./components/ItemDetailModal";
import { MatchAlertsDrawer } from "./components/MatchAlertsDrawer";
import { ReportModal } from "./components/ReportModal";
import { VENUE_FACILITIES } from "./data/facilities";
import { HERO_HUB_IMAGE } from "./data/seedItems";
import { findPotentialMatches } from "./services/detectiveApi";
import {
  COLOR_OPTIONS,
  ITEM_CATEGORIES,
  type CommunityItem,
  type CommunityTip,
  type MatchAlert,
  type RecoveryHandoff,
  type ReportType,
} from "./types";
import {
  loadCommunityItems,
  loadMatchAlerts,
  resetDemoBoard,
  saveCommunityItems,
  saveMatchAlerts,
} from "./utils/storage";

type BoardTab = "all" | "lost" | "found" | "reunited" | "mine";
type SortOrder = "newest" | "matches" | "oldest";

export default function App() {
  const [items, setItems] = useState<CommunityItem[]>(() => loadCommunityItems());
  const [alerts, setAlerts] = useState<MatchAlert[]>(() => loadMatchAlerts());

  // Filter, sort & navigation state
  const [activeTab, setActiveTab] = useState<BoardTab>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedLocation, setSelectedLocation] = useState<string>("ALL");
  const [selectedColorId, setSelectedColorId] = useState<string>("ALL");
  const [photosOnly, setPhotosOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  // Modals & drawers
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportInitialType, setReportInitialType] = useState<ReportType>("lost");
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [openVerifyImmediately, setOpenVerifyImmediately] = useState(false);

  // Quiet background matching state
  const [isScanning, setIsScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    saveCommunityItems(items);
  }, [items]);

  useEffect(() => {
    saveMatchAlerts(alerts);
  }, [alerts]);

  const itemsById = useMemo(() => {
    const map = new Map<string, CommunityItem>();
    items.forEach((it) => map.set(it.id, it));
    return map;
  }, [items]);

  const activeAlerts = useMemo(
    () =>
      alerts.filter((a) => {
        if (a.status === "dismissed") return false;
        const lost = itemsById.get(a.lostItemId);
        const found = itemsById.get(a.foundItemId);
        return Boolean(lost && found && lost.status !== "reunited" && found.status !== "reunited");
      }),
    [alerts, itemsById]
  );

  const alertByItemId = useMemo(() => {
    const map = new Map<string, MatchAlert>();
    for (const alert of activeAlerts) {
      if (!map.has(alert.lostItemId)) map.set(alert.lostItemId, alert);
      if (!map.has(alert.foundItemId)) map.set(alert.foundItemId, alert);
    }
    return map;
  }, [activeAlerts]);

  const availableLocations = useMemo(() => {
    const set = new Set(items.map((i) => i.locationName));
    return Array.from(set).sort();
  }, [items]);

  const foundCountByLocation = useMemo(() => {
    const countsMap = new Map<string, number>();
    for (const item of items) {
      if (item.type === "found" && item.status !== "reunited") {
        countsMap.set(item.locationName, (countsMap.get(item.locationName) || 0) + 1);
      }
    }
    return countsMap;
  }, [items]);

  const counts = useMemo(() => {
    const lost = items.filter((i) => i.type === "lost" && i.status !== "reunited").length;
    const found = items.filter((i) => i.type === "found" && i.status !== "reunited").length;
    const reunited = items.filter((i) => i.status === "reunited").length;
    const mine = items.filter((i) => i.isUserSubmitted).length;
    return { lost, found, reunited, mine, activeMatches: activeAlerts.length };
  }, [items, activeAlerts.length]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const colorOption = COLOR_OPTIONS.find((c) => c.id === selectedColorId);

    const list = items.filter((item) => {
      if (activeTab === "lost" && (item.type !== "lost" || item.status === "reunited")) {
        return false;
      }
      if (activeTab === "found" && (item.type !== "found" || item.status === "reunited")) {
        return false;
      }
      if (activeTab === "reunited" && item.status !== "reunited") {
        return false;
      }
      if (activeTab === "mine" && !item.isUserSubmitted) {
        return false;
      }
      if (selectedCategory !== "ALL" && item.category !== selectedCategory) {
        return false;
      }
      if (selectedLocation !== "ALL" && item.locationName !== selectedLocation) {
        return false;
      }
      if (photosOnly && !item.imageUrl) {
        return false;
      }
      if (colorOption) {
        const colorText = [
          ...(item.aiAttributes?.colors || []),
          item.title,
          item.description,
        ]
          .join(" ")
          .toLowerCase();
        const matchesColor =
          colorText.includes(colorOption.label.toLowerCase()) ||
          colorOption.keywords.some((kw) => colorText.includes(kw));
        if (!matchesColor) return false;
      }
      if (q) {
        const haystack = [
          item.title,
          item.description,
          item.locationName,
          item.locationArea,
          item.category,
          item.aiAttributes?.brandOrModel || "",
          item.aiAttributes?.distinguishingMarks || "",
          ...(item.aiAttributes?.colors || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === "matches") {
        const aScore = alertByItemId.get(a.id)?.confidenceScore ?? -1;
        const bScore = alertByItemId.get(b.id)?.confidenceScore ?? -1;
        if (bScore !== aScore) return bScore - aScore;
      }
      const aTime = Date.parse(a.occurredAt) || Date.parse(a.createdAt) || 0;
      const bTime = Date.parse(b.occurredAt) || Date.parse(b.createdAt) || 0;
      return sortOrder === "oldest" ? aTime - bTime : bTime - aTime;
    });
  }, [
    items,
    activeTab,
    selectedCategory,
    selectedLocation,
    selectedColorId,
    photosOnly,
    searchQuery,
    sortOrder,
    alertByItemId,
  ]);

  const hasActiveFilters =
    activeTab !== "all" ||
    selectedCategory !== "ALL" ||
    selectedLocation !== "ALL" ||
    selectedColorId !== "ALL" ||
    photosOnly ||
    searchQuery.trim().length > 0;

  const selectedItem = selectedItemId ? itemsById.get(selectedItemId) || null : null;
  const selectedItemMatch = selectedItem ? alertByItemId.get(selectedItem.id) : undefined;
  const selectedPairedItem = selectedItemMatch
    ? itemsById.get(
        selectedItemMatch.lostItemId === selectedItem?.id
          ? selectedItemMatch.foundItemId
          : selectedItemMatch.lostItemId
      )
    : undefined;

  async function runBackgroundMatchForItem(
    targetItem: CommunityItem,
    pool: CommunityItem[]
  ) {
    const oppositeType = targetItem.type === "lost" ? "found" : "lost";
    const candidates = pool.filter(
      (c) => c.type === oppositeType && c.status !== "reunited" && c.id !== targetItem.id
    );

    if (candidates.length === 0) return 0;

    setIsScanning(true);
    setScanError(null);
    try {
      const { matches } = await findPotentialMatches(targetItem, candidates);
      if (!matches || matches.length === 0) {
        return 0;
      }

      const newlyCreated: MatchAlert[] = [];
      const matchedIds = new Set<string>();

      setAlerts((prev) => {
        const existingPairs = new Set(
          prev.map((a) => `${a.lostItemId}::${a.foundItemId}`)
        );
        const additions: MatchAlert[] = [];
        for (const m of matches) {
          const lostId = targetItem.type === "lost" ? targetItem.id : m.candidateId;
          const foundId = targetItem.type === "found" ? targetItem.id : m.candidateId;
          const pairKey = `${lostId}::${foundId}`;
          if (!existingPairs.has(pairKey)) {
            existingPairs.add(pairKey);
            matchedIds.add(lostId);
            matchedIds.add(foundId);
            const alert: MatchAlert = {
              id: `match-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              lostItemId: lostId,
              foundItemId: foundId,
              confidenceScore: m.confidenceScore,
              matchSummary: m.matchSummary,
              matchingSignals: m.matchingSignals,
              status: "unread",
              createdAt: new Date().toISOString(),
            };
            additions.push(alert);
            newlyCreated.push(alert);
          }
        }
        return [...additions, ...prev];
      });

      if (matchedIds.size > 0) {
        setItems((prev) =>
          prev.map((it) =>
            matchedIds.has(it.id) && it.status === "open"
              ? { ...it, status: "matched" }
              : it
          )
        );
      }

      return newlyCreated.length;
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : "Could not complete match scan.");
      return 0;
    } finally {
      setIsScanning(false);
    }
  }

  const handleAddItem = async (newItem: CommunityItem) => {
    const updatedList = [newItem, ...items];
    setItems(updatedList);
    setActiveTab(newItem.type);
    setScanNotice("Posted to the board. Scanning for matches quietly in the background…");

    const foundCount = await runBackgroundMatchForItem(newItem, updatedList);
    if (foundCount > 0) {
      setScanNotice(
        `Match spotted! We found ${foundCount} likely ${
          foundCount === 1 ? "match" : "matches"
        } on the board.`
      );
    } else {
      setScanNotice(
        "Pinned to the board. We'll alert you right here if a matching item turns up."
      );
    }
  };

  const handleScanOpenReports = async () => {
    const openLost = items.filter((i) => i.type === "lost" && i.status !== "reunited");
    const openFound = items.filter((i) => i.type === "found" && i.status !== "reunited");
    if (openLost.length === 0 || openFound.length === 0) return;

    setIsScanning(true);
    setScanError(null);
    let totalNew = 0;

    try {
      for (const lostItem of openLost.slice(0, 4)) {
        const added = await runBackgroundMatchForItem(lostItem, items);
        totalNew += added;
      }
      setScanNotice(
        totalNew > 0
          ? `Scan complete: ${totalNew} new potential ${totalNew === 1 ? "match" : "matches"} found.`
          : "Scan complete: all open listings are up to date."
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleMarkReunited = (
    itemId: string,
    pairedItemId?: string,
    handoff?: RecoveryHandoff
  ) => {
    const targetIds = new Set([itemId]);
    if (pairedItemId) targetIds.add(pairedItemId);

    setItems((prev) =>
      prev.map((it) =>
        targetIds.has(it.id)
          ? { ...it, status: "reunited", handoff: handoff ?? it.handoff }
          : it
      )
    );
    setAlerts((prev) =>
      prev.map((a) =>
        targetIds.has(a.lostItemId) || targetIds.has(a.foundItemId)
          ? { ...a, status: "verified" }
          : a
      )
    );
    setScanNotice(
      handoff
        ? `Pickup confirmed (${handoff.handoffCode}) and marked as reunited.`
        : "Item marked as reunited and moved to the recovery archive."
    );
  };

  const handleAddTip = (itemId: string, tip: CommunityTip) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId ? { ...it, tips: [...(it.tips || []), tip] } : it
      )
    );
  };

  const handleDeleteItem = (itemId: string) => {
    setItems((prev) => prev.filter((it) => it.id !== itemId));
    setAlerts((prev) =>
      prev.filter((a) => a.lostItemId !== itemId && a.foundItemId !== itemId)
    );
  };

  const handleDismissAlert = (alertId: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, status: "dismissed" } : a))
    );
  };

  const handleStartVerificationFromAlert = (alert: MatchAlert) => {
    setAlertsDrawerOpen(false);
    setSelectedItemId(alert.foundItemId);
    setOpenVerifyImmediately(true);
  };

  const handleOpenReport = (type: ReportType) => {
    setReportInitialType(type);
    setReportModalOpen(true);
  };

  const handleJumpToVenueFoundItems = (locationName: string) => {
    setActiveTab("found");
    setSelectedLocation(locationName);
    setSelectedCategory("ALL");
    setSelectedColorId("ALL");
    const boardEl = document.getElementById("board");
    boardEl?.scrollIntoView({ behavior: "smooth" });
  };

  const handleClearFilters = () => {
    setActiveTab("all");
    setSelectedCategory("ALL");
    setSelectedLocation("ALL");
    setSelectedColorId("ALL");
    setPhotosOnly(false);
    setSearchQuery("");
  };

  const handleResetDemo = () => {
    const fresh = resetDemoBoard();
    setItems(fresh.items);
    setAlerts(fresh.alerts);
    handleClearFilters();
    setSortOrder("newest");
    setScanError(null);
    setScanNotice("Community board restored to initial demo listings.");
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#1C1917]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E6E0D4] bg-[#FAF8F4]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1220px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B5BDB]"
          >
            Lost &amp; Found Detective
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-[#57534E] md:flex"
          >
            <a
              href="#board"
              onClick={() => setActiveTab("all")}
              className="transition-colors hover:text-[#1C1917] hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
            >
              Community Board
            </a>
            <button
              type="button"
              onClick={() => setAlertsDrawerOpen(true)}
              className="transition-colors hover:text-[#1C1917] hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
            >
              Match Alerts{counts.activeMatches > 0 ? ` (${counts.activeMatches})` : ""}
            </button>
            <a
              href="#facilities"
              className="transition-colors hover:text-[#1C1917] hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
            >
              Pickup Desks
            </a>
            <a
              href="#board"
              onClick={() => setActiveTab("reunited")}
              className="transition-colors hover:text-[#1C1917] hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
            >
              Reunited
            </a>
          </nav>

          {/* Zone 3: 1 primary CTA action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => handleOpenReport("lost")}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1C1917] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#292524] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Report an Item
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Clean Modern Editorial Hero Section */}
        <section className="mx-auto max-w-[1220px] px-6 pt-10 pb-10 lg:pt-12 lg:pb-12">
          <div className="grid items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-6 lg:py-2">
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#57534E]">
                  Campus, Transit &amp; Neighborhood Lost-Item Hub
                </p>
                <h1 className="headline-balance mt-3 font-display text-[clamp(2.25rem,3.9vw,3.45rem)] leading-[1.06] font-extrabold tracking-tight text-[#1C1917]">
                  Drop the panic.{" "}
                  <span className="text-[#3B5BDB]">Find your stuff.</span>
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-[#57534E]">
                  Snap a quick pic or drop what happened—whether you left your earbuds in the
                  library, keys at a coffee shop, or wallet on the train. Quiet background photo
                  matching connects lost and found posts and checks ownership before handoff.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleOpenReport("lost")}
                    className="min-h-[44px] rounded-xl bg-[#3B5BDB] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#2F4AC0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap"
                  >
                    I Lost Something
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenReport("found")}
                    className="min-h-[44px] rounded-xl border border-[#D4CEC2] bg-[#EEF4F1] px-5 py-2.5 text-sm font-semibold text-[#234E46] transition-colors hover:bg-[#E2EDE8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#234E46] whitespace-nowrap"
                  >
                    I Found Something
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertsDrawerOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E6E0D4] bg-white px-4 py-2.5 text-sm font-semibold text-[#9F1239] transition-colors hover:bg-[#FDF6F6] whitespace-nowrap md:hidden"
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    Alerts ({counts.activeMatches})
                  </button>
                </div>
              </div>

              {/* Clean unboxed summary strip */}
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#E6E0D4] pt-5 text-sm text-[#57534E]">
                <span>
                  <strong className="font-mono font-semibold text-[#9A5B13] tabular-nums">
                    {counts.lost}
                  </strong>{" "}
                  lost
                </span>
                <span className="text-[#D6CFC2]" aria-hidden="true">
                  ·
                </span>
                <span>
                  <strong className="font-mono font-semibold text-[#285E5A] tabular-nums">
                    {counts.found}
                  </strong>{" "}
                  found
                </span>
                <span className="text-[#D6CFC2]" aria-hidden="true">
                  ·
                </span>
                <span>
                  <strong className="font-mono font-semibold text-[#9F1239] tabular-nums">
                    {counts.activeMatches}
                  </strong>{" "}
                  matches ready
                </span>
                <span className="text-[#D6CFC2]" aria-hidden="true">
                  ·
                </span>
                <span>
                  <strong className="font-mono font-semibold text-[#2F5E41] tabular-nums">
                    {counts.reunited}
                  </strong>{" "}
                  reunited
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-64 overflow-hidden rounded-2xl border border-[#E6E0D4] bg-[#F2EEE6] shadow-[0_2px_12px_rgba(28,25,23,0.05)] sm:h-80 lg:h-full lg:min-h-[340px]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_HUB_IMAGE}
                    alt="Warm sunlit neighborhood welcome desk and community lost and found bulletin board"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-[#57534E]">
                    Community Lost &amp; Found Bulletin Hub
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-5 text-white">
                  <p className="text-xs font-medium text-white/95">
                    No sign-up needed · AI photo matching · 7 staffed local desks
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Subtle Quiet Match Alert & Scan Feedback Strip */}
        {(counts.activeMatches > 0 || isScanning || scanNotice || scanError) && (
          <section className="mx-auto max-w-[1220px] px-6 pb-7" aria-live="polite">
            <div
              className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-3.5 ${
                isScanning
                  ? "border-[#D6E0F5] bg-[#F2F5FC] text-[#1E3A8A]"
                  : scanError
                    ? "border-[#F2D6DC] bg-[#FDF4F5] text-[#9F1239]"
                    : scanNotice
                      ? "border-[#D2E3D8] bg-[#F1F7F3] text-[#1E4631]"
                      : "border-[#F0DCDC] bg-[#FDF6F6] text-[#881337]"
              }`}
            >
              <div className="flex items-center gap-3 text-sm">
                {isScanning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    <span className="font-medium">
                      Checking photos, colors, locations, and times for matches…
                    </span>
                  </>
                ) : scanError ? (
                  <span className="font-medium">{scanError}</span>
                ) : scanNotice ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="font-medium">{scanNotice}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span className="font-medium">
                      {counts.activeMatches} potential{" "}
                      {counts.activeMatches === 1 ? "match" : "matches"} spotted on the board.
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3">
                {scanNotice && !isScanning && (
                  <button
                    type="button"
                    onClick={() => setScanNotice(null)}
                    className="text-xs font-medium opacity-80 hover:opacity-100"
                  >
                    Dismiss
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAlertsDrawerOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E0D4] bg-white px-4 py-1.5 text-xs font-semibold text-[#1C1917] shadow-2xs transition-colors hover:bg-[#FAF8F4] whitespace-nowrap"
                >
                  Review Matches ({counts.activeMatches})
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Quiet Graph-Paper Community Bulletin Board Grid */}
        <section
          id="board"
          className="bulletin-graph-bg border-y border-[#E6E0D4] py-10 lg:py-12"
        >
          <div className="mx-auto max-w-[1220px] px-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                  The Live Board
                </h2>
                <p className="mt-1 text-sm text-[#57534E]">
                  Tap any card to inspect details, drop a sighting tip, or verify &amp; claim.
                </p>
              </div>

              {/* Clean Segmented Status Tabs */}
              <div
                role="tablist"
                aria-label="Filter items by post type"
                className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E6E0D4] bg-[#EFECE4] p-1 self-start"
              >
                {(
                  [
                    { id: "all", label: "All Posts" },
                    { id: "lost", label: "Lost" },
                    { id: "found", label: "Found" },
                    { id: "reunited", label: "Reunited" },
                    ...(counts.mine > 0
                      ? ([{ id: "mine", label: `My Posts (${counts.mine})` }] as const)
                      : []),
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeTab === tab.id
                        ? "bg-white text-[#1C1917] shadow-xs"
                        : "text-[#57534E] hover:text-[#1C1917]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search, Category, Location & Sort Toolbar */}
            <div className="mt-6 grid gap-3 sm:grid-cols-12">
              <div className="relative sm:col-span-5">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search lost and found posts"
                  placeholder="Search item, color, brand, or detail…"
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD6C8] bg-white pr-4 pl-10 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#3B5BDB] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <select
                  aria-label="Filter by category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD6C8] bg-white px-3 text-sm text-[#1C1917] focus:border-[#3B5BDB] focus:outline-none"
                >
                  <option value="ALL">All Categories</option>
                  {ITEM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative sm:col-span-3">
                <MapPin
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                  aria-hidden="true"
                />
                <select
                  aria-label="Filter by community location"
                  value={selectedLocation}
                  onChange={(e) => setSelectedLocation(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD6C8] bg-white pr-3.5 pl-9 text-sm text-[#1C1917] focus:border-[#3B5BDB] focus:outline-none"
                >
                  <option value="ALL">All Locations</option>
                  {availableLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative sm:col-span-2">
                <ArrowUpDown
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                  aria-hidden="true"
                />
                <select
                  aria-label="Sort posts"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD6C8] bg-white pr-3 pl-9 text-sm text-[#1C1917] focus:border-[#3B5BDB] focus:outline-none"
                >
                  <option value="newest">Newest First</option>
                  <option value="matches">Matches First</option>
                  <option value="oldest">Oldest First</option>
                </select>
              </div>
            </div>

            {/* Subtle Color Swatch Filter & Photos-Only Toggle */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by item color">
                <button
                  type="button"
                  onClick={() => setSelectedColorId("ALL")}
                  className={`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedColorId === "ALL"
                      ? "border-[#3B5BDB] bg-[#EEF2FB] font-semibold text-[#2B44A8]"
                      : "border-[#DDD6C8] bg-white text-[#57534E] hover:bg-[#FAF8F4]"
                  }`}
                >
                  All Colors
                </button>
                {COLOR_OPTIONS.map((col) => {
                  const active = selectedColorId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setSelectedColorId(active ? "ALL" : col.id)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? "border-[#3B5BDB] bg-[#EEF2FB] font-semibold text-[#2B44A8]"
                          : "border-[#DDD6C8] bg-white text-[#57534E] hover:bg-[#FAF8F4]"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: col.swatchHex }}
                        aria-hidden="true"
                      />
                      {col.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                aria-pressed={photosOnly}
                onClick={() => setPhotosOnly((prev) => !prev)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  photosOnly
                    ? "border-[#2D6A4F] bg-[#EDF4F0] font-semibold text-[#234E46]"
                    : "border-[#DDD6C8] bg-white text-[#57534E] hover:bg-[#FAF8F4]"
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                With Photos Only
              </button>
            </div>

            {/* Result Counter & Quick Clear */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
              <span className="font-mono tabular-nums">
                Showing {filteredItems.length} of {items.length}{" "}
                {items.length === 1 ? "post" : "posts"}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="font-semibold text-[#3B5BDB] hover:underline"
                >
                  Clear active filters
                </button>
              )}
            </div>

            {/* Cards Grid or Empty State */}
            {filteredItems.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#E6E0D4] bg-white p-10 text-center">
                <p className="font-display text-lg font-bold text-[#1C1917]">
                  Nothing matches those filters yet
                </p>
                <p className="mt-1 text-sm text-[#57534E]">
                  Try clearing your color or location filters to see everything on the board.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="min-h-[40px] rounded-lg border border-[#DDD6C8] bg-[#FAF8F4] px-4 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#EFECE4]"
                  >
                    Clear Filters
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenReport("lost")}
                    className="min-h-[40px] rounded-lg bg-[#3B5BDB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F4AC0]"
                  >
                    Post a New Report
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredItems.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    matchAlert={alertByItemId.get(item.id)}
                    onSelect={(chosen) => {
                      setOpenVerifyImmediately(false);
                      setSelectedItemId(chosen.id);
                    }}
                    onOpenMatch={handleStartVerificationFromAlert}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Local Pickup Desks & Drop-Off Facilities Directory */}
        <section id="facilities" className="mx-auto max-w-[1220px] px-6 py-12 lg:py-16">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#57534E]">
                Community Facilities &amp; Safe Handoff Spots
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                Local Pickup Desks &amp; Drop-Off Spots
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Found items wait safely at staffed spots around town. Check hours or jump straight
                to what’s waiting at any venue.
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {VENUE_FACILITIES.map((facility) => {
              const heldCount = foundCountByLocation.get(facility.locationName) || 0;
              return (
                <article
                  key={facility.locationName}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[0_1px_3px_rgba(28,25,23,0.03)]"
                >
                  <div
                    className="flex items-center justify-between gap-2 border-b border-[#EFEAE0] px-5 py-3"
                    style={{ backgroundColor: facility.accentHex }}
                  >
                    <h3 className="font-display text-sm font-bold text-[#1C1917]">
                      {facility.locationName}
                    </h3>
                    <span className="font-mono shrink-0 text-xs font-semibold text-[#44403C] tabular-nums">
                      {heldCount} held
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917]">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#57534E]" aria-hidden="true" />
                      {facility.deskName}
                    </p>

                    <p className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-[#57534E] tabular-nums">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[#78716C]" aria-hidden="true" />
                      {facility.hours}
                    </p>

                    <p className="mt-3 text-xs leading-relaxed text-[#57534E]">{facility.tip}</p>

                    <div className="mt-auto pt-4">
                      <button
                        type="button"
                        onClick={() => handleJumpToVenueFoundItems(facility.locationName)}
                        className="text-xs font-semibold text-[#3B5BDB] hover:underline"
                      >
                        Browse found items here →
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}

            {/* Subtle Warm Linen Safe Recovery Checklist Card */}
            <article className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-[#F2EEE6] p-6 sm:col-span-2 lg:col-span-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <ShieldCheck className="h-4 w-4 text-[#285E5A]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold">
                  Helpful Recovery &amp; Safety Tools
                </h3>
              </div>
              <div className="mt-4 grid gap-4 text-xs leading-relaxed text-[#44403C] sm:grid-cols-3">
                <div className="rounded-xl border border-[#E6E0D4] bg-white p-4">
                  <p className="font-semibold text-[#1C1917]">01. Printable Lost Flyers</p>
                  <p className="mt-1 text-[#57534E]">
                    Open any Lost post to print a clean flyer or copy a share-ready note for group
                    chats.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6E0D4] bg-white p-4">
                  <p className="font-semibold text-[#1C1917]">02. Staffed Desk Handoffs</p>
                  <p className="mt-1 text-[#57534E]">
                    Meet at a staffed booth during open hours and show your verification handoff
                    code.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6E0D4] bg-white p-4">
                  <p className="font-semibold text-[#1C1917]">03. Neighbor Sightings</p>
                  <p className="mt-1 text-[#57534E]">
                    Spotted something nearby without grabbing it? Drop a quick sighting tip right on
                    the card.
                  </p>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Quiet Editorial How It Works Band */}
        <section
          id="how-it-works"
          className="border-t border-[#E6E0D4] bg-[#F2EEE6]/70 py-12 lg:py-16"
        >
          <div className="mx-auto max-w-[1220px] px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                How the Detective Connects Belongings
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Fast on the surface, smart underneath—no awkward spreadsheets or endless scrolling.
              </p>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-[#E6E0D4] bg-white p-6">
                <p className="font-mono text-xs font-semibold text-[#3B5BDB]">01.</p>
                <h3 className="mt-2 font-display text-lg font-bold text-[#1C1917]">
                  Snap a Pic &amp; Tag Colors
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                  Upload a photo or try a sample—brand, colors, and details autofill automatically
                  while finder clues stay locked away.
                </p>
              </div>

              <div className="rounded-2xl border border-[#E6E0D4] bg-white p-6">
                <p className="font-mono text-xs font-semibold text-[#285E5A]">02.</p>
                <h3 className="mt-2 font-display text-lg font-bold text-[#1C1917]">
                  Quiet Background Matching
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                  Every new post gets compared across visuals, descriptions, venues, and timestamps
                  to surface simple match alerts.
                </p>
              </div>

              <div className="rounded-2xl border border-[#E6E0D4] bg-white p-6">
                <p className="font-mono text-xs font-semibold text-[#9A5B13]">03.</p>
                <h3 className="mt-2 font-display text-lg font-bold text-[#1C1917]">
                  Verify &amp; Pick Up Safe
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                  Answer 2–3 quick questions only the real owner would know to unlock your handoff
                  code and pickup window.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E6E0D4] bg-white">
        <div className="mx-auto flex max-w-[1220px] flex-col items-start justify-between gap-4 px-6 py-6 text-xs text-[#57534E] sm:flex-row sm:items-center">
          <div>
            <span className="font-display text-sm font-bold text-[#1C1917]">
              Lost &amp; Found Detective
            </span>
            <span className="mx-2 text-[#D6CFC2]">·</span>
            <span>Saved locally in your browser for instant guest access</span>
          </div>

          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 font-medium text-[#57534E] hover:text-[#1C1917]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Demo Board
          </button>
        </div>
      </footer>

      {/* Interactive Modals & Drawers */}
      <ReportModal
        isOpen={reportModalOpen}
        initialType={reportInitialType}
        onClose={() => setReportModalOpen(false)}
        onSubmit={handleAddItem}
      />

      <MatchAlertsDrawer
        isOpen={alertsDrawerOpen}
        alerts={alerts}
        itemsById={itemsById}
        isScanning={isScanning}
        scanError={scanError}
        onClose={() => setAlertsDrawerOpen(false)}
        onScanAll={handleScanOpenReports}
        onStartVerification={handleStartVerificationFromAlert}
        onDismissAlert={handleDismissAlert}
      />

      <ItemDetailModal
        item={selectedItem}
        pairedItem={selectedPairedItem}
        matchAlert={selectedItemMatch}
        initialOpenVerify={openVerifyImmediately}
        onClose={() => {
          setSelectedItemId(null);
          setOpenVerifyImmediately(false);
        }}
        onMarkReunited={handleMarkReunited}
        onDismissMatch={handleDismissAlert}
        onDeleteItem={handleDeleteItem}
        onAddTip={handleAddTip}
        onScanItem={async (target) => {
          const foundCount = await runBackgroundMatchForItem(target, items);
          setScanNotice(
            foundCount > 0
              ? `Found ${foundCount} new potential ${
                  foundCount === 1 ? "match" : "matches"
                } for "${target.title}".`
              : `No new matches spotted yet for "${target.title}".`
          );
        }}
      />
    </div>
  );
}
