"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { getCachedCards, invalidateCardCache } from "@/lib/cardCache";
import { calculateSM2 } from "@/lib/sm2";
import { recordReviewEvent } from "@/lib/reviewEvents";
import { Flashcard, SelfAssessment, StudyQuestion } from "@/types";
import FlashCardView from "@/components/FlashCardView";
import {
  buildDailyPackage,
  buildQuestion,
  interleaveDailyPackage,
  mapAssessmentToRating,
  computeWeakWordUpdate,
  deriveLearningStage,
  deriveCardStatus,
  LEARNING_STAGE_LABELS,
  CARD_STATUS_LABELS,
  getTestableWord,
  frenchToTurkishPrompt,
  getGroupSiblings,
} from "@/lib/studyEngine";

type Phase = "loading" | "empty" | "recall_front" | "recall_back" | "mcq_pending" | "mcq_answered" | "done";

type ReviewPayload = {
  repetitions: number;
  interval: number;
  ease_factor: number;
  next_review_date: string;
  correct_count: number;
  incorrect_count: number;
  struggle_count: number;
  is_weak: boolean;
  last_reviewed_at: string;
};

const STATUS_BADGE_CLASSES: Record<string, string> = {
  new: "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300",
  due: "bg-amber-100 dark:bg-amber-950 text-amber-700",
  overdue: "bg-red-100 dark:bg-red-950 text-red-700",
  weak: "bg-orange-100 dark:bg-orange-950 text-orange-700",
  strong: "bg-green-100 dark:bg-green-950 text-green-700",
};

export default function StudyPage() {
  const [allCards, setAllCards] = useState<Flashcard[]>([]);
  const [queue, setQueue] = useState<Flashcard[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<StudyQuestion | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [packageSummary, setPackageSummary] = useState({ due: 0, overdue: 0, weak: 0, fresh: 0 });
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const answeredIds = useRef(new Set<string>());
  const saveChain = useRef(Promise.resolve());
  const poolRef = useRef<Flashcard[]>([]);

  const loadCards = useCallback(async () => {
    setPhase("loading");
    const cards = await getCachedCards();

    if (cards.length === 0) {
      setPhase("empty");
      return;
    }

    poolRef.current = cards;
    setAllCards(cards);

    const pkg = buildDailyPackage(cards);
    setPackageSummary({
      due: pkg.dueCards.length,
      overdue: pkg.overdueCards.length,
      weak: pkg.weakCards.length,
      fresh: pkg.newCards.length,
    });

    const interleaved = interleaveDailyPackage(pkg);
    setQueue(interleaved);

    if (interleaved.length === 0) {
      setPhase("empty");
    } else {
      const first = interleaved[0];
      const question = buildQuestion(first, cards);
      setCurrentQuestion(question);
      setPhase(question.type === "recall" ? "recall_front" : "mcq_pending");
    }
  }, []);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  const progressLabel = useMemo(() => {
    const total = queue.length + reviewedCount;
    return `${reviewedCount} / ${total}`;
  }, [queue.length, reviewedCount]);

  function showQuestion(card: Flashcard) {
    const question = buildQuestion(card, poolRef.current);
    setCurrentQuestion(question);
    setSelectedOption(null);
    setPhase(question.type === "recall" ? "recall_front" : "mcq_pending");
  }

  function restoreFailedCard(card: Flashcard, assessment: SelfAssessment) {
    answeredIds.current.delete(card.id);
    setReviewedCount((count) => Math.max(0, count - 1));
    if (assessment !== "forgot") {
      setCorrectCount((count) => Math.max(0, count - 1));
    }
    setSaveWarning(`${card.word} kaydedilemedi. Paketin sonuna alındı.`);
    setQueue((current) => {
      if (current.length === 0) {
        showQuestion(card);
        return [card];
      }
      return [...current, card];
    });
  }

  async function persistReview(
    card: Flashcard,
    payload: ReviewPayload,
    assessment: SelfAssessment,
    eventId: string
  ) {
    let lastError = "ağ hatası";
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { error } = await supabase.from("flashcards").update(payload).eq("id", card.id);
      if (!error) {
        invalidateCardCache();
        try {
          await recordReviewEvent({
            eventId,
            cardId: card.id,
            rating: mapAssessmentToRating(assessment),
            newWord: card.repetitions === 0,
          });
        } catch (eventError) {
          console.error("Tekrar geçmişi kaydedilemedi:", eventError);
          setSaveWarning(`${card.word} kaydedildi ancak çalışma geçmişi yazılamadı.`);
        }
        return;
      }
      lastError = error.message;
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
    console.error("Kart kaydedilemedi:", lastError);
    restoreFailedCard(card, assessment);
  }

  function finalizeReview(card: Flashcard, assessment: SelfAssessment) {
    if (answeredIds.current.has(card.id)) return;
    answeredIds.current.add(card.id);

    const rating = mapAssessmentToRating(assessment);
    const sm2Result = calculateSM2(
      {
        repetitions: card.repetitions,
        interval: card.interval,
        ease_factor: card.ease_factor,
      },
      rating
    );
    const weakUpdate = computeWeakWordUpdate(card, assessment);
    const payload: ReviewPayload = {
      repetitions: sm2Result.repetitions,
      interval: sm2Result.interval,
      ease_factor: sm2Result.ease_factor,
      next_review_date: sm2Result.next_review_date,
      correct_count: weakUpdate.correct_count,
      incorrect_count: weakUpdate.incorrect_count,
      struggle_count: weakUpdate.struggle_count,
      is_weak: weakUpdate.is_weak,
      last_reviewed_at: new Date().toISOString(),
    };

    if (assessment !== "forgot") {
      setCorrectCount((count) => count + 1);
    }
    setReviewedCount((count) => count + 1);

    const nextQueue = queue.slice(1);
    setQueue(nextQueue);
    setSelectedOption(null);

    if (nextQueue.length === 0) {
      setPhase("done");
      setCurrentQuestion(null);
    } else {
      showQuestion(nextQueue[0]);
    }

    const eventId = crypto.randomUUID();
    saveChain.current = saveChain.current
      .then(() => persistReview(card, payload, assessment, eventId))
      .catch(() => restoreFailedCard(card, assessment));
  }

  function handleShowAnswer() {
    setPhase("recall_back");
  }

  function handleMcqSelect(option: string) {
    if (phase !== "mcq_pending") return;
    setSelectedOption(option);
    setPhase("mcq_answered");
  }

  function handleMcqContinue() {
    if (!currentQuestion) return;
    const isCorrect = selectedOption === currentQuestion.correctAnswer;
    finalizeReview(currentQuestion.card, isCorrect ? "recalled" : "forgot");
  }

  if (phase === "loading") {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <p className="text-slate-400 dark:text-slate-500">Yükleniyor...</p>
      </main>
    );
  }

  const sessionTotal = queue.length + reviewedCount;
  const sessionProgress = sessionTotal > 0 ? Math.round((reviewedCount / sessionTotal) * 100) : 0;

  return (
    <main className="min-h-screen px-5 pb-6 pt-6">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Öğren</h1>
          <Link href="/study" className="text-sm font-medium text-indigo-600">
            Modlar
          </Link>
        </div>

        {saveWarning && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            {saveWarning}
          </p>
        )}

        {phase !== "empty" && phase !== "done" && (
          <div>
            <div className="mb-2 flex items-center justify-between text-sm text-slate-500">
              <span>{progressLabel}</span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="h-full bg-indigo-600 transition-[width]" style={{ width: `${sessionProgress}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-400">
              {packageSummary.overdue} gecikmiş · {packageSummary.weak} zayıf · {packageSummary.due} tekrar · {packageSummary.fresh} yeni
            </p>
          </div>
        )}

        {phase === "empty" && (
          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-12 text-center space-y-3">
            <p className="text-4xl">🎉</p>
            <p className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              Bugünlük tekrar edilecek kart kalmadı!
            </p>
            <p className="text-slate-500 dark:text-slate-400 text-sm">
              Yeni kartlar yüklemek için 'Kart Yükle' sayfasına git.
            </p>
          </div>
        )}

        {phase === "done" && (
          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm p-12 text-center space-y-3">
            <p className="text-4xl">✅</p>
            <p className="text-lg font-semibold text-slate-800 dark:text-slate-100">Bugünkü paketi bitirdin!</p>
            <p className="text-slate-500 dark:text-slate-400 text-sm">
              {reviewedCount} kelime tekrar ettin, {correctCount} tanesini doğru bildin (%
              {reviewedCount > 0 ? Math.round((correctCount / reviewedCount) * 100) : 0}
              ).
            </p>
          </div>
        )}

        {currentQuestion && (phase === "recall_front" || phase === "recall_back") && (
          <RecallView
            question={currentQuestion}
            phase={phase}
            submitting={false}
            pool={allCards}
            onShowAnswer={handleShowAnswer}
            onAssess={(assessment) => finalizeReview(currentQuestion.card, assessment)}
          />
        )}

        {currentQuestion &&
          (phase === "mcq_pending" || phase === "mcq_answered") &&
          currentQuestion.options && (
            <McqView
              question={currentQuestion}
              phase={phase}
              selectedOption={selectedOption}
              submitting={false}
              onSelect={handleMcqSelect}
              onContinue={handleMcqContinue}
            />
          )}
      </div>
    </main>
  );
}

function RecallView({
  question,
  phase,
  submitting,
  pool,
  onShowAnswer,
  onAssess,
}: {
  question: StudyQuestion;
  phase: Phase;
  submitting: boolean;
  pool: Flashcard[];
  onShowAnswer: () => void;
  onAssess: (assessment: SelfAssessment) => void;
}) {
  const stage = deriveLearningStage(question.card);
  const status = deriveCardStatus(question.card);
  const groupSiblings = phase === "recall_back" ? getGroupSiblings(question.card, pool) : [];

  return (
    <div className="space-y-4">
      <StatusBadges stage={stage} status={status} />

      <FlashCardView
        card={question.card}
        isFlipped={phase === "recall_back"}
        onFlip={phase === "recall_front" ? onShowAnswer : () => {}}
      />

      {groupSiblings.length > 0 && (
        <p className="text-center text-xs text-indigo-500 dark:text-indigo-400">
          🔗 Aynı grupta: {groupSiblings.map((s) => s.word).join(", ")}
        </p>
      )}

      {phase === "recall_front" && (
        <p className="text-center text-sm text-slate-400 dark:text-slate-500">
          Cevabı zihninden hatırlamaya çalış, sonra karta tıkla.
        </p>
      )}

      {phase === "recall_back" && (
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onAssess("forgot")}
            disabled={submitting}
            className="min-h-16 rounded-2xl bg-red-500 text-base font-semibold text-white disabled:opacity-50"
          >
            Unuttum
          </button>
          <button
            onClick={() => onAssess("struggled")}
            disabled={submitting}
            className="min-h-16 rounded-2xl bg-orange-500 text-base font-semibold text-white disabled:opacity-50"
          >
            Zorlandım
          </button>
          <button
            onClick={() => onAssess("recalled")}
            disabled={submitting}
            className="min-h-16 rounded-2xl bg-amber-400 text-base font-semibold text-slate-900 disabled:opacity-50"
          >
            Hatırladım
          </button>
          <button
            onClick={() => onAssess("easy")}
            disabled={submitting}
            className="min-h-16 rounded-2xl bg-emerald-500 text-base font-semibold text-white disabled:opacity-50"
          >
            Çok kolaydı
          </button>
        </div>
      )}
    </div>
  );
}

function McqView({
  question,
  phase,
  selectedOption,
  submitting,
  onSelect,
  onContinue,
}: {
  question: StudyQuestion;
  phase: Phase;
  selectedOption: string | null;
  submitting: boolean;
  onSelect: (option: string) => void;
  onContinue: () => void;
}) {
  const stage = deriveLearningStage(question.card);
  const status = deriveCardStatus(question.card);
  const answered = phase === "mcq_answered";

  const frenchPrompt = question.type === "mcq_fr_to_tr" ? frenchToTurkishPrompt(question.card) : null;

  const promptText = frenchPrompt
    ? frenchPrompt.label
    : question.type === "mcq_tr_to_fr"
      ? "Bu anlama gelen Fransızca kelime hangisi?"
      : question.type === "synonym"
        ? "Bu kelimeyle aynı anlam grubundan olan hangisi?"
        : "Boşluğu doğru kelimeyle tamamla:";

  const promptHeading = frenchPrompt
    ? frenchPrompt.heading
    : question.type === "mcq_tr_to_fr"
      ? question.card.meaning
      : question.type === "synonym"
        ? getTestableWord(question.card)
        : question.blankedSentence;

  return (
    <div className="space-y-6">
      <StatusBadges stage={stage} status={status} />

      <div className="rounded-[2rem] bg-indigo-600 px-6 py-12 text-center">
        <p className="text-sm font-medium text-indigo-100">{promptText}</p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
          {promptHeading}
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl mx-auto">
        {question.options?.map((option) => {
          const isCorrect = option === question.correctAnswer;
          const isSelected = option === selectedOption;

          let classes =
            "rounded-xl border px-4 py-3 text-left font-medium transition-colors ";
          if (!answered) {
            classes += "min-h-14 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-base font-medium dark:border-slate-700 dark:bg-slate-900";
          } else if (isCorrect) {
            classes += "border-green-400 bg-green-50 dark:bg-green-950 text-green-700";
          } else if (isSelected && !isCorrect) {
            classes += "border-red-400 bg-red-50 dark:bg-red-950 text-red-700";
          } else {
            classes += "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 opacity-50";
          }

          return (
            <button
              key={option}
              onClick={() => onSelect(option)}
              disabled={answered}
              className={classes}
            >
              {option}
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="max-w-xl mx-auto space-y-3">
          <p
            className={`text-center text-sm font-medium ${
              selectedOption === question.correctAnswer ? "text-green-600" : "text-red-600"
            }`}
          >
            {selectedOption === question.correctAnswer
              ? "✅ Doğru!"
              : `❌ Yanlış — doğru cevap: ${question.correctAnswer}`}
          </p>
          <button
            onClick={onContinue}
            disabled={submitting}
            className="w-full rounded-xl bg-indigo-600 text-white font-medium py-3 hover:bg-indigo-700 transition-colors disabled:opacity-60"
          >
            Sonraki Kelime →
          </button>
        </div>
      )}
    </div>
  );
}

function StatusBadges({ stage, status }: { stage: string; status: string }) {
  return (
    <div className="flex items-center justify-center gap-2">
      <span className="text-xs font-medium px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600">
        {LEARNING_STAGE_LABELS[stage as keyof typeof LEARNING_STAGE_LABELS]}
      </span>
      <span
        className={`text-xs font-medium px-3 py-1 rounded-full ${STATUS_BADGE_CLASSES[status] ?? "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"}`}
      >
        {CARD_STATUS_LABELS[status as keyof typeof CARD_STATUS_LABELS]}
      </span>
    </div>
  );
}
