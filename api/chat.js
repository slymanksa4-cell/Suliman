const ALLOWED_MODELS = new Set([
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
]);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY is not configured" });
  }

  try {
    const {
      contents,
      model = "gemini-3.5-flash-lite",
      systemInstruction,
      useSearch = false,
    } = req.body || {};

    if (!Array.isArray(contents) || contents.length === 0) {
      return res.status(400).json({ error: "contents is required" });
    }

    if (!ALLOWED_MODELS.has(model)) {
      return res.status(400).json({ error: "Invalid model" });
    }

    const body = { contents };

    if (systemInstruction) {
      body.systemInstruction =
        typeof systemInstruction === "string"
          ? { parts: [{ text: systemInstruction }] }
          : systemInstruction;
    }

    if (useSearch === true) {
      body.tools = [{ googleSearch: {} }];
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Gemini API error",
      });
    }

    const candidate = data?.candidates?.[0];

    const text =
      candidate?.content?.parts
        ?.map((part) => part.text || "")
        .join("")
        .trim() || "";

    const chunks =
      candidate?.groundingMetadata?.groundingChunks || [];

    const sources = chunks
      .filter((chunk) => chunk?.web?.uri)
      .map((chunk) => ({
        title: chunk.web.title || chunk.web.uri,
        url: chunk.web.uri,
      }));

    const uniqueSources = [
      ...new Map(sources.map((source) => [source.url, source])).values(),
    ];

    return res.status(200).json({
      text,
      sources: uniqueSources,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Internal server error" });
  }
}
