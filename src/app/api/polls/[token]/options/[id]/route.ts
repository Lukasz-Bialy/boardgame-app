import { withAuth, ok, bad } from "@/lib/api";
import { getPollByToken, deletePollOption } from "@/lib/data-misc";

// Usunięcie opcji (razem z głosami na nią) — tylko autor lub admin
export async function DELETE(_req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  return withAuth(async (session) => {
    const poll = await getPollByToken(token, session.username);
    if (!poll) return bad("Nie znaleziono ankiety", 404);
    if (session.role !== "admin" && poll.created_by !== session.username) {
      return bad("Tylko autor ankiety lub admin może ją edytować", 403);
    }
    const err = await deletePollOption(token, id);
    if (err) return bad(err);
    return ok();
  });
}
