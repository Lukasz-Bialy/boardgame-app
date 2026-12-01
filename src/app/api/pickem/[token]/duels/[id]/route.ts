import { withAuth, ok, bad } from "@/lib/api";
import { getTournamentId, respondDuel } from "@/lib/pickem";

const ACTIONS = ["accept", "decline", "cancel"] as const;

export async function PATCH(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  return withAuth(async (session) => {
    const tid = await getTournamentId(token);
    if (!tid) return bad("Nie znaleziono turnieju", 404);
    const body = await req.json().catch(() => null);
    const action = ACTIONS.find((a) => a === body?.action);
    if (!action) return bad("Nieprawidłowa akcja");
    const err = await respondDuel(tid, id, session.username, action);
    return err ? bad(err) : ok();
  });
}
