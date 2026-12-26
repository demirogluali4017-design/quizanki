const MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];

export const READING_PROMPT = `Aşağıdaki kaynak özetinden ilham alan, fakat kaynak cümlelerini veya yapılarını kopyalamayan
özgün bir Fransızca YDS okuma parçası üret. 180-280 kelime kullan. Sadece verilen kaynak özetteki doğrulanmış
bilgilere bağlı kal; kaynakta bulunmayan yeni istatistik, olay, kişi veya sonuç uydurma.
Parça genel bilgi, bilim, tarih, toplum, ekonomi, doğa veya astroloji/kültür konularından biri olabilir.
Metni YDS/Dus seviyesine uygun, akademik ama anlaşılır tut. Ana fikri, nedensellikleri ve çıkarımları açıkla.

İşaretler zorunlu:
- Fiil, zaman adıyla: [[v:fondent|présent]]
- Sıfat: [[a:ancien]]
- Bağlaç: [[c:cependant]]
- Gönderim: [[r:elle]]
Zaman yalnız şunlardan biri: présent, imparfait, passé composé, plus-que-parfait, futur, conditionnel, subjonctif.
En az dört fiilde zaman yaz. En az iki sıfat ve iki bağlaç işaretle.

Sorular ve şıklar tamamen Fransızca olsun. Türkçe karakter kullanma.
Her soru için metinden açıkça desteklenen, birbirinden anlamca belirgin dört şık üret.
Dört soru, YDS kalıbı: Idée principale, Détail, Vocabulaire, Inférence.
Her soru ayrı bir beceriyi ölçsün; kolay tekrarlar veya aynı şıkları tekrarlayan sorular yazma.
answer 0-3 olacak şekilde doğru şık indeksini doğru hesapla. why Fransızca ve nedenin metinde nereden geldiğini açıklasın. summaryTr Türkçe kalabilir.

Yanıt yalnızca JSON:
{"topic":"","title":"","minutes":4,"sourceNote":"Gemini","paragraphs":[""],"summaryTr":"","questions":[{"kind":"Idée principale","prompt":"","options":["","","",""],"answer":0,"why":""}]}`;

function keys() {
  const found: string[] = [];
  if (process.env.GEMINI_API_KEY) found.push(process.env.GEMINI_API_KEY);
  let i = 2;
  while (process.env[`GEMINI_API_KEY_${i}`]) {
    found.push(process.env[`GEMINI_API_KEY_${i}`] as string);
    i += 1;
  }
  return found;
}

export type GeminiPassage = {
  topic?: string;
  title?: string;
  minutes?: number;
  sourceNote?: string;
  paragraphs?: string[];
  summaryTr?: string;
  questions?: { kind: string; prompt: string; options: string[]; answer: number; why: string }[];
};

function valid(passage: GeminiPassage) {
  const body = (passage.paragraphs ?? []).join(" ");
  const plainWordCount = body
    .replace(/\[\[(?:v|a|c|r):([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const verbs = body.match(/\[\[v:[^\]|]+\|(présent|imparfait|passé composé|plus-que-parfait|futur|conditionnel|subjonctif)\]\]/g) ?? [];
  const adjectives = body.match(/\[\[a:[^\]]+\]\]/g) ?? [];
  const connectors = body.match(/\[\[c:[^\]]+\]\]/g) ?? [];
  const questions = passage.questions ?? [];
  const french = questions.every((question) => !/[ğĞşŞıİ]/.test(`${question.prompt} ${question.options?.join(" ")} ${question.why}`));
  const kinds = new Set(questions.map((question) => question.kind));
  const hasYdsKinds =
    kinds.has("Idée principale") &&
    kinds.has("Détail") &&
    kinds.has("Vocabulaire") &&
    kinds.has("Inférence");
  const answersValid =
    questions.length === 4 &&
    questions.every((question) =>
      question.options.length === 4 &&
      question.options.every((option) => option.trim().length >= 8) &&
      new Set(question.options.map((option) => option.trim().toLowerCase())).size === 4 &&
      question.answer >= 0 &&
      question.answer <= 3 &&
      Boolean(question.prompt.trim()) &&
      Boolean(question.why.trim())
    );
  return (
    plainWordCount >= 180 &&
    plainWordCount <= 300 &&
    verbs.length >= 2 &&
    adjectives.length >= 1 &&
    connectors.length >= 1 &&
    questions.length >= 4 &&
    hasYdsKinds &&
    answersValid &&
    french
  );
}

export async function formatWithGemini(input: string): Promise<GeminiPassage> {
  let lastError = "Gemini yanıt vermedi.";
  const startedAt = Date.now();
  const OVERALL_TIMEOUT_MS = 48000;

  for (const key of keys()) {
    for (const model of MODELS) {
      if (Date.now() - startedAt >= OVERALL_TIMEOUT_MS) {
        throw new Error("Gemini yanıt süresi doldu.");
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 18000);
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: `${READING_PROMPT}\n\nGİRDİ:\n${input.slice(0, 8000)}` }] }],
              generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
            }),
            signal: controller.signal,
          }
        );
        const data = (await response.json()) as {
          error?: { message?: string };
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        if (!response.ok) throw new Error(data.error?.message || `Gemini ${response.status}`);
        const raw = (data.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("");
        const passage = JSON.parse(raw.replace(/^```json\s*|```$/g, "")) as GeminiPassage;
        if (!valid(passage)) throw new Error("Gemini formatı eksik: zaman, sıfat veya Fransızca soru yok.");
        return passage;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          lastError = "Gemini yanıt vermeden zaman aşımına uğradı.";
        } else {
          lastError = err instanceof Error ? err.message : lastError;
        }
      } finally {
        clearTimeout(timeout);
      }
    }
  }
  throw new Error(lastError);
}
