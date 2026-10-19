import "server-only";
import { appRouter } from "./root";
import { createTRPCContext } from "./trpc";

// Caller para Server Components (mesmo contexto do pedido).
export async function createCaller() {
  const context = await createTRPCContext();
  return appRouter.createCaller(context);
}
