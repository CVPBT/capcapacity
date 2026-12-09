import { Skeleton } from "@/components/ui/skeleton";

type RouteLoadingVariant =
  | "account"
  | "auth"
  | "companyDetail"
  | "dashboard"
  | "deals"
  | "detail"
  | "form"
  | "list"
  | "market"
  | "matches"
  | "onboarding"
  | "publicationForm"
  | "team"
  | "terms";

const rows = (count: number) => Array.from({ length: count }, (_, i) => i);

function HeaderSkeleton({
  actions = true,
  description = true,
}: {
  actions?: boolean;
  description?: boolean;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-border pb-5">
      <div className="flex min-w-0 max-w-[70ch] flex-col gap-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-64 max-w-full" />
        {description ? <Skeleton className="h-4 w-full max-w-xl" /> : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">
          <Skeleton className="h-9 w-28" />
        </div>
      ) : null}
    </header>
  );
}

function RowsSkeleton({
  count = 4,
  height = "h-20",
}: {
  count?: number;
  height?: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      {rows(count).map((row) => (
        <div
          key={row}
          className={`flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5 ${height}`}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="h-3 w-72 max-w-full" />
            <Skeleton className="h-3 w-40 max-w-full" />
          </div>
          <Skeleton className="h-8 w-24 shrink-0" />
        </div>
      ))}
    </div>
  );
}

function StatsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {rows(count).map((item) => (
        <div
          key={item}
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5"
        >
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-16" />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

function CardSkeleton({ className = "h-48" }: { className?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-5">
      <Skeleton className="h-5 w-40" />
      <div className="mt-4 flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className={`${className} w-full`} />
      </div>
    </div>
  );
}

function FormFieldsSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {rows(fields).map((field) => (
        <div key={field} className="flex flex-col gap-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-28 w-full" />
      </div>
    </div>
  );
}

function AccountLoading() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton actions={false} description={false} />
      <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-2 border-b border-border pb-3 lg:border-r lg:border-b-0 lg:pr-4">
          {rows(6).map((item) => (
            <Skeleton key={item} className="h-9 w-full" />
          ))}
        </div>
        <div className="flex flex-col gap-5">
          {rows(4).map((section) => (
            <div
              key={section}
              className="grid gap-4 border-t border-border py-6 first:border-t-0 first:pt-0 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-8"
            >
              <Skeleton className="h-4 w-24" />
              <div className="flex flex-col gap-3">
                <Skeleton className="h-10 w-full max-w-md" />
                <Skeleton className="h-10 w-full max-w-md" />
                <Skeleton className="h-9 w-28" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AuthLoading() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-full" />
      </div>
      <div className="rounded-xl border border-border bg-surface p-6 shadow-panel">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-10 w-full" />
          </div>
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

function CompanyDetailLoading() {
  return (
    <div className="flex flex-col gap-8">
      <Skeleton className="h-4 w-28" />
      <header className="flex items-start gap-4 border-b border-border pb-8 sm:gap-5">
        <Skeleton className="size-16 shrink-0 rounded-sm sm:size-20" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-9 w-64 max-w-full" />
          <Skeleton className="h-4 w-full max-w-xl" />
          <Skeleton className="h-16 w-full max-w-xl" />
        </div>
      </header>
      <Skeleton className="h-48 w-full rounded-xl" />
      <div className="grid gap-10 lg:grid-cols-2">
        {rows(2).map((column) => (
          <div key={column} className="flex flex-col gap-3">
            <Skeleton className="h-6 w-40 border-b border-border pb-3" />
            {rows(3).map((item) => (
              <div key={item} className="flex flex-col gap-2 py-3">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function DashboardLoading() {
  return (
    <div className="flex flex-col gap-7">
      <HeaderSkeleton />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {rows(4).map((item) => (
          <div
            key={item}
            className="flex flex-col justify-between gap-5 rounded-lg border border-border bg-surface p-4 sm:p-5"
          >
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-9 w-12" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(17rem,0.85fr)]">
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <div className="flex items-center justify-between gap-4 border-b border-border pb-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-16" />
          </div>
          {rows(3).map((item) => (
            <div
              key={item}
              className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0"
            >
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-56 max-w-full" />
                <Skeleton className="h-3 w-40 max-w-full" />
              </div>
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    </div>
  );
}

function DealsLoading() {
  return (
    <div className="flex flex-col gap-8">
      <HeaderSkeleton />
      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="grid grid-cols-2 border-b border-border sm:grid-cols-4">
          {rows(4).map((tab) => (
            <div
              key={tab}
              className="flex min-h-12 items-center justify-center"
            >
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        {rows(3).map((card) => (
          <div
            key={card}
            className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-3 w-24" />
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="size-8 rounded-full justify-self-center" />
              <Skeleton className="h-20 w-full" />
            </div>
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

function DetailLoading() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-4 w-40" />
      <HeaderSkeleton />
      <StatsSkeleton />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <CardSkeleton className="h-40" />
        <CardSkeleton className="h-40" />
      </div>
      <CardSkeleton className="h-32" />
    </div>
  );
}

function FormLoading() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton actions={false} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
          <FormFieldsSkeleton />
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Skeleton className="h-10 w-24" />
            <Skeleton className="h-10 w-36" />
          </div>
        </div>
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    </div>
  );
}

function ListLoading() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <Skeleton className="h-10 w-full max-w-sm" />
        <Skeleton className="h-4 w-24" />
      </div>
      <RowsSkeleton count={5} />
    </div>
  );
}

function MarketLoading() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton />
      <div className="grid gap-3 sm:grid-cols-3">
        {rows(3).map((item) => (
          <div
            key={item}
            className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4"
          >
            <Skeleton className="size-9 shrink-0 rounded-md" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-5 w-12" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <Skeleton className="h-11 w-full max-w-md" />
        <Skeleton className="h-10 w-40" />
      </div>
      <RowsSkeleton count={4} height="h-48" />
    </div>
  );
}

function MatchesLoading() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton actions={false} />
      <div className="grid divide-y divide-border rounded-lg border border-border bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {rows(3).map((item) => (
          <div key={item} className="flex items-center gap-3 p-4">
            <Skeleton className="size-9 shrink-0 rounded-md" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-5 w-12" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <Skeleton className="h-10 w-full max-w-sm" />
        <Skeleton className="h-4 w-24" />
      </div>
      <RowsSkeleton count={3} height="h-40" />
    </div>
  );
}

function OnboardingLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-28" />
        <div className="flex gap-2 sm:gap-3">
          {rows(3).map((step) => (
            <div key={step} className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-0.5 w-full" />
              <div className="flex items-center gap-2">
                <Skeleton className="size-5 rounded-full" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-border bg-surface p-6 shadow-panel sm:p-8">
        <FormFieldsSkeleton fields={3} />
      </div>
    </div>
  );
}

function PublicationFormLoading() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton actions={false} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="flex flex-col gap-5">
          <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <FormFieldsSkeleton fields={2} />
          </div>
          <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <FormFieldsSkeleton fields={4} />
          </div>
        </div>
        <Skeleton className="h-[28rem] w-full rounded-lg" />
      </div>
    </div>
  );
}

function TeamLoading() {
  return (
    <div className="flex flex-col gap-8">
      <HeaderSkeleton actions={false} />
      {rows(2).map((section) => (
        <section key={section} className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-3 border-b border-border pb-3">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3 w-6" />
          </div>
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {rows(3).map((item) => (
              <div
                key={item}
                className="flex items-center justify-between gap-4 p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Skeleton className="size-9 shrink-0 rounded-sm" />
                  <div className="flex flex-col gap-2">
                    <Skeleton className="h-4 w-40 max-w-full" />
                    <Skeleton className="h-3 w-56 max-w-full" />
                  </div>
                </div>
                <Skeleton className="h-8 w-24" />
              </div>
            ))}
          </div>
        </section>
      ))}
      <Skeleton className="h-32 w-full rounded-lg" />
    </div>
  );
}

function TermsLoading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3 border-b border-border pb-5">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-10 w-2/3 max-w-md" />
      </div>
      {rows(5).map((section) => (
        <div key={section} className="flex flex-col gap-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}

export function RouteLoading({
  variant = "list",
}: {
  variant?: RouteLoadingVariant;
}) {
  switch (variant) {
    case "account":
      return <AccountLoading />;
    case "auth":
      return <AuthLoading />;
    case "companyDetail":
      return <CompanyDetailLoading />;
    case "dashboard":
      return <DashboardLoading />;
    case "deals":
      return <DealsLoading />;
    case "detail":
      return <DetailLoading />;
    case "form":
      return <FormLoading />;
    case "market":
      return <MarketLoading />;
    case "matches":
      return <MatchesLoading />;
    case "onboarding":
      return <OnboardingLoading />;
    case "publicationForm":
      return <PublicationFormLoading />;
    case "team":
      return <TeamLoading />;
    case "terms":
      return <TermsLoading />;
    default:
      return <ListLoading />;
  }
}
