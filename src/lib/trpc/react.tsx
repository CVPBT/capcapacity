"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import superjson from "superjson";
import { authClient } from "@/lib/auth-client";
import type { AppRouter } from "@/server/api/root";

export const trpc = createTRPCReact<AppRouter>();

export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }),
  );
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [httpBatchLink({ url: "/api/trpc", transformer: superjson })],
    }),
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <SessionScopeGuard queryClient={queryClient}>
          {children}
        </SessionScopeGuard>
      </QueryClientProvider>
    </trpc.Provider>
  );
}

/**
 * O cache do React Query é por separador, não por utilizador/organização.
 * Quando a sessão ou a empresa ativa mudam (login, sign-out, troca de
 * organização), limpa tudo para que intros/deals de outra conta nunca sejam
 * servidos a partir de uma query com a mesma key.
 */
function SessionScopeGuard({
  queryClient,
  children,
}: {
  queryClient: QueryClient;
  children: ReactNode;
}) {
  const { data: session } = authClient.useSession();
  const scope = `${session?.user?.id ?? "anonymous"}:${
    session?.session?.activeOrganizationId ?? "none"
  }`;
  const previousScope = useRef(scope);

  useEffect(() => {
    const previous = previousScope.current;

    // O primeiro scope autenticado não limpa nada: o cache anónimo só tem
    // dados públicos. A partir daí, qualquer mudança (utilizador ou empresa
    // ativa) limpa o cache para não servir dados da conta anterior.
    if (previous !== scope && !previous.startsWith("anonymous:")) {
      queryClient.clear();
    }

    previousScope.current = scope;
  }, [queryClient, scope]);

  return children;
}
