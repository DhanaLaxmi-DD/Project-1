import { useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  evaluateVerificationAnswers,
  generateVerificationQuestions,
} from "../services/detectiveApi";
import type {
  CommunityItem,
  CommunityTip,
  MatchAlert,
  RecoveryHandoff,
  VerificationQuestion,
  VerificationResult,
} from "../types";
import { formatReadableDateTime, formatRelativeTime } from "../utils/storage";
import { ItemVisual } from "./ItemVisual";

interface ItemDetailModalProps {
  item: CommunityItem | null;
  pairedItem?: CommunityItem;
  matchAlert?: MatchAlert;
  initialOpenVerify?: boolean;
  onClose: () => void;
  onMarkReunited: (itemId: string, pairedItemId?: string, handoff?: RecoveryHandoff) => void;
  onDismissMatch?: (alertId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onAddTip: (itemId: string, tip: CommunityTip) => void;
  onScanItem: (item: CommunityItem) => Promise<void>;
}

const MEETUP_WINDOWS = [
  "Today afternoon (12:00 – 5:00 PM)",
  "Tomorrow morning (9:00 AM – 12:00 PM)",
  "Anytime at venue lost & found desk",
];

export function ItemDetailModal({
  item,
  pairedItem,
  matchAlert,
  initialOpenVerify = false,
  onClose,
  onMarkReunited,
  onDismissMatch,
  onDeleteItem,
  onAddTip,
  onScanItem,
}: ItemDetailModalProps) {
  const [verifyOpen, setVerifyOpen] = useState(initialOpenVerify);
  const [questions, setQuestions] = useState<VerificationQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [isScanningSingle, setIsScanningSingle] = useState(false);

  // Recovery handoff coordination state
  const [meetupWindow, setMeetupWindow] = useState(MEETUP_WINDOWS[0]);
  const [pickupNote, setPickupNote] = useState("");

  // Community sighting note state
  const [tipAuthor, setTipAuthor] = useState("");
  const [tipMessage, setTipMessage] = useState("");

  // Share & printable flyer tools
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [flyerOpen, setFlyerOpen] = useState(false);

  const verificationTarget =
    item && item.type === "lost" && pairedItem ? pairedItem : item;

  useEffect(() => {
    setVerifyOpen(initialOpenVerify);
    setQuestions([]);
    setAnswers({});
    setVerifyError(null);
    setResult(null);
    setMeetupWindow(MEETUP_WINDOWS[0]);
    setPickupNote("");
    setTipMessage("");
    setCopiedSummary(false);
    setFlyerOpen(false);
  }, [item?.id, initialOpenVerify]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [item, onClose]);

  useEffect(() => {
    if (verifyOpen && verificationTarget && questions.length === 0 && !loadingQuestions) {
      void loadQuestions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verifyOpen, verificationTarget?.id]);

  if (!item) return null;

  async function loadQuestions() {
    if (!verificationTarget) return;
    setLoadingQuestions(true);
    setVerifyError(null);
    try {
      const data = await generateVerificationQuestions(
        verificationTarget,
        verificationTarget.id === item?.id ? pairedItem : item ?? undefined
      );
      setQuestions(data.questions || []);
    } catch (err: unknown) {
      setVerifyError(
        err instanceof Error ? err.message : "Could not load verification questions."
      );
    } finally {
      setLoadingQuestions(false);
    }
  }

  async function handleVerifySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!verificationTarget) return;
    setEvaluating(true);
    setVerifyError(null);
    try {
      const evaluation = await evaluateVerificationAnswers(
        verificationTarget,
        questions,
        answers,
        verificationTarget.id === item?.id ? pairedItem : item ?? undefined
      );
      const handoffCode = evaluation.verified
        ? `LFD-${Math.floor(100 + Math.random() * 900)}`
        : undefined;
      setResult({ ...evaluation, handoffCode });
    } catch (err: unknown) {
      setVerifyError(
        err instanceof Error ? err.message : "Unable to verify your answers right now."
      );
    } finally {
      setEvaluating(false);
    }
  }

  const handleUseSampleAnswers = () => {
    if (!verificationTarget?.sampleOwnerAnswer || questions.length === 0) return;
    const filled: Record<string, string> = {};
    questions.forEach((q, index) => {
      filled[q.id] =
        index === 0
          ? verificationTarget.sampleOwnerAnswer || ""
          : `I remember it from ${verificationTarget.locationName} around ${formatReadableDateTime(verificationTarget.occurredAt)}.`;
    });
    setAnswers(filled);
  };

  const handleManualScan = async () => {
    setIsScanningSingle(true);
    try {
      await onScanItem(item);
    } finally {
      setIsScanningSingle(false);
    }
  };

  const handleTipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tipMessage.trim()) return;
    const tip: CommunityTip = {
      id: `tip-${Date.now()}`,
      authorName: tipAuthor.trim() || "Neighbor",
      message: tipMessage.trim(),
      createdAt: new Date().toISOString(),
    };
    onAddTip(item.id, tip);
    setTipMessage("");
  };

  const handleConfirmReunion = () => {
    if (!result?.verified || !result.handoffCode) {
      onMarkReunited(item.id, pairedItem?.id);
      onClose();
      return;
    }
    const handoff: RecoveryHandoff = {
      handoffCode: result.handoffCode,
      meetupWindow,
      pickupNote: pickupNote.trim() || "Will bring photo ID / handoff code.",
      safeMeetupSuggestion: result.safeMeetupSuggestion,
      confirmedAt: new Date().toISOString(),
    };
    onMarkReunited(item.id, pairedItem?.id, handoff);
    onClose();
  };

  const handleCopySummary = async () => {
    if (!item) return;
    const text =
      `${item.type === "lost" ? "LOST" : "FOUND"}: ${item.title}\n` +
      `Category: ${item.category}\n` +
      `Location: ${item.locationName}${item.locationArea ? ` (${item.locationArea})` : ""}\n` +
      `Time: ${formatReadableDateTime(item.occurredAt)}\n` +
      `Details: ${item.description}\n` +
      `Contact: ${item.contactHint}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  const isReunited = item.status === "reunited";
  const canVerifyClaim =
    !isReunited && (item.type === "found" || Boolean(pairedItem));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E6E0D4] bg-[#FAF8F4] shadow-2xl">
        {/* Header */}
        <div
          className={`sticky top-0 z-10 flex items-center justify-between border-b border-[#E6E0D4] px-6 py-4 ${
            isReunited
              ? "bg-[#EFF5F0] text-[#2F5E41]"
              : item.type === "lost"
                ? "bg-[#FBF6EC] text-[#9A5B13]"
                : "bg-[#EEF4F3] text-[#285E5A]"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            {isReunited ? (
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4" />
                Reunited
              </span>
            ) : item.type === "lost" ? (
              <span className="inline-flex items-center gap-1">
                <Search className="h-4 w-4" />
                Lost Report
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Compass className="h-4 w-4" />
                Found Item
              </span>
            )}
            <span className="opacity-40">·</span>
            <span className="text-[#57534E]">{item.category}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFE9D8] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Top split: Photo + Details */}
          <div className="grid gap-6 md:grid-cols-5">
            <div className="md:col-span-2">
              <div className="aspect-[4/3] overflow-hidden rounded-xl border border-[#E5DEC9] bg-white">
                <ItemVisual
                  imageUrl={item.imageUrl}
                  title={item.title}
                  category={item.category}
                  className="h-full w-full"
                />
              </div>
            </div>

            <div className="flex flex-col md:col-span-3">
              <h2
                id="detail-modal-title"
                className="font-display text-2xl leading-tight font-bold tracking-tight text-[#1C1917]"
              >
                {item.title}
              </h2>

              <p className="mt-3 text-sm leading-relaxed text-[#44403C]">{item.description}</p>

              <dl className="mt-4 space-y-2 border-t border-[#E5DEC9] pt-4 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#78716C]" />
                  <div>
                    <dt className="sr-only">Location</dt>
                    <dd className="font-medium text-[#1C1917]">
                      {item.locationName}
                      {item.locationArea ? ` — ${item.locationArea}` : ""}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#78716C]" />
                  <div>
                    <dt className="sr-only">Timestamp</dt>
                    <dd className="font-mono text-[#57534E] tabular-nums">
                      {formatReadableDateTime(item.occurredAt)}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <UserCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#78716C]" />
                  <div>
                    <dt className="sr-only">Posted by</dt>
                    <dd className="text-[#57534E]">
                      Posted by <span className="font-medium text-[#1C1917]">{item.reporterName}</span>
                    </dd>
                  </div>
                </div>
              </dl>

              {item.aiAttributes && (
                <div className="mt-4 border-t border-[#E5DEC9] pt-3 text-xs text-[#57534E]">
                  <span className="font-semibold text-[#1C1917]">Observed features: </span>
                  {[
                    item.aiAttributes.colors?.join(", "),
                    item.aiAttributes.brandOrModel,
                    item.aiAttributes.distinguishingMarks,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              )}
            </div>
          </div>

          {/* Saved Reunion Receipt (for Reunited items) */}
          {isReunited && item.handoff && (
            <section className="rounded-xl border border-[#C7DDD9] bg-[#EFF5F0] p-4 text-xs text-[#2F5E41]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Verified Reunion Summary
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  Code: {item.handoff.handoffCode}
                </span>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <p>
                  <span className="font-semibold">Meetup window:</span> {item.handoff.meetupWindow}
                </p>
                <p>
                  <span className="font-semibold">Spot:</span> {item.handoff.safeMeetupSuggestion}
                </p>
              </div>
            </section>
          )}

          {/* Side-by-Side Potential Match Comparison Card */}
          {matchAlert && pairedItem && !isReunited && (
            <section className="overflow-hidden rounded-xl border border-[#E6C7CE] bg-[#FDF6F6]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6C7CE]/70 px-5 py-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9F1239]">
                  <Sparkles className="h-4 w-4" />
                  Potential Match Connected
                </span>
                <span className="font-mono text-xs font-semibold text-[#9F1239] tabular-nums">
                  {matchAlert.confidenceScore}% match confidence
                </span>
              </div>

              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-lg border border-[#E6E0D4] bg-white p-3">
                  <div className="h-16 w-20 shrink-0 overflow-hidden rounded-md border border-[#E6E0D4]">
                    <ItemVisual
                      imageUrl={pairedItem.imageUrl}
                      title={pairedItem.title}
                      category={pairedItem.category}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#57534E]">
                      {pairedItem.type === "found" ? "Paired Found Item" : "Paired Lost Report"}
                    </p>
                    <p className="truncate text-xs font-bold text-[#1C1917]">{pairedItem.title}</p>
                    <p className="mt-0.5 truncate text-[11px] text-[#57534E]">
                      {pairedItem.locationName}
                    </p>
                    <p className="font-mono text-[11px] text-[#78716C] tabular-nums">
                      {formatReadableDateTime(pairedItem.occurredAt)}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-[#44403C]">
                  <p className="font-medium text-[#1C1917]">{matchAlert.matchSummary}</p>
                  <p>
                    <span className="font-semibold text-[#1C1917]">Location &amp; timing:</span>{" "}
                    {matchAlert.matchingSignals.location} · {matchAlert.matchingSignals.timing}
                  </p>
                </div>
              </div>

              {onDismissMatch && (
                <div className="flex items-center justify-end gap-3 border-t border-[#E6C7CE]/60 bg-white/70 px-5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onDismissMatch(matchAlert.id)}
                    className="text-xs font-medium text-[#57534E] hover:text-[#1C1917]"
                  >
                    Not a Match
                  </button>
                  {!verifyOpen && (
                    <button
                      type="button"
                      onClick={() => setVerifyOpen(true)}
                      className="text-xs font-semibold text-[#9F1239] hover:underline"
                    >
                      Verify This Match →
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Action toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DEC9] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {item.isUserSubmitted && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteItem(item.id);
                    onClose();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#9F1239] hover:bg-[#FFF1F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Post
                </button>
              )}

              {!isReunited && (
                <button
                  type="button"
                  disabled={isScanningSingle}
                  onClick={handleManualScan}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8D0C0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#EFECE4] disabled:opacity-60 whitespace-nowrap"
                >
                  {isScanningSingle ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3B5BDB]" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#3B5BDB]" />
                  )}
                  {isScanningSingle ? "Scanning…" : "Scan for Matches"}
                </button>
              )}

              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8D0C0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#EFECE4] whitespace-nowrap"
              >
                {copiedSummary ? (
                  <Check className="h-3.5 w-3.5 text-[#2F5E41]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#57534E]" />
                )}
                {copiedSummary ? "Copied Summary" : "Copy Share Note"}
              </button>

              {!isReunited && item.type === "lost" && (
                <button
                  type="button"
                  onClick={() => setFlyerOpen((prev) => !prev)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8D0C0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#EFECE4] whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5 text-[#9A5B13]" />
                  {flyerOpen ? "Hide Flyer" : "Printable Flyer"}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canVerifyClaim && !verifyOpen && (
                <button
                  type="button"
                  onClick={() => setVerifyOpen(true)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#3B5BDB] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#324EC2] whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Verify Ownership &amp; Claim
                </button>
              )}

              {isReunited && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2F5E41]">
                  <CheckCircle2 className="h-4 w-4" />
                  Safely returned to owner
                </span>
              )}
            </div>
          </div>

          {/* Printable Lost-Item Bulletin Flyer */}
          {flyerOpen && !isReunited && item.type === "lost" && (
            <section className="rounded-xl border border-[#E6D7BA] bg-white p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-[#9A5B13]">
                  Ready to pin on a local notice board
                </p>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#9A5B13] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#7D490E]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Flyer
                </button>
              </div>

              <div
                id="printable-flyer"
                className="rounded-xl border-2 border-dashed border-[#D8D0C0] bg-[#FAF8F4] p-6"
              >
                <div className="border-b-2 border-[#1C1917] pb-3 text-center">
                  <p className="font-display text-2xl font-extrabold tracking-tight text-[#9A5B13]">
                    MISSING ITEM — PLEASE HELP FIND
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#57534E]">
                    Lost &amp; Found Detective Community Flyer
                  </p>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-5">
                  <div className="sm:col-span-2">
                    <div className="aspect-[4/3] overflow-hidden rounded-lg border border-[#E5DEC9] bg-white">
                      <ItemVisual
                        imageUrl={item.imageUrl}
                        title={item.title}
                        category={item.category}
                        className="h-full w-full"
                      />
                    </div>
                  </div>
                  <div className="space-y-2 text-sm text-[#1C1917] sm:col-span-3">
                    <h4 className="font-display text-xl font-bold">{item.title}</h4>
                    <p className="text-sm leading-relaxed text-[#44403C]">{item.description}</p>
                    <p className="text-xs">
                      <strong className="font-semibold">Last seen:</strong> {item.locationName}
                      {item.locationArea ? ` (${item.locationArea})` : ""}
                    </p>
                    <p className="font-mono text-xs tabular-nums">
                      <strong className="font-sans font-semibold">Date &amp; Time:</strong>{" "}
                      {formatReadableDateTime(item.occurredAt)}
                    </p>
                    <p className="text-xs">
                      <strong className="font-semibold">Return / Contact:</strong> {item.contactHint}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Interactive Ownership Verification & Coordinated Handoff Panel */}
          {verifyOpen && verificationTarget && !isReunited && (
            <section className="rounded-xl border border-[#D6CCB2] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE6] pb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#1C1917]">
                    Quick Ownership Check
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Answer these tailored questions for{" "}
                    <span className="font-semibold text-[#1C1917]">{verificationTarget.title}</span>{" "}
                    to unlock pickup details.
                  </p>
                </div>

                {verificationTarget.sampleOwnerAnswer && questions.length > 0 && !result?.verified && (
                  <button
                    type="button"
                    onClick={handleUseSampleAnswers}
                    className="text-xs font-semibold text-[#3B5BDB] underline-offset-2 hover:underline"
                  >
                    Fill sample owner answer
                  </button>
                )}
              </div>

              {loadingQuestions ? (
                <div className="flex items-center gap-2.5 py-6 text-sm text-[#57534E]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#3B5BDB]" />
                  <span>Preparing ownership verification questions…</span>
                </div>
              ) : verifyError ? (
                <div className="mt-4 rounded-lg border border-[#E6C7CE] bg-[#FDF6F6] p-4 text-xs text-[#9F1239]">
                  <p className="font-semibold">Unable to complete verification check</p>
                  <p className="mt-1">{verifyError}</p>
                  <button
                    type="button"
                    onClick={loadQuestions}
                    className="mt-3 rounded-md bg-white px-3 py-1.5 font-semibold text-[#9F1239] shadow-xs hover:bg-[#FAF8F4]"
                  >
                    Retry
                  </button>
                </div>
              ) : result?.verified ? (
                <div className="mt-4 space-y-4 rounded-xl border border-[#C7DDD9] bg-[#EFF5F0] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2F5E41]">
                      <CheckCircle2 className="h-5 w-5" />
                      Ownership Verified
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#285E5A] tabular-nums">
                      Handoff Code: {result.handoffCode}
                    </span>
                  </div>

                  <p className="text-sm text-[#2F5E41]">{result.feedback}</p>

                  <div className="grid gap-3 rounded-lg bg-white/85 p-3.5 text-xs text-[#1C1917] sm:grid-cols-2">
                    <div>
                      <p className="font-semibold text-[#57534E]">Pickup / Contact Note</p>
                      <p className="mt-0.5 font-medium">{verificationTarget.contactHint}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#57534E]">Suggested Safe Meetup</p>
                      <p className="mt-0.5 font-medium">{result.safeMeetupSuggestion}</p>
                    </div>
                  </div>

                  {/* Coordinated Recovery Schedule */}
                  <div className="grid gap-3 border-t border-[#C7DDD9] pt-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="meetup-window"
                        className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#2F5E41]"
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        Preferred Pickup Window
                      </label>
                      <select
                        id="meetup-window"
                        value={meetupWindow}
                        onChange={(e) => setMeetupWindow(e.target.value)}
                        className="min-h-[38px] w-full rounded-lg border border-[#C7DDD9] bg-white px-3 text-xs text-[#1C1917] focus:border-[#285E5A] focus:outline-none"
                      >
                        {MEETUP_WINDOWS.map((win) => (
                          <option key={win} value={win}>
                            {win}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="pickup-note"
                        className="mb-1 block text-xs font-semibold text-[#2F5E41]"
                      >
                        Note for Finder / Desk (optional)
                      </label>
                      <input
                        id="pickup-note"
                        type="text"
                        value={pickupNote}
                        onChange={(e) => setPickupNote(e.target.value)}
                        placeholder="e.g., Stopping by around 3 PM"
                        className="min-h-[38px] w-full rounded-lg border border-[#C7DDD9] bg-white px-3 text-xs text-[#1C1917] placeholder:text-[#78716C] focus:border-[#285E5A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleConfirmReunion}
                      className="min-h-[42px] rounded-lg bg-[#285E5A] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1F4A47] whitespace-nowrap"
                    >
                      Confirm Pickup &amp; Mark Reunited
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleVerifySubmit} className="mt-4 space-y-4">
                  {result && !result.verified && (
                    <div className="rounded-lg border border-[#E6D7BA] bg-[#FBF6EC] p-3.5 text-xs text-[#9A5B13]">
                      <p className="font-semibold">More detail needed ({result.confidence}% match)</p>
                      <p className="mt-1">{result.feedback}</p>
                    </div>
                  )}

                  {questions.map((q, index) => (
                    <div key={q.id}>
                      <label
                        htmlFor={`verify-q-${q.id}`}
                        className="block text-xs font-semibold text-[#1C1917]"
                      >
                        {index + 1}. {q.question}
                      </label>
                      {q.hint && (
                        <p className="mt-0.5 text-[11px] text-[#78716C]">{q.hint}</p>
                      )}
                      <input
                        id={`verify-q-${q.id}`}
                        type="text"
                        required
                        value={answers[q.id] || ""}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Type what you remember…"
                        className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#D8D0C0] bg-[#FAF8F4] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                      />
                    </div>
                  ))}

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setVerifyOpen(false)}
                      className="min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-medium text-[#57534E] hover:bg-[#EFECE4]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={evaluating || questions.length === 0}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#3B5BDB] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#324EC2] disabled:opacity-60 whitespace-nowrap"
                    >
                      {evaluating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {evaluating ? "Checking details…" : "Submit Verification"}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Community Sighting & Location Notes */}
          <section className="border-t border-[#E5DEC9] pt-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#1C1917]">
                <MessageSquarePlus className="h-4 w-4 text-[#57534E]" aria-hidden="true" />
                Community Sightings &amp; Notes
              </h3>
              <span className="font-mono text-xs text-[#78716C] tabular-nums">
                {item.tips?.length || 0} {(item.tips?.length || 0) === 1 ? "note" : "notes"}
              </span>
            </div>

            {item.tips && item.tips.length > 0 && (
              <ul className="mt-3 space-y-2">
                {item.tips.map((tip) => (
                  <li
                    key={tip.id}
                    className="rounded-lg border border-[#EFE9D8] bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1C1917]">{tip.authorName}</span>
                      <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                        {formatRelativeTime(tip.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[#44403C]">{tip.message}</p>
                  </li>
                ))}
              </ul>
            )}

            {!isReunited && (
              <form onSubmit={handleTipSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={tipAuthor}
                  onChange={(e) => setTipAuthor(e.target.value)}
                  aria-label="Your name for sighting note"
                  placeholder="Your name (optional)"
                  className="min-h-[38px] rounded-lg border border-[#D6CCB2] bg-white px-3 text-xs text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#2563EB] focus:outline-none sm:w-36"
                />
                <input
                  type="text"
                  value={tipMessage}
                  onChange={(e) => setTipMessage(e.target.value)}
                  aria-label="Share a helpful sighting or desk tip"
                  placeholder="Spotted near a desk or bench? Leave a quick tip…"
                  className="min-h-[38px] flex-1 rounded-lg border border-[#D6CCB2] bg-white px-3 text-xs text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!tipMessage.trim()}
                  className="min-h-[38px] rounded-lg border border-[#D6CCB2] bg-white px-4 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#F3EFE6] disabled:opacity-50 whitespace-nowrap"
                >
                  Add Note
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
