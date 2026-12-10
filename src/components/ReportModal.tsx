import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Lock, Sparkles, Upload, X } from "lucide-react";
import { analyzeItemPhoto } from "../services/detectiveApi";
import {
  COLOR_OPTIONS,
  COMMUNITY_LOCATIONS,
  ITEM_CATEGORIES,
  type CommunityItem,
  type ItemAiAttributes,
  type ItemCategory,
  type ReportType,
} from "../types";
import { compressImageToDataUrl, getDefaultLocalDateTimeInput } from "../utils/storage";

interface ReportModalProps {
  isOpen: boolean;
  initialType?: ReportType;
  onClose: () => void;
  onSubmit: (item: CommunityItem) => void;
}

const SAMPLE_PHOTOS = [
  {
    label: "Leather Wallet",
    url: "/src/assets/images/item_leather_wallet_1796910612890.jpg",
  },
  {
    label: "Brass Keys",
    url: "/src/assets/images/item_brass_keys_1796910613659.jpg",
  },
  {
    label: "Sage Bottle",
    url: "/src/assets/images/item_insulated_bottle_1796910613322.jpg",
  },
];

export function ReportModal({
  isOpen,
  initialType = "lost",
  onClose,
  onSubmit,
}: ReportModalProps) {
  const [reportType, setReportType] = useState<ReportType>(initialType);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Accessories");
  const [description, setDescription] = useState("");
  const [locationPreset, setLocationPreset] = useState(COMMUNITY_LOCATIONS[0]);
  const [customLocation, setCustomLocation] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [occurredAt, setOccurredAt] = useState(getDefaultLocalDateTimeInput());
  const [reporterName, setReporterName] = useState("");
  const [contactHint, setContactHint] = useState("");
  const [hiddenClue, setHiddenClue] = useState("");
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [aiAttributes, setAiAttributes] = useState<ItemAiAttributes | undefined>(undefined);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiFilledNotice, setAiFilledNotice] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setReportType(initialType);
      setOccurredAt(getDefaultLocalDateTimeInput());
      setFormError(null);
      setAiError(null);
    }
  }, [isOpen, initialType]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const runPhotoAnalysis = async (dataUrl: string, currentType: ReportType) => {
    setIsAnalyzing(true);
    setAiError(null);
    setAiFilledNotice(false);
    try {
      const result = await analyzeItemPhoto(dataUrl, currentType);
      setTitle(result.suggestedTitle || "");
      setCategory(result.category || "Accessories");
      setDescription(result.suggestedDescription || "");
      setAiAttributes({
        colors: result.colors || [],
        brandOrModel: result.brandOrModel || "",
        distinguishingMarks: result.distinguishingMarks || "",
      });
      setSelectedColors(result.colors || []);
      setAiFilledNotice(true);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : "Could not analyze this photo.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
      await runPhotoAnalysis(compressed, reportType);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : "Unable to read the chosen image.");
    }
  };

  const handleSamplePhoto = async (sampleUrl: string) => {
    setFormError(null);
    setImageUrl(sampleUrl);
    await runPhotoAnalysis(sampleUrl, reportType);
  };

  const resetForm = () => {
    setTitle("");
    setCategory("Accessories");
    setDescription("");
    setLocationPreset(COMMUNITY_LOCATIONS[0]);
    setCustomLocation("");
    setLocationArea("");
    setOccurredAt(getDefaultLocalDateTimeInput());
    setReporterName("");
    setContactHint("");
    setHiddenClue("");
    setImageUrl(undefined);
    setAiAttributes(undefined);
    setSelectedColors([]);
    setAiError(null);
    setAiFilledNotice(false);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedLocation =
      locationPreset === "CUSTOM" ? customLocation.trim() : locationPreset;

    if (!title.trim()) {
      setFormError("Please add a short item title so others can recognize it.");
      return;
    }
    if (!description.trim()) {
      setFormError("Please describe the item or any identifying details.");
      return;
    }
    if (!resolvedLocation) {
      setFormError("Please enter the venue or neighborhood where this happened.");
      return;
    }

    const newItem: CommunityItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: reportType,
      title: title.trim(),
      category,
      description: description.trim(),
      locationName: resolvedLocation,
      locationArea: locationArea.trim() || "Main Area",
      occurredAt,
      imageUrl,
      hiddenClue: reportType === "found" && hiddenClue.trim() ? hiddenClue.trim() : undefined,
      aiAttributes:
        selectedColors.length > 0 || aiAttributes
          ? {
              colors:
                selectedColors.length > 0
                  ? selectedColors
                  : aiAttributes?.colors || [],
              brandOrModel: aiAttributes?.brandOrModel || "",
              distinguishingMarks: aiAttributes?.distinguishingMarks || "",
            }
          : undefined,
      status: "open",
      reporterName: reporterName.trim() || "Community Guest",
      contactHint:
        contactHint.trim() ||
        (reportType === "found"
          ? "Available for verified pickup at the venue desk"
          : "Reachable via community handoff card"),
      isUserSubmitted: true,
      createdAt: new Date().toISOString(),
    };

    onSubmit(newItem);
    resetForm();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6E0D4] bg-[#FAF8F4] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/95 px-6 py-4 backdrop-blur-xs">
          <div>
            <h2
              id="report-modal-title"
              className="font-display text-xl font-bold tracking-tight text-[#1C1917]"
            >
              Post to the Community Board
            </h2>
            <p className="text-xs text-[#57534E]">
              Background matching starts automatically as soon as you post.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E] transition-colors hover:bg-[#EFECE4] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* Segmented report type selector */}
          <div>
            <span className="mb-2 block text-xs font-semibold text-[#57534E]">
              What are you reporting?
            </span>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E6E0D4] bg-[#EFECE4] p-1">
              <button
                type="button"
                onClick={() => setReportType("lost")}
                className={`min-h-[42px] rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  reportType === "lost"
                    ? "bg-white text-[#9A5B13] shadow-xs"
                    : "text-[#57534E] hover:text-[#1C1917]"
                }`}
              >
                I Lost Something
              </button>
              <button
                type="button"
                onClick={() => setReportType("found")}
                className={`min-h-[42px] rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  reportType === "found"
                    ? "bg-white text-[#285E5A] shadow-xs"
                    : "text-[#57534E] hover:text-[#1C1917]"
                }`}
              >
                I Found Something
              </button>
            </div>
          </div>

          {/* Photo upload + Gemini Vision autofill */}
          <div className="rounded-xl border border-[#E5DEC9] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#1C1917]">
                  Item Photo <span className="font-normal text-[#78716C]">(optional, helps visual matching)</span>
                </p>
                <p className="text-xs text-[#57534E]">
                  Upload a snapshot to auto-fill title, category, and identifying marks.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                {imageUrl && (
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => runPhotoAnalysis(imageUrl, reportType)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8D0C0] bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#EFECE4] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#3B5BDB]" />
                    Re-scan Photo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#3B5BDB] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#324EC2] whitespace-nowrap"
                >
                  {imageUrl ? <Camera className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
                  {imageUrl ? "Change Photo" : "Upload Photo"}
                </button>
              </div>
            </div>

            {!imageUrl && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#F3EFE6] pt-3 text-xs text-[#57534E]">
                <span>No photo handy? Try a sample:</span>
                {SAMPLE_PHOTOS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => handleSamplePhoto(sample.url)}
                    className="font-semibold text-[#3B5BDB] underline-offset-2 hover:underline disabled:opacity-50"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            )}

            {imageUrl && (
              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-lg border border-[#E5DEC9] sm:w-44">
                  <img
                    src={imageUrl}
                    alt="Uploaded preview"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl(undefined);
                      setAiFilledNotice(false);
                    }}
                    aria-label="Remove uploaded photo"
                    className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-[#1C1917]/75 text-white hover:bg-[#1C1917]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex-1 text-xs">
                  {isAnalyzing ? (
                    <div className="flex items-center gap-2 rounded-lg bg-[#EEF1FA] p-3 text-[#3B5BDB]">
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                      <span>Scanning photo for category, colors, and distinctive details…</span>
                    </div>
                  ) : aiError ? (
                    <div className="rounded-lg border border-[#E6C7CE] bg-[#FDF6F6] p-3 text-[#9F1239]">
                      <p className="font-semibold">Photo scan unavailable</p>
                      <p className="mt-0.5">{aiError} You can still fill in the details below manually.</p>
                    </div>
                  ) : aiFilledNotice && aiAttributes ? (
                    <div className="space-y-1 rounded-lg bg-[#EFF5F0] p-3 text-[#2F5E41]">
                      <p className="font-semibold">Details suggested from your photo (feel free to edit):</p>
                      <p>
                        Colors: {aiAttributes.colors.join(", ") || "—"} · Brand:{" "}
                        {aiAttributes.brandOrModel || "Unbranded"}
                      </p>
                      {aiAttributes.distinguishingMarks && (
                        <p>Marks: {aiAttributes.distinguishingMarks}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[#57534E]">Photo attached and ready for visual matching.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Title & Category */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="item-title" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                Item Title *
              </label>
              <input
                id="item-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Navy Canvas Backpack with Mountain Pin"
                className="min-h-[42px] w-full rounded-lg border border-[#D6CCB2] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="item-category" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                Category *
              </label>
              <select
                id="item-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="min-h-[42px] w-full rounded-lg border border-[#D6CCB2] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#2563EB] focus:outline-none"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="item-desc" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
              Description &amp; Visual Details *
            </label>
            <textarea
              id="item-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Color, brand, stickers, scratches, or where it was last seen…"
              className="w-full rounded-lg border border-[#D6CCB2] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {/* Primary Color Swatch Picker */}
          <div>
            <span className="mb-2 block text-xs font-semibold text-[#1C1917]">
              Primary Colors <span className="font-normal text-[#78716C]">(helps color search)</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((opt) => {
                const isSelected = selectedColors.some((c) =>
                  opt.keywords.some((kw) => c.toLowerCase().includes(kw)) ||
                  c.toLowerCase() === opt.label.toLowerCase()
                );
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedColors((prev) =>
                        isSelected
                          ? prev.filter(
                              (c) =>
                                !opt.keywords.some((kw) => c.toLowerCase().includes(kw)) &&
                                c.toLowerCase() !== opt.label.toLowerCase()
                            )
                          : [...prev, opt.label]
                      );
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isSelected
                        ? "border-[#3B5BDB] bg-[#EEF1FA] text-[#3B5BDB]"
                        : "border-[#D8D0C0] bg-white text-[#57534E] hover:bg-[#EFECE4]"
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: opt.swatchHex }}
                      aria-hidden="true"
                    />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Location & Timestamp */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="item-location" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                Venue / Hub *
              </label>
              <select
                id="item-location"
                value={locationPreset}
                onChange={(e) => setLocationPreset(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#D6CCB2] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#2563EB] focus:outline-none"
              >
                {COMMUNITY_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
                <option value="CUSTOM">Other community location…</option>
              </select>
            </div>

            <div>
              <label htmlFor="item-area" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                Specific Spot
              </label>
              <input
                id="item-area"
                type="text"
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="e.g., 2nd floor tables, Gate B"
                className="min-h-[42px] w-full rounded-lg border border-[#D6CCB2] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="item-time" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                Date &amp; Time *
              </label>
              <input
                id="item-time"
                type="datetime-local"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#D6CCB2] bg-white px-3 py-2 font-mono text-xs text-[#1C1917] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {locationPreset === "CUSTOM" && (
            <div>
              <label htmlFor="custom-location" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                Custom Venue or Neighborhood Name *
              </label>
              <input
                id="custom-location"
                type="text"
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
                placeholder="e.g., Maplewood Community Pool or 4th Street Bus Stop"
                className="min-h-[42px] w-full rounded-lg border border-[#D6CCB2] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          )}

          {/* Private Finder Verification Clue (Found reports only) */}
          {reportType === "found" && (
            <div className="rounded-xl border border-[#C7DDD9] bg-[#EEF4F3]/70 p-4">
              <label
                htmlFor="hidden-clue"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#285E5A]"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Private Verification Clue (recommended, kept hidden from board)
              </label>
              <p className="mt-0.5 text-xs text-[#285E5A]/85">
                Share one detail only the true owner would know (e.g. a name on a card, lockscreen wallpaper, or pocket contents).
              </p>
              <input
                id="hidden-clue"
                type="text"
                value={hiddenClue}
                onChange={(e) => setHiddenClue(e.target.value)}
                placeholder="e.g., Blue metro card inside front pocket, name 'Alex Rivera'"
                className="mt-2 min-h-[42px] w-full rounded-lg border border-[#C7DDD9] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#285E5A] focus:outline-none"
              />
            </div>
          )}

          {/* Reporter & Handoff Note */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reporter-name" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                Your Name (optional)
              </label>
              <input
                id="reporter-name"
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Community Guest"
                className="min-h-[42px] w-full rounded-lg border border-[#D6CCB2] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="contact-hint" className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                Pickup Desk or Contact Note
              </label>
              <input
                id="contact-hint"
                type="text"
                value={contactHint}
                onChange={(e) => setContactHint(e.target.value)}
                placeholder={
                  reportType === "found"
                    ? "e.g., Left at the library front desk"
                    : "e.g., First name or email for verified matches"
                }
                className="min-h-[42px] w-full rounded-lg border border-[#D6CCB2] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {formError && (
            <p className="rounded-lg border border-[#E6C7CE] bg-[#FDF6F6] px-3.5 py-2.5 text-xs font-medium text-[#9F1239]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#E6E0D4] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg px-4 py-2 text-sm font-medium text-[#57534E] hover:bg-[#EFECE4] hover:text-[#1C1917]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] rounded-lg bg-[#3B5BDB] px-6 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#324EC2] whitespace-nowrap"
            >
              {reportType === "lost" ? "Post Lost Report" : "Post Found Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
