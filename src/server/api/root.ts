import { adminRouter } from "./routers/admin";
import { categoryRouter } from "./routers/category";
import { companyRouter } from "./routers/company";
import { contractRouter } from "./routers/contract";
import { feedbackRouter } from "./routers/feedback";
import { introRouter } from "./routers/intro";
import { matchRouter } from "./routers/match";
import { meRouter } from "./routers/me";
import { needRouter } from "./routers/need";
import { offerRouter } from "./routers/offer";
import { organizationRouter } from "./routers/organization";
import { searchRouter } from "./routers/search";
import { router } from "./trpc";

export const appRouter = router({
  admin: adminRouter,
  me: meRouter,
  organization: organizationRouter,
  company: companyRouter,
  contract: contractRouter,
  category: categoryRouter,
  offer: offerRouter,
  need: needRouter,
  search: searchRouter,
  match: matchRouter,
  intro: introRouter,
  feedback: feedbackRouter,
});

export type AppRouter = typeof appRouter;
