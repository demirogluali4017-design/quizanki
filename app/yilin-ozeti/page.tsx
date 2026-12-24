import { createSupabaseServerClient } from "@/lib/supabase-server";
import { fetchAllFlashcards } from "@/lib/loadCards";
import { computeStreaks } from "@/lib/dailyActivity";
import YearSummary, { YearSummaryData } from "@/components/YearSummary";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

async function getYearSummaryData(): Promise<YearSummaryData> {
  const supabase = await createSupabaseServerClient();
  const cards = await fetchAllFlashcards(supabase);

  const { data: activityRows } = await supabase
    .from("daily_activity")
    .select("activity_date, reviews_done, new_words_done")
    .order("activity_date", { ascending: true });

  const year = new Date().getFullYear();
  const yearStart = `${year}-01-01`;
  const today = new Date();
  const yearEnd =
    today.getFullYear() === year
      ? `${year}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
      : `${year}-12-31`;

  const activity = (activityRows ?? []).filter(
    (row) => row.activity_date >= yearStart && row.activity_date <= yearEnd
  );

  const activeDates = activity
    .filter((row) => row.reviews_done > 0)
    .map((row) => row.activity_date as string);

  const streaks = computeStreaks(activeDates);
  const totalReviews = activity.reduce((sum, row) => sum + row.reviews_done, 0);
  const newWords = cards.filter((card) => {
    const createdDate = card.created_at.slice(0, 10);
    return createdDate >= yearStart && createdDate <= yearEnd;
  }).length;

  const totalCorrect = cards.reduce((sum, card) => sum + (card.correct_count ?? 0), 0);
  const totalIncorrect = cards.reduce((sum, card) => sum + (card.incorrect_count ?? 0), 0);
  const totalAnswers = totalCorrect + totalIncorrect;
  const successRate =
    totalAnswers > 0 ? Math.round((totalCorrect / totalAnswers) * 100) : null;

  const monthNames = [
    "Ocak",
    "Şubat",
    "Mart",
    "Nisan",
    "Mayıs",
    "Haziran",
    "Temmuz",
    "Ağustos",
    "Eylül",
    "Ekim",
    "Kasım",
    "Aralık",
  ];
  const monthlyReviews = new Array(12).fill(0);
  activity.forEach((row) => {
    const month = Number(row.activity_date.slice(5, 7)) - 1;
    monthlyReviews[month] += row.reviews_done;
  });
  const busiestMonthIndex = monthlyReviews.indexOf(Math.max(...monthlyReviews));
  const busiestMonth =
    Math.max(...monthlyReviews) > 0 ? monthNames[busiestMonthIndex] : null;

  const wordStats = cards
    .map((card) => {
      const correct = card.correct_count ?? 0;
      const incorrect = card.incorrect_count ?? 0;
      const answers = correct + incorrect;
      return {
        word: card.word,
        correct,
        incorrect,
        answers,
        rate: answers > 0 ? correct / answers : null,
      };
    })
    .filter((item) => item.answers >= 3);

  const bestWord = [...wordStats].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0))[0] ?? null;
  const struggledWord =
    [...wordStats].sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0))[0] ?? null;

  return {
    year,
    totalWords: cards.length,
    newWords,
    totalReviews,
    activeDays: activeDates.length,
    successRate,
    longestStreak: streaks.longest,
    busiestMonth,
    bestWord: bestWord
      ? {
          word: bestWord.word,
          successRate: Math.round((bestWord.rate ?? 0) * 100),
        }
      : null,
    struggledWord: struggledWord
      ? {
          word: struggledWord.word,
          incorrectCount: struggledWord.incorrect,
        }
      : null,
  };
}

export default async function YearSummaryPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const allowed = Boolean(user) && (!owner || user?.email?.toLowerCase() === owner);

  if (!allowed) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-6">
        <div>
          <p className="text-sm font-bold tracking-[0.18em] text-[#617b6b] uppercase">Quizanki</p>
          <h1 className="mt-3 font-display text-4xl leading-tight">Özetini görmek için giriş yap.</h1>
        </div>
      </main>
    );
  }

  const data = await getYearSummaryData();
  return <YearSummary data={data} />;
}
