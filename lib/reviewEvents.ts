import { SM2Rating } from "@/types";

interface ReviewEventInput {
  eventId: string;
  cardId: string;
  rating: SM2Rating;
  newWord: boolean;
}

export async function recordReviewEvent(input: ReviewEventInput): Promise<void> {
  let lastError = "Ağ hatası.";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch("/api/review-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = (await response.json()) as { error?: string };

      if (response.ok) return;
      lastError = result.error ?? "Tekrar geçmişi kaydedilemedi.";
      if (response.status < 500) break;
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Ağ hatası.";
    }

    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
  }

  throw new Error(lastError);
}
