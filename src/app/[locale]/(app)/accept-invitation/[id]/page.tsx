import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import AcceptInvitation from "@/features/team/components/accept-invitation";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export default async function AcceptInvitationPage({ params }: Props) {
  const t = await getTranslations("Team");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("acceptTitle")}</h1>
      <Suspense
        fallback={
          <div className="h-10 w-40 animate-pulse rounded-md bg-neutral-100" />
        }
      >
        <AcceptButton params={params} />
      </Suspense>
    </div>
  );
}

async function AcceptButton({ params }: Props) {
  const { id } = await params;
  return <AcceptInvitation invitationId={id} />;
}
