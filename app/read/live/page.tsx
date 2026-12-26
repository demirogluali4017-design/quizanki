import Link from "next/link";
import ReadingView from "@/components/ReadingView";
import { findLiveArticle } from "@/lib/liveArticles";
import { formatWithGemini } from "@/lib/geminiReading";
import { ReadingPassage, ReadingQuestion } from "@/lib/readings";
import { createServiceRoleClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const KINDS = ["Idée principale", "Détail", "Vocabulaire", "Inférence"] as const;

function asQuestions(value: { kind: string; prompt: string; options: string[]; answer: number; why: string }[] | undefined): ReadingQuestion[] {
  return (value ?? []).slice(0, 4).map((question, index) => ({
    kind: KINDS.includes(question.kind as (typeof KINDS)[number]) ? question.kind as ReadingQuestion["kind"] : KINDS[index],
    prompt: question.prompt,
    options: question.options,
    answer: question.answer,
    why: question.why,
  }));
}

async function loadCachedPassage(sourceUrl: string): Promise<ReadingPassage | null> {
  try {
    const supabase = createServiceRoleClient();
    const { data } = await supabase
      .from("readings")
      .select("id, topic, title, minutes, source_note, source_title, source_url, paragraphs, summary_tr, questions")
      .eq("source_url", sourceUrl)
      .order("created_on", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!data) return null;
    return {
      id: String(data.id),
      topic: String(data.topic),
      title: String(data.title),
      minutes: Number(data.minutes) || 4,
      sourceNote: String(data.source_note || "Kaynak özetinden oluşturuldu."),
      sourceUrl: String(data.source_url || sourceUrl),
      sourceTitle: data.source_title ? String(data.source_title) : undefined,
      paragraphs: Array.isArray(data.paragraphs) ? data.paragraphs.map(String) : [],
      summaryTr: String(data.summary_tr || ""),
      questions: asQuestions(Array.isArray(data.questions) ? data.questions as { kind: string; prompt: string; options: string[]; answer: number; why: string }[] : []),
    };
  } catch {
    return null;
  }
}

async function saveCachedPassage(articleUrl: string, article: { topic: string; title: string; source: string }, passage: ReadingPassage) {
  try {
    const supabase = createServiceRoleClient();
    await supabase.from("readings").insert({
      created_on: new Date().toISOString().slice(0, 10),
      topic: passage.topic,
      title: passage.title,
      minutes: passage.minutes,
      source_note: passage.sourceNote,
      source_title: article.title,
      source_url: articleUrl,
      paragraphs: passage.paragraphs,
      summary_tr: passage.summaryTr,
      questions: passage.questions,
    });
  } catch (error) {
    console.warn("Üretilen okuma parçası önbelleğe yazılamadı:", error);
  }
}

export default async function LiveReadingPage({ searchParams }: { searchParams: { url?: string } }) {
  const url = searchParams.url ?? "";
  const article = url ? await findLiveArticle(url) : null;
  if (!article) {
    return (
      <main className="mx-auto max-w-lg px-5 py-8">
        <p>Bu makale akışta yok.</p>
        <Link href="/read" className="mt-4 inline-block text-indigo-600">Geri dön</Link>
      </main>
    );
  }

  const cached = await loadCachedPassage(article.url);
  if (cached) return <ReadingView passage={cached} />;

  const sourceText = article.excerpt || article.title;
  let passage: ReadingPassage = {
    id: article.url,
    topic: article.source,
    title: article.title,
    minutes: 4,
    sourceNote: "Kaynak özetinden AI ile özgün YDS parçasına dönüştürüldü.",
    sourceUrl: article.url,
    sourceTitle: article.title,
    paragraphs: [sourceText],
    summaryTr: "",
    questions: [],
  };

  try {
    const formatted = await formatWithGemini(
      `Aşağıdaki makale içeriğini kaynak alarak onunla ilgili özgün 180-280 kelimelik bir YDS parçası yaz. Makale cümlelerini aynen kopyalama. Yeni gerçek veya istatistik uydurma. Ana fikir, nedensellik, ayrıntı ve çıkarım soruları için metne dayan. Soruları ve tüm şıkları Fransızca yaz.\n\nKONU: ${article.topic}\nKAYNAK: ${article.source}\nBAŞLIK: ${article.title}\nMAKALE İÇERİĞİ:\n${sourceText}`
    );
    passage = {
      ...passage,
      title: article.title,
      paragraphs: formatted.paragraphs?.length ? formatted.paragraphs : passage.paragraphs,
      summaryTr: formatted.summaryTr || "",
      questions: asQuestions(formatted.questions),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gemini metni ve soruları hazırlayamadı.";
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-5">
        <div className="w-full rounded-[28px] border border-red-200 bg-white p-6 text-center dark:border-red-900 dark:bg-slate-900">
          <p className="text-lg font-semibold text-red-700 dark:text-red-300">YDS parçası hazırlanamadı</p>
          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{message}</p>
          <Link
            href={`/read/live?url=${encodeURIComponent(article.url)}`}
            className="mt-5 inline-block rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white"
          >
            Tekrar dene
          </Link>
        </div>
      </main>
    );
  }

  if (passage.questions.length !== 4) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-5">
        <p className="w-full rounded-2xl border border-amber-200 p-5 text-center text-sm text-amber-800">
          Kaliteli 4 YDS sorusu üretilemedi. Tekrar dene.
        </p>
      </main>
    );
  }

  await saveCachedPassage(article.url, article, passage);
  return <ReadingView passage={passage} />;
}
