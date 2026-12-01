import { after } from "next/server";
import { withAdmin, ok, bad } from "@/lib/api";
import { deleteFuture, getTournamentId, parseFutureInput, resolveFuture, updateFuture } from "@/lib/pickem";
import { notifyPickem } from "@/lib/pickem-discord";

type Ctx = { params: Promise<{ token: string; id: string }> };

// { answer: [...] | null } = rozliczenie (null cofa); inaczej edycja pytania
export async function PATCH(req: Request, { params }: Ctx) {
  const { token, id } = await params;
  return withAdmin(async () => {
    const tid = await getTournamentId(token);
    if (!tid) return bad("Nie znaleziono turnieju", 404);
    const body = await req.json().catch(() => null);
    if (body && "answer" in body) {
      const answer = Array.isArray(body.answer) ? body.answer.map(String) : null;
      const err = await resolveFuture(tid, id, answer);
      if (!err && answer) after(() => notifyPickem().catch(console.error));
      return err ? bad(err) : ok();
    }
    const input = parseFutureInput(body);
    if (typeof input === "string") return bad(input);
    const err = await updateFuture(tid, id, input);
    return err ? bad(err) : ok();
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { token, id } = await params;
  return withAdmin(async () => {
    const tid = await getTournamentId(token);
    if (!tid) return bad("Nie znaleziono turnieju", 404);
    if (!(await deleteFuture(tid, id))) return bad("Nie znaleziono typu", 404);
    return ok();
  });
}
