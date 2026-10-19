import { getTranslations } from "next-intl/server";
import TeamManager from "@/features/team/components/team-manager";

export default async function TeamPage() {
  const t = await getTranslations("Team");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <TeamManager />
    </div>
  );
}
