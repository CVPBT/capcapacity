import { getTranslations } from "next-intl/server";
import TeamManager from "@/features/team/components/team-manager";

export default async function TeamPage() {
  const t = await getTranslations("Team");

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-h3">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <TeamManager />
    </section>
  );
}
