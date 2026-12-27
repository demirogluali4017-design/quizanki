import Link from "next/link";
import ReadingComposer from "@/components/ReadingComposer";
import LiveArticleBrowser from "@/components/LiveArticleBrowser";
import { fetchLiveArticles, LIVE_ARTICLE_FEEDS } from "@/lib/liveArticles";
import { createServiceRoleClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type DailyReading = {
  id: string;
  topic: string;
  title: string;
  minutes: number;
  source_title: string | null;
};

async function loadToday(): Promise<DailyReading[]> {
  try {
    const supabase = createServiceRoleClient();
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await supabase
      .from("readings")
      .select("id, topic, title, minutes, source_title")
      .eq("created_on", today)
      .order("title");
    return (data ?? []) as DailyReading[];
  } catch {
    return [];
  }
}

export default async function ReadIndexPage() {
  const daily = await loadToday();
  const live = await fetchLiveArticles();
  const sources = [...new Set(LIVE_ARTICLE_FEEDS.map((feed) => feed.source))];

  return (
    <main className="min-h-screen px-5 py-8">
      <div className="mx-auto max-w-lg space-y-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">Okuma</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Kaynak özetlerinden özgün YDS uzunluğunda parçalar üretilir. Fiil, sıfat ve bağlaç işaretlenir; sorular Fransızcadır. Kaynak linki altta gösterilir.
          </p>
        </header>
        <ReadingComposer />
        {daily.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-500">Bugün kaynaktan</h2>
            {daily.map((passage, index) => (
              <Link
                key={passage.id}
                href={`/read/daily/${passage.id}`}
                className="block rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-500">
                  {index + 1}. {passage.topic}
                </p>
                <h2 className="mt-1 text-lg font-semibold">{passage.title}</h2>
                <p className="mt-2 text-xs text-slate-400">{passage.minutes} dk · kaynak yalnız başlık</p>
              </Link>
            ))}
          </div>
        )}
        <LiveArticleBrowser articles={live} sources={sources} />
      </div>
    </main>
  );
}
