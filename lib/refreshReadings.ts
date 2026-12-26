import { createServiceRoleClient } from "@/lib/supabase";
import { formatWithGemini } from "@/lib/geminiReading";
import { fetchLiveArticles } from "@/lib/liveArticles";

function plainText(passage: { paragraphs?: string[] }): string {
  return (passage.paragraphs ?? [])
    .join(" ")
    .replace(/\[\[(?:v|a|c|r):([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1");
}

function isCopyOfSource(passage: string, title: string): boolean {
  const normalizedPassage = passage.toLocaleLowerCase("fr");
  const titleWords = title
    .toLocaleLowerCase("fr")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 5);
  if (titleWords.length < 5) return false;
  const titlePhrase = titleWords.slice(0, 5).join(" ");
  return normalizedPassage.includes(titlePhrase);
}

export async function refreshDailyReadings() {
  const supabase = createServiceRoleClient();
  const today = new Date().toISOString().slice(0, 10);
  const { count } = await supabase
    .from("readings")
    .select("id", { count: "exact", head: true })
    .eq("created_on", today);
  if ((count ?? 0) >= 12) {
    return { created: 0, skipped: "Bugünün parçaları hazır." };
  }

  const topics = (await fetchLiveArticles()).filter(
    (topic) => topic.title.length > 12
  );
  if (topics.length === 0) {
    return { created: 0, skipped: "Kaynak başlığı alınamadı." };
  }

  let created = 0;
  for (const topic of topics.slice(0, 12)) {
    try {
      const passage = await formatWithGemini(
        `Kaynak başlığı ve özetinden ilham alarak özgün 180-280 kelimelik YDS parçası üret. Kaynak cümlelerini kopyalama. Sadece özetteki doğrulanabilir bilgileri kullan. Başka istatistik, kişi, olay veya sonuç uydurma. Metni ve 4 soruyu Fransızca yaz.\n\nKONU: ${topic.topic}\nKAYNAK: ${topic.source}\nBAŞLIK: ${topic.title}\nÖZET:\n${topic.excerpt || topic.title}`
      );

      const plain = plainText(passage);
      if (!passage.paragraphs?.length || isCopyOfSource(plain, topic.title)) continue;

      const { error } = await supabase.from("readings").insert({
        created_on: today,
        topic: passage.topic || topic.topic,
        title: passage.title || topic.title,
        minutes: passage.minutes || 4,
        source_note: "Kaynak özetinden AI ile özgün YDS parçasına dönüştürüldü.",
        source_title: topic.title,
        source_url: topic.url,
        paragraphs: passage.paragraphs,
        summary_tr: passage.summaryTr || "",
        questions: passage.questions ?? [],
      });
      if (!error) created += 1;
    } catch (error) {
      console.warn("YDS okuma parçası oluşturulamadı:", topic.url, error);
    }
  }
  return { created, topics: topics.length };
}
