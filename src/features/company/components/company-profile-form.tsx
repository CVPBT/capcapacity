"use client";

import {
  BadgeCheck,
  Building2,
  LockKeyhole,
  Mail,
  Save,
  ShieldCheck,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { countryOptions } from "@/features/company/countries";
import {
  regionBelongsToCountry,
  regionOptions,
} from "@/features/company/regions";
import { monogram } from "@/features/listings/format";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { DEMO_MODE } from "@/lib/demo";
import { trpc } from "@/lib/trpc/react";

type CompanyProfile = {
  organizationId: string;
  name: string;
  slug: string;
  role: string;
  profile: {
    description: string | null;
    website: string | null;
    city: string | null;
    region: string | null;
  } | null;
  metadata: Record<string, unknown>;
};

const certificationOptions = [
  "ISO 9001",
  "AS9100",
  "ISO 14001",
  "IATF 16949",
  "ISO 22000",
  "HACCP",
  "GDP",
  "IFS",
  "BRCGS",
];

function readText(metadata: Record<string, unknown>, key: string): string {
  const value = metadata[key];

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return "";
}

function readArray(metadata: Record<string, unknown>, key: string): string[] {
  const value = metadata[key];
  return Array.isArray(value) ? value.map(String) : [];
}

function readCountry(metadata: Record<string, unknown>): string {
  const value = readText(metadata, "country").trim().toUpperCase();
  return value.length === 2 && /^[A-Z]{2}$/.test(value) ? value : "";
}

export default function CompanyProfileForm({
  initial,
}: {
  initial: CompanyProfile;
}) {
  const t = useTranslations("Company");
  const teamT = useTranslations("Team");
  const locale = useLocale();
  const router = useRouter();
  const updateProfile = trpc.organization.updateProfile.useMutation();
  const countries = useMemo(() => countryOptions(locale), [locale]);

  const canEdit = initial.role === "owner" || initial.role === "admin";

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(
    initial.profile?.description ?? "",
  );
  const [website, setWebsite] = useState(initial.profile?.website ?? "");
  const [city, setCity] = useState(initial.profile?.city ?? "");
  const [region, setRegion] = useState(initial.profile?.region ?? "");
  const [sector, setSector] = useState(readText(initial.metadata, "sector"));
  const [companySize, setCompanySize] = useState(
    readText(initial.metadata, "companySize"),
  );
  const [country, setCountry] = useState(readCountry(initial.metadata));
  const regions = useMemo(
    () => regionOptions(country, locale),
    [country, locale],
  );
  const [nif, setNif] = useState(readText(initial.metadata, "nif"));
  const [cae, setCae] = useState(readText(initial.metadata, "cae"));
  const [contactName, setContactName] = useState(
    readText(initial.metadata, "contactName"),
  );
  const [contactEmail, setContactEmail] = useState(
    readText(initial.metadata, "contactEmail"),
  );
  const [contactPhone, setContactPhone] = useState(
    readText(initial.metadata, "contactPhone"),
  );
  const [certifications, setCertifications] = useState<string[]>(
    readArray(initial.metadata, "certifications"),
  );
  const [pending, setPending] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [saved, setSaved] = useState(false);

  const completeness =
    (description ? 20 : 0) +
    (city ? 15 : 0) +
    (website ? 10 : 0) +
    (sector ? 15 : 0) +
    (companySize ? 10 : 0) +
    (contactName || contactEmail ? 10 : 0) +
    (certifications.length > 0 ? 10 : 0) +
    (nif || cae ? 10 : 0);

  function toggleCertification(value: string) {
    setCertifications((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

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
        city: city.trim(),
        region: region || null,
        metadata: {
          sector: sector || undefined,
          companySize: companySize || undefined,
          country: country || undefined,
          nif: nif.trim() || undefined,
          cae: cae.trim() || undefined,
          contactName: contactName.trim() || undefined,
          contactEmail: contactEmail.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          certifications: certifications.length ? certifications : undefined,
        },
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
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="max-w-[24ch] text-h1 text-balance">
            {t("editTitle")}
          </h2>
        </div>

        {canEdit ? (
          <Button
            type="submit"
            form="company-profile-form"
            disabled={pending || !name.trim()}
          >
            <Save aria-hidden="true" className="size-4" />
            {pending ? t("saving") : t("save")}
          </Button>
        ) : null}
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <form
          id="company-profile-form"
          onSubmit={onSubmit}
          className="flex min-w-0 flex-col gap-4"
          aria-busy={pending}
        >
          <fieldset className="flex min-w-0 flex-col gap-2" disabled={!canEdit}>
            <legend className="sr-only">{t("editTitle")}</legend>

            <Section
              icon={Building2}
              title={t("identityTitle")}
              description={t("identityBody")}
            >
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
                  {t("slugLabel")}:{" "}
                  <span className="font-mono">{initial.slug}</span>
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="companySector">{t("sector")}</Label>
                  <Select
                    id="companySector"
                    value={sector}
                    onChange={(event) => setSector(event.target.value)}
                  >
                    <option value="">{t("sectorPlaceholder")}</option>
                    <option value="cnc">{t("sectorCnc")}</option>
                    <option value="storage">{t("sectorStorage")}</option>
                    <option value="equipment">{t("sectorEquipment")}</option>
                    <option value="other">{t("sectorOther")}</option>
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="companySize">{t("companySize")}</Label>
                  <Select
                    id="companySize"
                    value={companySize}
                    onChange={(event) => setCompanySize(event.target.value)}
                  >
                    <option value="">{t("companySizePlaceholder")}</option>
                    <option value="1-10">{t("sizeMicro")}</option>
                    <option value="11-50">{t("sizeSmall")}</option>
                    <option value="51-200">{t("sizeMedium")}</option>
                    <option value="201-500">{t("sizeLarge")}</option>
                    <option value="500+">{t("sizeEnterprise")}</option>
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="companyCountry">{t("country")}</Label>
                  <Select
                    id="companyCountry"
                    value={country}
                    onChange={(event) => {
                      const nextCountry = event.target.value;
                      setCountry(nextCountry);

                      if (
                        region &&
                        !regionBelongsToCountry(region, nextCountry)
                      ) {
                        setRegion("");
                      }
                    }}
                  >
                    <option value="">{t("countryPlaceholder")}</option>
                    {countries.map((option) => (
                      <option key={option.code} value={option.code}>
                        {option.name}
                      </option>
                    ))}
                  </Select>
                </div>

                {regions.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="companyRegion">{t("region")}</Label>
                    <Select
                      id="companyRegion"
                      value={region}
                      onChange={(event) => setRegion(event.target.value)}
                    >
                      <option value="">{t("regionPlaceholder")}</option>
                      {regions.map((option) => (
                        <option key={option.code} value={option.code}>
                          {option.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}

                <div className="flex flex-col gap-2">
                  <Label htmlFor="companyCity">{t("city")}</Label>
                  <Input
                    id="companyCity"
                    maxLength={200}
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                  />
                </div>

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
              </div>
            </Section>

            <Section
              icon={BadgeCheck}
              title={t("profileSectionTitle")}
              description={t("profileSectionBody")}
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor="companyDescription">{t("description")}</Label>
                <Textarea
                  id="companyDescription"
                  maxLength={2000}
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={t("descriptionPlaceholder")}
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="label-tech">{t("certificationsTitle")}</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {certificationOptions.map((certification) => (
                    <label
                      key={certification}
                      className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={certifications.includes(certification)}
                        onChange={() => toggleCertification(certification)}
                      />
                      {certification}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("certificationsHint")}
                </p>
              </div>
            </Section>

            <Section
              icon={Mail}
              title={t("contactFiscalTitle")}
              description={t("contactFiscalBody")}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="contactName">{t("contactName")}</Label>
                  <Input
                    id="contactName"
                    maxLength={120}
                    value={contactName}
                    onChange={(event) => setContactName(event.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="contactEmail">{t("contactEmail")}</Label>
                  <Input
                    id="contactEmail"
                    type="email"
                    maxLength={200}
                    value={contactEmail}
                    onChange={(event) => setContactEmail(event.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="contactPhone">{t("contactPhone")}</Label>
                  <Input
                    id="contactPhone"
                    maxLength={40}
                    value={contactPhone}
                    onChange={(event) => setContactPhone(event.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="companyNif">{t("nif")}</Label>
                  <Input
                    id="companyNif"
                    maxLength={20}
                    value={nif}
                    onChange={(event) => setNif(event.target.value)}
                    placeholder={t("nifPlaceholder")}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="companyCae">{t("cae")}</Label>
                  <Input
                    id="companyCae"
                    maxLength={20}
                    value={cae}
                    onChange={(event) => setCae(event.target.value)}
                    placeholder={t("caePlaceholder")}
                  />
                </div>
              </div>

              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <LockKeyhole aria-hidden="true" className="size-3.5" />
                {t("contactPrivacy")}
              </p>
            </Section>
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

          {saved ? (
            <Alert variant="info" role="status" title={t("saved")} />
          ) : null}

          {canEdit ? (
            <div>
              <Button
                type="submit"
                size="lg"
                disabled={pending || !name.trim()}
              >
                {pending ? t("saving") : t("save")}
              </Button>
            </div>
          ) : null}
        </form>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-xs">
            <div className="flex items-start gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-md bg-primary font-heading text-sm font-semibold text-primary-foreground">
                {monogram(initial.name)}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-h3">{initial.name}</h2>
                <p className="truncate text-xs text-muted-foreground">
                  {initial.slug}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {DEMO_MODE ? (
                <Badge variant="success">
                  <ShieldCheck aria-hidden="true" className="size-3" />
                  {t("verified")}
                </Badge>
              ) : null}
              <Badge variant="outline">
                {teamT(`roles.${initial.role}` as "roles.owner")}
              </Badge>
            </div>

            <div className="border-t border-border pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {t("profileCompleteness")}
                </span>
                <span className="font-medium tabular-nums">
                  {completeness}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completeness}
                aria-label={t("profileCompleteness")}
                className="mt-2 h-1.5 overflow-hidden rounded-sm bg-surface-subtle"
              >
                <span
                  className="block h-full bg-primary"
                  style={{ width: `${completeness}%` }}
                />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {t("profileCompletenessHint")}
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof Building2;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-5 border-t border-border py-7 first:border-t-0 first:pt-0 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-surface text-primary">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-h3">{title}</h3>
          <p className="mt-1 max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}
