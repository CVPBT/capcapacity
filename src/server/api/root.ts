import { meRouter } from "./routers/me";
import { organizationRouter } from "./routers/organization";
import { router } from "./trpc";

export const appRouter = router({
  me: meRouter,
  organization: organizationRouter,
});

export type AppRouter = typeof appRouter;
