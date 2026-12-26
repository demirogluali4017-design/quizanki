import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { requireUser } from "@/lib/require-user";

export const runtime = "nodejs";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_RATINGS = new Set([1, 2, 3, 5]);

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON isteği." }, { status: 400 });
  }

  if (
    !body ||
    typeof body !== "object" ||
    !("eventId" in body) ||
    !("cardId" in body) ||
    !("rating" in body) ||
    !("newWord" in body)
  ) {
    return NextResponse.json({ error: "Tekrar kaydı eksik alan içeriyor." }, { status: 400 });
  }

  const { eventId, cardId, rating, newWord } = body as {
    eventId: unknown;
    cardId: unknown;
    rating: unknown;
    newWord: unknown;
  };

  if (
    typeof eventId !== "string" ||
    !UUID_PATTERN.test(eventId) ||
    typeof cardId !== "string" ||
    !UUID_PATTERN.test(cardId) ||
    typeof rating !== "number" ||
    !VALID_RATINGS.has(rating) ||
    typeof newWord !== "boolean"
  ) {
    return NextResponse.json({ error: "Tekrar kaydı geçersiz." }, { status: 400 });
  }

  const supabase = createSupabaseServerClient();
  const { data: recorded, error } = await supabase.rpc("record_review_event", {
    p_event_id: eventId,
    p_card_id: cardId,
    p_rating: rating,
    p_new_word: newWord,
  });

  if (error) {
    console.error("Tekrar geçmişi kaydedilemedi:", error.message);
    return NextResponse.json({ error: "Tekrar geçmişi kaydedilemedi." }, { status: 500 });
  }

  return NextResponse.json({ success: true, recorded });
}
