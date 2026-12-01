import { after } from "next/server";
import { withAuth, ok, bad } from "@/lib/api";
import { createDuel, getTournamentId } from "@/lib/pickem";
import { notifyDuelChallenge } from "@/lib/pickem-discord";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return withAuth(async (session) => {
    const tid = await getTournamentId(token);
    if (!tid) return bad("Nie znaleziono turnieju", 404);
    const body = await req.json().catch(() => null);
    const res = await createDuel(tid, session.username, String(body?.opponent ?? ""), String(body?.stage ?? ""), Number(body?.stake ?? 0));
    if (typeof res === "string") return bad(res);
    after(() => notifyDuelChallenge(tid, res.id).catch(console.error));
    return ok(res);
  });
}
