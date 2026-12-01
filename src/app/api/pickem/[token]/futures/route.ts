import { withAdmin, ok, bad } from "@/lib/api";
import { createFutures, defaultFutures, getTournamentId, parseFutureInput } from "@/lib/pickem";

// { preset: true } = zestaw startowy (mistrz, finaliści, MVP); inaczej jedno pytanie
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return withAdmin(async () => {
    const tid = await getTournamentId(token);
    if (!tid) return bad("Nie znaleziono turnieju", 404);
    const body = await req.json().catch(() => null);
    if (body?.preset === true) {
      await createFutures(tid, await defaultFutures(tid));
      return ok();
    }
    const input = parseFutureInput(body);
    if (typeof input === "string") return bad(input);
    await createFutures(tid, [input]);
    return ok();
  });
}
