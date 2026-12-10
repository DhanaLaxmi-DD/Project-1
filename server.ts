import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const CATEGORIES = [
  "Electronics",
  "IDs & Cards",
  "Wallets & Bags",
  "Keys",
  "Books & Notes",
  "Accessories",
] as const;

interface ItemPayload {
  id: string;
  type: "lost" | "found";
  title: string;
  category: string;
  description: string;
  locationName: string;
  locationArea: string;
  occurredAt: string;
  imageUrl?: string;
  hiddenClue?: string;
  aiAttributes?: {
    colors?: string[];
    brandOrModel?: string;
    distinguishingMarks?: string;
  };
}

interface InlinePart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw Object.assign(
      new Error("Gemini API key is not configured in Settings > Secrets."),
      { statusCode: 500, code: "MISSING_API_KEY" }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function resolveImageToPart(imageUrl?: string): InlinePart | null {
  if (!imageUrl || typeof imageUrl !== "string") return null;

  const dataUrlMatch = imageUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    return {
      inlineData: {
        mimeType: dataUrlMatch[1],
        data: dataUrlMatch[2],
      },
    };
  }

  if (imageUrl.startsWith("/src/assets/images/")) {
    const safeFileName = path.basename(imageUrl);
    const resolved = path.resolve(process.cwd(), "src/assets/images", safeFileName);
    if (fs.existsSync(resolved)) {
      const ext = path.extname(safeFileName).toLowerCase();
      const mimeType =
        ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
      const data = fs.readFileSync(resolved).toString("base64");
      return {
        inlineData: {
          mimeType,
          data,
        },
      };
    }
  }

  return null;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: number }).status)
          : 0;
      const retryable = status === 429 || status === 503 || status === 500;
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function formatApiError(err: unknown): { status: number; message: string; code: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusCode =
    typeof err === "object" && err !== null && "statusCode" in err
      ? Number((err as { statusCode?: number }).statusCode)
      : typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: number }).status)
        : 500;

  if (rawMessage.includes("MISSING_API_KEY") || rawMessage.includes("Settings > Secrets")) {
    return {
      status: 500,
      message: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      code: "MISSING_API_KEY",
    };
  }
  if (statusCode === 403 || rawMessage.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message: "Gemini API permission denied. Please check your key in Settings > Secrets.",
      code: "PERMISSION_DENIED",
    };
  }
  if (statusCode === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "AI request quota reached briefly. Please try again in a few moments.",
      code: "RESOURCE_EXHAUSTED",
    };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMessage || "Unable to complete AI analysis right now.",
    code: "AI_ERROR",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. Analyze an uploaded item image and suggest structured fields
  app.post("/api/analyze-item", async (req: Request, res: Response) => {
    try {
      const { imageDataUrl, reportType } = req.body as {
        imageDataUrl?: string;
        reportType?: "lost" | "found";
      };

      const imagePart = resolveImageToPart(imageDataUrl);
      if (!imagePart) {
        res.status(400).json({ error: "Please provide a valid item image to analyze." });
        return;
      }

      const ai = getGeminiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: {
            parts: [
              imagePart,
              {
                text:
                  `You are helping a community member file a ${reportType === "found" ? "Found" : "Lost"} item post on a local Lost & Found bulletin board. ` +
                  `Inspect the photo carefully and return concise, accurate details so a potential match is easy to spot. ` +
                  `Choose category strictly from: ${CATEGORIES.join(", ")}.`,
              },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                suggestedTitle: {
                  type: Type.STRING,
                  description: "Short 3-6 word item title, e.g. 'Navy Canvas Commuter Backpack'.",
                },
                category: {
                  type: Type.STRING,
                  description: `One of: ${CATEGORIES.join(", ")}`,
                },
                colors: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "1 to 3 primary visible colors.",
                },
                brandOrModel: {
                  type: Type.STRING,
                  description: "Visible brand or model name, or 'Unbranded' if none visible.",
                },
                distinguishingMarks: {
                  type: Type.STRING,
                  description: "Notable pins, stickers, scratches, stitching, straps, or key fobs.",
                },
                suggestedDescription: {
                  type: Type.STRING,
                  description: "Friendly 1-2 sentence description highlighting identifying visual details.",
                },
              },
              required: [
                "suggestedTitle",
                "category",
                "colors",
                "brandOrModel",
                "distinguishingMarks",
                "suggestedDescription",
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? "{}").trim());
      if (!CATEGORIES.includes(parsed.category)) {
        parsed.category = "Accessories";
      }
      res.json(parsed);
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 2. Compare a target item against opposite-type candidates (multimodal + time + location)
  app.post("/api/find-matches", async (req: Request, res: Response) => {
    try {
      const { targetItem, candidateItems } = req.body as {
        targetItem?: ItemPayload;
        candidateItems?: ItemPayload[];
      };

      if (!targetItem || !Array.isArray(candidateItems) || candidateItems.length === 0) {
        res.json({ matches: [] });
        return;
      }

      const topCandidates = candidateItems.slice(0, 12);
      const ai = getGeminiClient();

      const parts: Array<InlinePart | { text: string }> = [];

      const targetImg = resolveImageToPart(targetItem.imageUrl);
      parts.push({
        text:
          `TARGET ${targetItem.type.toUpperCase()} ITEM:\n` +
          `ID: ${targetItem.id}\n` +
          `Title: ${targetItem.title}\n` +
          `Category: ${targetItem.category}\n` +
          `Description: ${targetItem.description}\n` +
          `Location: ${targetItem.locationName} (${targetItem.locationArea})\n` +
          `Occurred At: ${targetItem.occurredAt}\n` +
          (targetItem.aiAttributes
            ? `Visual Tags: ${JSON.stringify(targetItem.aiAttributes)}\n`
            : ""),
      });
      if (targetImg) {
        parts.push({ text: "Target Item Photo:" });
        parts.push(targetImg);
      }

      const targetTimeMs = Date.parse(targetItem.occurredAt);

      parts.push({ text: "\nCANDIDATE OPPOSITE-TYPE ITEMS TO EVALUATE:\n" });
      for (const candidate of topCandidates) {
        const candTimeMs = Date.parse(candidate.occurredAt);
        let timeDeltaNote = "Timestamp comparison unavailable";
        if (!Number.isNaN(targetTimeMs) && !Number.isNaN(candTimeMs)) {
          const diffHours = Math.round(((candTimeMs - targetTimeMs) / 3600000) * 10) / 10;
          if (Math.abs(diffHours) < 1) {
            timeDeltaNote = "Reported within 1 hour of target item";
          } else if (diffHours > 0) {
            timeDeltaNote = `Reported ${diffHours}h after target item`;
          } else {
            timeDeltaNote = `Reported ${Math.abs(diffHours)}h before target item`;
          }
        }

        parts.push({
          text:
            `---\nCandidate ID: ${candidate.id}\n` +
            `Type: ${candidate.type}\n` +
            `Title: ${candidate.title}\n` +
            `Category: ${candidate.category}\n` +
            `Description: ${candidate.description}\n` +
            `Location: ${candidate.locationName} (${candidate.locationArea})\n` +
            `Occurred At: ${candidate.occurredAt} (${timeDeltaNote})\n` +
            (candidate.aiAttributes
              ? `Visual Tags: ${JSON.stringify(candidate.aiAttributes)}\n`
              : ""),
        });
        const candImg = resolveImageToPart(candidate.imageUrl);
        if (candImg) {
          parts.push({ text: `Photo for Candidate ${candidate.id}:` });
          parts.push(candImg);
        }
      }

      parts.push({
        text:
          `\nCompare the target item against every candidate using visual features (if photos are attached), text descriptions, location proximity, and timestamp plausibility (note: a found item is typically found at or after the lost time). ` +
          `Return ONLY genuinely plausible matches with confidenceScore >= 55 (up to 3 best matches). If nothing is a realistic match, return an empty array. Keep explanations warm, concise, and plain-English.`,
      });

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matches: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      candidateId: { type: Type.STRING },
                      confidenceScore: { type: Type.INTEGER },
                      matchSummary: {
                        type: Type.STRING,
                        description: "1-2 clear sentences explaining why these items match.",
                      },
                      matchingSignals: {
                        type: Type.OBJECT,
                        properties: {
                          visual: { type: Type.STRING },
                          description: { type: Type.STRING },
                          location: { type: Type.STRING },
                          timing: { type: Type.STRING },
                        },
                        required: ["visual", "description", "location", "timing"],
                      },
                    },
                    required: [
                      "candidateId",
                      "confidenceScore",
                      "matchSummary",
                      "matchingSignals",
                    ],
                  },
                },
              },
              required: ["matches"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{"matches":[]}').trim()) as {
        matches?: Array<{
          candidateId: string;
          confidenceScore: number;
          matchSummary: string;
          matchingSignals: {
            visual: string;
            description: string;
            location: string;
            timing: string;
          };
        }>;
      };

      const validIds = new Set(topCandidates.map((c) => c.id));
      const cleanMatches = (parsed.matches || [])
        .filter((m) => validIds.has(m.candidateId) && m.confidenceScore >= 55)
        .sort((a, b) => b.confidenceScore - a.confidenceScore)
        .slice(0, 3);

      res.json({ matches: cleanMatches });
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 3. Generate ownership verification questions for a Found item / Match
  app.post("/api/verify/questions", async (req: Request, res: Response) => {
    try {
      const { item, pairedItem } = req.body as {
        item?: ItemPayload;
        pairedItem?: ItemPayload;
      };

      if (!item) {
        res.status(400).json({ error: "Item details are required to generate verification questions." });
        return;
      }

      const ai = getGeminiClient();
      const parts: Array<InlinePart | { text: string }> = [];

      const imgPart = resolveImageToPart(item.imageUrl);
      if (imgPart) {
        parts.push({ text: "Item photo:" });
        parts.push(imgPart);
      }

      parts.push({
        text:
          `Generate 3 concise, fair ownership verification questions for someone claiming this item.\n` +
          `Item Title: ${item.title}\n` +
          `Category: ${item.category}\n` +
          `Public Description: ${item.description}\n` +
          `Location: ${item.locationName} (${item.locationArea})\n` +
          `Timestamp: ${item.occurredAt}\n` +
          (item.hiddenClue
            ? `PRIVATE FINDER CLUE (DO NOT REVEAL THIS ANSWER IN THE QUESTION, ask about it indirectly!): ${item.hiddenClue}\n`
            : "") +
          (pairedItem
            ? `Potential paired report info: ${pairedItem.title} - ${pairedItem.description}\n`
            : "") +
          `\nRules:\n` +
          `- Never give away the answer or mention the private clue directly.\n` +
          `- Ask specific things a genuine owner would remember (contents inside, lockscreen/sticker details, exact spot lost, unique wear, or item inside a pocket).\n` +
          `- Keep each question short, friendly, and answerable in 1 sentence.`,
      });

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      question: { type: Type.STRING },
                      hint: { type: Type.STRING },
                    },
                    required: ["id", "question", "hint"],
                  },
                },
              },
              required: ["questions"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{"questions":[]}').trim());
      res.json({ questions: (parsed.questions || []).slice(0, 3) });
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 4. Evaluate claimant's ownership verification answers
  app.post("/api/verify/evaluate", async (req: Request, res: Response) => {
    try {
      const { item, pairedItem, questions, answers } = req.body as {
        item?: ItemPayload;
        pairedItem?: ItemPayload;
        questions?: Array<{ id: string; question: string }>;
        answers?: Record<string, string>;
      };

      if (!item || !Array.isArray(questions) || !answers) {
        res.status(400).json({ error: "Questions and answers are required for verification." });
        return;
      }

      const ai = getGeminiClient();
      const parts: Array<InlinePart | { text: string }> = [];

      const imgPart = resolveImageToPart(item.imageUrl);
      if (imgPart) {
        parts.push({ text: "Item photo:" });
        parts.push(imgPart);
      }

      const qaText = questions
        .map((q, idx) => `Q${idx + 1}: ${q.question}\nClaimant Answer: ${answers[q.id] || "(No answer)"}`)
        .join("\n\n");

      parts.push({
        text:
          `Evaluate whether the claimant is likely the rightful owner of this item.\n` +
          `Item Title: ${item.title}\n` +
          `Category: ${item.category}\n` +
          `Description: ${item.description}\n` +
          `Location: ${item.locationName} (${item.locationArea})\n` +
          `Timestamp: ${item.occurredAt}\n` +
          (item.hiddenClue ? `PRIVATE FINDER CLUE: ${item.hiddenClue}\n` : "") +
          (pairedItem
            ? `Paired Report: ${pairedItem.title} — ${pairedItem.description} at ${pairedItem.locationName}\n`
            : "") +
          `\nClaimant Responses:\n${qaText}\n\n` +
          `Guidelines:\n` +
          `- If a private finder clue exists, the claimant's answers should be consistent with it (allow reasonable phrasing differences, e.g. 'blue metro card' vs 'transit pass').\n` +
          `- Reject vague, contradictory, or completely blank answers.\n` +
          `- If verified is true, also suggest a practical safe public meetup tip tailored to ${item.locationName}.`,
      });

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                verified: { type: Type.BOOLEAN },
                confidence: { type: Type.INTEGER },
                feedback: {
                  type: Type.STRING,
                  description: "Warm, specific 1-2 sentence explanation of the verification result.",
                },
                safeMeetupSuggestion: {
                  type: Type.STRING,
                  description: "Recommended public desk or daytime meetup location near the venue.",
                },
              },
              required: ["verified", "confidence", "feedback", "safeMeetupSuggestion"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (err: unknown) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Lost & Found Detective running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
