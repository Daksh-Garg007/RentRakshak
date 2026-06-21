import { callGemini, classifyGeminiFailure } from "./_geminiClient.js";
import { runRuleEngine } from "./lib/ruleEngine.js";
import { enforceRateLimit } from "./lib/rateLimiter.js";
import { applyCors, validateImage } from "./lib/validation.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return; // handled OPTIONS preflight

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Use POST" });
  }

  if (enforceRateLimit(req, res)) return;

  const { image } = req.body || {};
  const imageCheck = validateImage(image);
  if (!imageCheck.valid) {
    return res.status(400).json({ error: imageCheck.error });
  }

  // Gemini only EXTRACTS facts — it does not decide fairness or do legal math.
  const prompt = `You are reading a rental agreement image. Extract ONLY the following facts. Do not interpret, judge, or apply any law yourself.

Return ONLY valid JSON, no markdown, no commentary, in this exact shape:
{
  "monthlyRentINR": <number or null>,
  "securityDepositINR": <number or null>,
  "noticePeriodDays": <number or null, for rent increases or termination, whichever is stated>,
  "rentHikePercent": <number or null>,
  "registrationMentioned": <true | false | null>,
  "lockInMonths": <number or null>,
  "otherClauses": [
    { "title": "<short clause name>", "summary": "<1 sentence, what it says>" }
  ],
  "readable": <true | false>
}

If a field isn't present in the agreement, use null. Set "readable": false only if the image is too unclear to extract anything meaningful. "otherClauses" should capture notable clauses that don't fit the fields above (e.g. maintenance responsibility, subletting) — max 3, 1 sentence each.`;

  try {
    const result = await callGemini("gemini-2.5-flash", {
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: "image/jpeg", data: image } },
          ],
        },
      ],
    });

    if (!result.ok) {
      console.error("Gemini call failed after retries:", result.status, JSON.stringify(result.data));
      return res.status(502).json({
        error: "AI service is temporarily unavailable",
        reason: classifyGeminiFailure(result.status, result),
      });
    }

    const rawText = result.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      console.error("Unexpected Gemini response:", JSON.stringify(result.data));
      return res.status(502).json({ error: "No response from model", reason: "empty_response" });
    }

    const cleaned = rawText.replace(/```json|```/g, "").trim();

    let facts;
    try {
      facts = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error("Failed to parse model output:", cleaned);
      return res.status(502).json({ error: "Model returned invalid JSON", reason: "bad_json" });
    }

    if (facts.readable === false) {
      return res.status(200).json({
        fairnessScore: null,
        flags: [
          {
            level: "INFO",
            title: "Couldn't read this image clearly",
            explanation: "Try a sharper, well-lit photo with the full clause text visible.",
            source: "system",
          },
        ],
      });
    }

    const { flags, fairnessScore } = runRuleEngine(facts);

    return res.status(200).json({ fairnessScore, flags, extractedFacts: facts });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
}