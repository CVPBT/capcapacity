import { categoryRouter } from "./routers/category";
import { companyRouter } from "./routers/company";
import { meRouter } from "./routers/me";
import { needRouter } from "./routers/need";
import { offerRouter } from "./routers/offer";
import { organizationRouter } from "./routers/organization";
import { router } from "./trpc";

export const appRouter = router({
  me: meRouter,
  organization: organizationRouter,
  company: companyRouter,
  category: categoryRouter,
  offer: offerRouter,
  need: needRouter,
});

export type AppRouter = typeof appRouter;
