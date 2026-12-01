import { withAuth, ok, bad } from "@/lib/api";
import { getPollByToken, addPollOption } from "@/lib/data-misc";

// Dopisanie opcji (terminu / gry) do istniejącej ankiety — tylko autor lub admin
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return withAuth(async (session) => {
    const poll = await getPollByToken(token, session.username);
    if (!poll) return bad("Nie znaleziono ankiety", 404);
    if (session.role !== "admin" && poll.created_by !== session.username) {
      return bad("Tylko autor ankiety lub admin może ją edytować", 403);
    }

    const body = await req.json().catch(() => null);
    let label = String(body?.label ?? "").trim().slice(0, 120);
    let date_value: string | null = null;

    if (poll.type === "date") {
      date_value = String(body?.date_value ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_value) || isNaN(Date.parse(date_value))) {
        return bad("Nieprawidłowa data");
      }
      if (!label) label = date_value;
    } else if (!label) {
      return bad("Podaj nazwę opcji");
    }

    const err = await addPollOption(token, { label, date_value });
    if (err) return bad(err);
    return ok();
  });
}
