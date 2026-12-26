import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/require-user";
import { formatWithGemini } from "@/lib/geminiReading";
import { findLiveArticle } from "@/lib/liveArticles";
import { createServiceRoleClient } from "@/lib/supabase";
import { ReadingPassage } from "@/lib/readings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isValidCachedPassage(passage: {
  paragraphs?: unknown;
  questions?: unknown;
}): passage is { paragraphs: string[]; questions: ReadingPassage["questions"] } {
  const paragraphs = passage.paragraphs;
  const questions = passage.questions;
  if (!Array.isArray(paragraphs) || !Array.isArray(questions) || questions.length !== 4) {
    return false;
  }

  const text = paragraphs
    .filter((paragraph): paragraph is string => typeof paragraph === "string")
    .join(" ")
    .replace(/\[\[(?:v|a|c|r):([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1")
    .trim();
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  const kinds = new Set(
    questions
      .filter((question): question is ReadingPassage["questions"][number] =>
        Boolean(question && typeof question === "object")
      )
      .map((question) => question.kind)
  );

  return (
    wordCount >= 180 &&
    wordCount <= 300 &&
    kinds.size === 4 &&
    kinds.has("Idée principale") &&
    kinds.has("Détail") &&
    kinds.has("Vocabulaire") &&
    kinds.has("Inférence") &&
    questions.every((question) =>
      Boolean(question &&
        typeof question === "object" &&
        typeof question.prompt === "string" &&
        Array.isArray(question.options) &&
        question.options.length === 4 &&
        typeof question.answer === "number" &&
        question.answer >= 0 &&
        question.answer <= 3 &&
        typeof question.why === "string")
    )
  );
}

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const body = await request.json().catch(() => ({}));
  const url = String(body.url ?? "").trim();
  if (!url) {
    return NextResponse.json({ error: "Makale adresi gönderilmedi." }, { status: 400 });
  }

  try {
    const article = await findLiveArticle(url);
    if (!article) {
      return NextResponse.json({ error: "Seçilen makale canlı akışta bulunamadı." }, { status: 404 });
    }

    const supabase = createServiceRoleClient();
    const { data: cached } = await supabase
      .from("readings")
      .select("id, topic, title, minutes, source_note, source_title, source_url, paragraphs, summary_tr, questions")
      .eq("source_url", article.url)
      .order("created_on", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cached) {
      const cachedPassage = {
        paragraphs: Array.isArray(cached.paragraphs) ? cached.paragraphs.map(String) : [],
        questions: Array.isArray(cached.questions) ? cached.questions : [],
      };
      if (isValidCachedPassage(cachedPassage)) {
        return NextResponse.json({
          passage: {
            id: String(cached.id),
            topic: String(cached.topic),
            title: String(cached.title),
            minutes: Number(cached.minutes) || 4,
            sourceNote: String(cached.source_note || "Kaynak makaleden oluşturuldu."),
            sourceUrl: String(cached.source_url || article.url),
            sourceTitle: cached.source_title ? String(cached.source_title) : article.title,
            paragraphs: cachedPassage.paragraphs,
            summaryTr: String(cached.summary_tr || ""),
            questions: cachedPassage.questions,
          } satisfies ReadingPassage,
        });
      }
    }

    const sourceText = article.excerpt || article.title;
    const formatted = await formatWithGemini(
      `Aşağıdaki makale içeriğini kaynak alarak onunla ilgili özgün 180-280 kelimelik bir YDS parçası yaz. Makale cümlelerini aynen kopyalama. Yeni gerçek veya istatistik uydurma. Ana fikir, nedensellik, ayrıntı ve çıkarım soruları için metne dayan. Soruları ve tüm şıkları Fransızca yaz.\n\nKONU: ${article.topic}\nKAYNAK: ${article.source}\nBAŞLIK: ${article.title}\nMAKALE İÇERİĞİ:\n${sourceText}`
    );

    const generatedParagraphs = formatted.paragraphs ?? [];
    const generatedQuestions = formatted.questions ?? [];
    const formattedWordCount = generatedParagraphs
      .join(" ")
      .replace(/\[\[(?:v|a|c|r):([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    const formattedKinds = new Set(generatedQuestions.map((question) => question.kind));
    if (
      formattedWordCount < 180 ||
      formattedWordCount > 300 ||
      generatedQuestions.length !== 4 ||
      formattedKinds.size !== 4
    ) {
      return NextResponse.json({ error: "Gemini kaliteli metin ve 4 YDS sorusu üretemedi." }, { status: 502 });
    }

    const passage: ReadingPassage = {
      id: article.url,
      topic: formatted.topic || article.topic,
      title: formatted.title || article.title,
      minutes: formatted.minutes || 4,
      sourceNote: "Kaynak makaleden AI ile özgün YDS parçasına dönüştürüldü.",
      sourceUrl: article.url,
      sourceTitle: article.title,
      paragraphs: generatedParagraphs,
      summaryTr: formatted.summaryTr || "",
      questions: generatedQuestions.slice(0, 4).map((question) => ({
        kind: question.kind as ReadingPassage["questions"][number]["kind"],
        prompt: question.prompt,
        options: question.options,
        answer: question.answer,
        why: question.why,
      })),
    };

    await supabase.from("readings").insert({
      created_on: new Date().toISOString().slice(0, 10),
      topic: passage.topic,
      title: passage.title,
      minutes: passage.minutes,
      source_note: passage.sourceNote,
      source_title: article.title,
      source_url: article.url,
      paragraphs: passage.paragraphs,
      summary_tr: passage.summaryTr,
      questions: passage.questions,
    });

    return NextResponse.json({ passage });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gemini YDS parçası oluşturamadı.";
    console.error("Live reading generation failed:", message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
