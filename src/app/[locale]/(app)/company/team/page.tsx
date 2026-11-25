import { getTranslations } from "next-intl/server";
import TeamManager from "@/features/team/components/team-manager";

export default async function TeamPage() {
  const t = await getTranslations("Team");

  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-2 border-b border-border pb-5">
        <span aria-hidden="true" className="h-0.5 w-10 bg-accent" />
        <h2 className="text-h2">{t("title")}</h2>
        <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>
      </header>
      <TeamManager />
    </section>
  );
}
