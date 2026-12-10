import type {
  CommunityItem,
  ItemCategory,
  MatchSignals,
  ReportType,
  VerificationQuestion,
  VerificationResult,
} from "../types";

export interface AnalyzeItemResponse {
  suggestedTitle: string;
  category: ItemCategory;
  colors: string[];
  brandOrModel: string;
  distinguishingMarks: string;
  suggestedDescription: string;
}

export interface RawMatchCandidate {
  candidateId: string;
  confidenceScore: number;
  matchSummary: string;
  matchingSignals: MatchSignals;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export async function analyzeItemPhoto(
  imageDataUrl: string,
  reportType: ReportType
): Promise<AnalyzeItemResponse> {
  return postJson<AnalyzeItemResponse>("/api/analyze-item", {
    imageDataUrl,
    reportType,
  });
}

export async function findPotentialMatches(
  targetItem: CommunityItem,
  candidateItems: CommunityItem[]
): Promise<{ matches: RawMatchCandidate[] }> {
  return postJson<{ matches: RawMatchCandidate[] }>("/api/find-matches", {
    targetItem,
    candidateItems,
  });
}

export async function generateVerificationQuestions(
  item: CommunityItem,
  pairedItem?: CommunityItem
): Promise<{ questions: VerificationQuestion[] }> {
  return postJson<{ questions: VerificationQuestion[] }>("/api/verify/questions", {
    item,
    pairedItem,
  });
}

export async function evaluateVerificationAnswers(
  item: CommunityItem,
  questions: VerificationQuestion[],
  answers: Record<string, string>,
  pairedItem?: CommunityItem
): Promise<VerificationResult> {
  return postJson<VerificationResult>("/api/verify/evaluate", {
    item,
    pairedItem,
    questions,
    answers,
  });
}
