import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/require-user";
import { formatWithGemini } from "@/lib/geminiReading";
import { findLiveArticle } from "@/lib/liveArticles";
import { createServiceRoleClient } from "@/lib/supabase";
import { ReadingPassage } from "@/lib/readings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
      return NextResponse.json({
        passage: {
          id: String(cached.id),
          topic: String(cached.topic),
          title: String(cached.title),
          minutes: Number(cached.minutes) || 4,
          sourceNote: String(cached.source_note || "Kaynak makaleden oluşturuldu."),
          sourceUrl: String(cached.source_url || article.url),
          sourceTitle: cached.source_title ? String(cached.source_title) : article.title,
          paragraphs: Array.isArray(cached.paragraphs) ? cached.paragraphs.map(String) : [],
          summaryTr: String(cached.summary_tr || ""),
          questions: Array.isArray(cached.questions) ? cached.questions : [],
        } satisfies ReadingPassage,
      });
    }

    const sourceText = article.excerpt || article.title;
    const formatted = await formatWithGemini(
      `Aşağıdaki makale içeriğini kaynak alarak onunla ilgili özgün 180-280 kelimelik bir YDS parçası yaz. Makale cümlelerini aynen kopyalama. Yeni gerçek veya istatistik uydurma. Ana fikir, nedensellik, ayrıntı ve çıkarım soruları için metne dayan. Soruları ve tüm şıkları Fransızca yaz.\n\nKONU: ${article.topic}\nKAYNAK: ${article.source}\nBAŞLIK: ${article.title}\nMAKALE İÇERİĞİ:\n${sourceText}`
    );

    if (!formatted.paragraphs?.length || !formatted.questions || formatted.questions.length !== 4) {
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
      paragraphs: formatted.paragraphs,
      summaryTr: formatted.summaryTr || "",
      questions: formatted.questions.slice(0, 4).map((question) => ({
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
