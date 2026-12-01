import { NextResponse } from "next/server";
import { syncTournament, tournamentsDueForSync } from "@/lib/pickem";
import { notifyPickem } from "@/lib/pickem-discord";

export const dynamic = "force-dynamic";

// Zewnętrzny cron (np. cron-job.org co 5–10 min): synchronizacja z lolesports + powiadomienia Discord.
// Bez niego wszystko dzieje się przy wejściach na strony, ale przypomnienia mogą się spóźnić.
// Wymaga nagłówka Authorization: Bearer <CRON_SECRET> albo ?key=<CRON_SECRET>
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(req.url);
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? url.searchParams.get("key");
  if (!secret || given !== secret) return NextResponse.json({ error: "Brak dostępu" }, { status: 401 });
  try {
    for (const id of await tournamentsDueForSync()) await syncTournament(id);
    await notifyPickem(true);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Błąd serwera" }, { status: 500 });
  }
}
