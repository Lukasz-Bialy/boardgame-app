import { withAuth, ok, bad } from "@/lib/api";
import { getTournamentId, setFuturePick } from "@/lib/pickem";

// { answer: [...] } — id drużyn albo [tekst]; pusta lista / null cofa typ
export async function PUT(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  return withAuth(async (session) => {
    const tid = await getTournamentId(token);
    if (!tid) return bad("Nie znaleziono turnieju", 404);
    const body = await req.json().catch(() => null);
    const answer = Array.isArray(body?.answer) ? body.answer.map(String) : null;
    const err = await setFuturePick(tid, id, session.username, answer);
    return err ? bad(err) : ok();
  });
}
