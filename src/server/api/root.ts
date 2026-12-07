import { adminRouter } from "./routers/admin";
import { categoryRouter } from "./routers/category";
import { companyRouter } from "./routers/company";
import { dealRouter } from "./routers/deal";
import { introRouter } from "./routers/intro";
import { matchRouter } from "./routers/match";
import { meRouter } from "./routers/me";
import { needRouter } from "./routers/need";
import { offerRouter } from "./routers/offer";
import { organizationRouter } from "./routers/organization";
import { reviewRouter } from "./routers/review";
import { searchRouter } from "./routers/search";
import { router } from "./trpc";

export const appRouter = router({
  admin: adminRouter,
  me: meRouter,
  organization: organizationRouter,
  company: companyRouter,
  category: categoryRouter,
  offer: offerRouter,
  need: needRouter,
  search: searchRouter,
  match: matchRouter,
  intro: introRouter,
  deal: dealRouter,
  review: reviewRouter,
});

export type AppRouter = typeof appRouter;
