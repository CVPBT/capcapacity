import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { isTrustedOrigin } from "@/lib/auth/origins";
import { appRouter } from "@/server/api/root";
import { createTRPCContext } from "@/server/api/trpc";

function handler(req: Request) {
  // Proteção CSRF: mutações só a partir de origens confiáveis.
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    const fetchSite = req.headers.get("sec-fetch-site");

    if (
      (origin !== null && !isTrustedOrigin(origin)) ||
      fetchSite === "cross-site"
    ) {
      return Response.json({ error: "Origem não autorizada" }, { status: 403 });
    }
  }

  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ headers: req.headers }),
  });
}

export { handler as GET, handler as POST };
