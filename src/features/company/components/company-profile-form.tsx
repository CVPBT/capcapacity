"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { trpc } from "@/lib/trpc/react";

type CompanyProfile = {
  organizationId: string;
  name: string;
  slug: string;
  role: string;
  profile: {
    description: string | null;
    website: string | null;
    location: string | null;
  } | null;
};

export default function CompanyProfileForm({
  initial,
}: {
  initial: CompanyProfile;
}) {
  const t = useTranslations("Company");
  const router = useRouter();
  const updateProfile = trpc.organization.updateProfile.useMutation();

  const canEdit = initial.role === "owner" || initial.role === "admin";

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(
    initial.profile?.description ?? "",
  );
  const [website, setWebsite] = useState(initial.profile?.website ?? "");
  const [location, setLocation] = useState(initial.profile?.location ?? "");
  const [pending, setPending] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setHasError(false);
    setSaved(false);

    try {
      if (name.trim() !== initial.name) {
        const { error } = await authClient.organization.update({
          organizationId: initial.organizationId,
          data: { name: name.trim() },
        });

        if (error) {
          throw new Error(error.message ?? "update-failed");
        }
      }

      await updateProfile.mutateAsync({
        description: description.trim(),
        website: website.trim(),
        location: location.trim(),
      });

      setSaved(true);
      router.refresh();
    } catch {
      setHasError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-5">
      <fieldset className="flex flex-col gap-5" disabled={!canEdit}>
        <legend className="sr-only">{t("editTitle")}</legend>

        <div className="flex flex-col gap-2">
          <Label htmlFor="companyName">{t("name")}</Label>
          <Input
            id="companyName"
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {t("slugLabel")}: <span className="font-mono">{initial.slug}</span>
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="companyDescription">{t("description")}</Label>
          <Textarea
            id="companyDescription"
            maxLength={2000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("descriptionPlaceholder")}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="companyWebsite">{t("website")}</Label>
            <Input
              id="companyWebsite"
              type="url"
              maxLength={200}
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              placeholder="https://"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="companyLocation">{t("location")}</Label>
            <Input
              id="companyLocation"
              maxLength={200}
              value={location}
              onChange={(event) => setLocation(event.target.value)}
            />
          </div>
        </div>
      </fieldset>

      {!canEdit ? (
        <Alert variant="info" title={t("readOnlyTitle")}>
          {t("readOnlyBody")}
        </Alert>
      ) : null}

      {hasError ? (
        <Alert variant="danger" title={t("errorTitle")}>
          {t("errorBody")}
        </Alert>
      ) : null}

      {saved ? <Alert variant="info" role="status" title={t("saved")} /> : null}

      {canEdit ? (
        <div>
          <Button type="submit" disabled={pending || !name.trim()}>
            {pending ? t("saving") : t("save")}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
