"use client";

import { Tabs } from "@base-ui/react/tabs";
import { cn } from "cn";
import {
  Building2,
  Check,
  Globe2,
  Mail,
  MapPin,
  Minus,
  RotateCcw,
  Save,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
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
import { trpc } from "@/lib/trpc/react";

type CompanyProfile = {
  organizationId: string;
  name: string;
  role: string;
  profile: {
    description: string | null;
    website: string | null;
    city: string | null;
    region: string | null;
  } | null;
  metadata: Record<string, unknown>;
};

type SectionId = "profile" | "contact";

type ChecklistItem = {
  key: string;
  label: string;
  done: boolean;
  tab: SectionId;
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

const progressSegments = Array.from(
  { length: 10 },
  (_, index) => `segment-${index + 1}`,
);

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

function sameValues(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }

  const sortedA = [...a].sort();
  const sortedB = [...b].sort();

  return sortedA.every((value, index) => value === sortedB[index]);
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

  const initialValues = useMemo(
    () => ({
      name: initial.name,
      description: initial.profile?.description ?? "",
      website: initial.profile?.website ?? "",
      city: initial.profile?.city ?? "",
      region: initial.profile?.region ?? "",
      companySize: readText(initial.metadata, "companySize"),
      country: readCountry(initial.metadata),
      nif: readText(initial.metadata, "nif"),
      cae: readText(initial.metadata, "cae"),
      contactName: readText(initial.metadata, "contactName"),
      contactEmail: readText(initial.metadata, "contactEmail"),
      contactPhone: readText(initial.metadata, "contactPhone"),
      certifications: readArray(initial.metadata, "certifications"),
    }),
    [initial],
  );

  const [name, setName] = useState(initialValues.name);
  const [description, setDescription] = useState(initialValues.description);
  const [website, setWebsite] = useState(initialValues.website);
  const [city, setCity] = useState(initialValues.city);
  const [region, setRegion] = useState(initialValues.region);
  const [companySize, setCompanySize] = useState(initialValues.companySize);
  const [country, setCountry] = useState(initialValues.country);
  const regions = useMemo(
    () => regionOptions(country, locale),
    [country, locale],
  );
  const [nif, setNif] = useState(initialValues.nif);
  const [cae, setCae] = useState(initialValues.cae);
  const [contactName, setContactName] = useState(initialValues.contactName);
  const [contactEmail, setContactEmail] = useState(initialValues.contactEmail);
  const [contactPhone, setContactPhone] = useState(initialValues.contactPhone);
  const [certifications, setCertifications] = useState<string[]>(
    initialValues.certifications,
  );
  const [pending, setPending] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<SectionId>("profile");

  const dirty =
    name !== initialValues.name ||
    description !== initialValues.description ||
    website !== initialValues.website ||
    city !== initialValues.city ||
    region !== initialValues.region ||
    companySize !== initialValues.companySize ||
    country !== initialValues.country ||
    nif !== initialValues.nif ||
    cae !== initialValues.cae ||
    contactName !== initialValues.contactName ||
    contactEmail !== initialValues.contactEmail ||
    contactPhone !== initialValues.contactPhone ||
    !sameValues(certifications, initialValues.certifications);

  useEffect(() => {
    if (dirty) {
      setSaved(false);
    }
  }, [dirty]);

  const completeness =
    (description.trim() ? 25 : 0) +
    (city.trim() ? 15 : 0) +
    (website.trim() ? 15 : 0) +
    (companySize ? 15 : 0) +
    (contactName.trim() || contactEmail.trim() ? 10 : 0) +
    (certifications.length > 0 ? 10 : 0) +
    (nif.trim() || cae.trim() ? 10 : 0);

  const checklist: ChecklistItem[] = [
    {
      key: "description",
      label: t("description"),
      done: description.trim().length > 0,
      tab: "profile",
    },
    {
      key: "companySize",
      label: t("companySize"),
      done: companySize.length > 0,
      tab: "profile",
    },
    {
      key: "city",
      label: t("city"),
      done: city.trim().length > 0,
      tab: "profile",
    },
    {
      key: "website",
      label: t("website"),
      done: website.trim().length > 0,
      tab: "contact",
    },
    {
      key: "contact",
      label: t("contactShort"),
      done: Boolean(contactName.trim() || contactEmail.trim()),
      tab: "contact",
    },
    {
      key: "certifications",
      label: t("certificationsTitle"),
      done: certifications.length > 0,
      tab: "profile",
    },
    {
      key: "fiscal",
      label: t("fiscalTitle"),
      done: Boolean(nif.trim() || cae.trim()),
      tab: "contact",
    },
  ];
  const doneCount = checklist.filter((item) => item.done).length;
  const pendingChecklist = checklist.filter((item) => !item.done);

  const countryLabel =
    countries.find((option) => option.code === country)?.name ?? "";
  const regionLabel =
    regions.find((option) => option.code === region)?.name ?? region;
  const locationLabel = [city.trim(), regionLabel, countryLabel]
    .filter(Boolean)
    .join(" · ");
  const websiteLabel = website
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  const roleLabel = teamT(`roles.${initial.role}` as "roles.owner");
  const tabs: Array<{
    value: SectionId;
    label: string;
    icon: typeof Building2;
  }> = [
    { value: "profile", label: t("tabProfile"), icon: Building2 },
    { value: "contact", label: t("tabContact"), icon: Mail },
  ];

  const filledSegments = Math.round(completeness / 10);

  function toggleCertification(value: string) {
    setCertifications((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  function resetChanges() {
    setName(initialValues.name);
    setDescription(initialValues.description);
    setWebsite(initialValues.website);
    setCity(initialValues.city);
    setRegion(initialValues.region);
    setCompanySize(initialValues.companySize);
    setCountry(initialValues.country);
    setNif(initialValues.nif);
    setCae(initialValues.cae);
    setContactName(initialValues.contactName);
    setContactEmail(initialValues.contactEmail);
    setContactPhone(initialValues.contactPhone);
    setCertifications(initialValues.certifications);
    setHasError(false);
    setSaved(false);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setHasError(false);
    setSaved(false);

    try {
      if (name.trim() !== initialValues.name) {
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

      // Alinhar o estado local com o que fica guardado no servidor para que
      // `dirty` volte a falso depois do refresh.
      setName(name.trim());
      setDescription(description.trim());
      setWebsite(website.trim());
      setCity(city.trim());
      setNif(nif.trim());
      setCae(cae.trim());
      setContactName(contactName.trim());
      setContactEmail(contactEmail.trim());
      setContactPhone(contactPhone.trim());

      setSaved(true);
      router.refresh();
    } catch {
      setHasError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-2 border-b border-border pb-4">
        <h2 className="text-h2 text-balance">{t("editTitle")}</h2>
      </header>

      {!canEdit ? (
        <Alert variant="info" title={t("readOnlyTitle")}>
          {t("readOnlyBody")}
        </Alert>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <form
          id="company-profile-form"
          onSubmit={onSubmit}
          className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-border border-t-2 border-t-primary bg-surface shadow-xs"
          aria-busy={pending}
        >
          <Tabs.Root
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as SectionId)}
            className="flex min-w-0 flex-1 flex-col"
          >
            <Tabs.List
              aria-label={t("sectionsLabel")}
              className="grid grid-cols-2 border-b border-border"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;

                return (
                  <Tabs.Tab
                    key={tab.value}
                    value={tab.value}
                    className="relative flex min-h-12 w-full min-w-0 items-center justify-center gap-2 px-3 text-sm font-medium text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:origin-center after:scale-x-0 after:bg-border-strong after:transition-transform after:content-[''] hover:text-foreground hover:after:scale-x-100 data-[active]:text-foreground data-[active]:after:scale-x-100 data-[active]:after:bg-primary"
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-4 shrink-0"
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{tab.label}</span>
                  </Tabs.Tab>
                );
              })}
            </Tabs.List>

            <fieldset
              className="flex min-w-0 flex-1 flex-col"
              disabled={!canEdit}
            >
              <legend className="sr-only">{t("editTitle")}</legend>

              <Tabs.Panel
                value="profile"
                className="flex min-w-0 flex-1 flex-col gap-4 px-5 py-5 sm:px-6"
              >
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_11rem] md:items-start">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="companyName">{t("name")}</Label>
                    <Input
                      id="companyName"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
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
                </div>

                <div
                  className={cn(
                    "grid gap-4",
                    regions.length > 0 ? "sm:grid-cols-3" : "sm:grid-cols-2",
                  )}
                >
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
                </div>

                <div className="flex flex-col gap-4 border-t border-border pt-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <Label htmlFor="companyDescription">
                        {t("description")}
                      </Label>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "text-xs tabular-nums",
                          description.length > 1800
                            ? "text-warning"
                            : "text-muted-foreground",
                        )}
                      >
                        {description.length}/2000
                      </span>
                    </div>
                    <Textarea
                      id="companyDescription"
                      maxLength={2000}
                      rows={5}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder={t("descriptionPlaceholder")}
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <span id="certifications-label" className="label-tech">
                      {t("certificationsTitle")}
                    </span>
                    <fieldset
                      aria-labelledby="certifications-label"
                      className="flex min-w-0 flex-wrap gap-2"
                    >
                      {certificationOptions.map((certification) => {
                        const checked = certifications.includes(certification);

                        return (
                          <label
                            key={certification}
                            className={cn(
                              "flex min-h-10 cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm font-medium transition-colors select-none has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/35 has-[:focus-visible]:outline-none",
                              checked
                                ? "border-primary/40 bg-primary-muted/45 text-foreground"
                                : "border-border bg-surface text-muted-foreground",
                              canEdit &&
                                !checked &&
                                "hover:border-border-strong hover:text-foreground",
                              !canEdit && "cursor-not-allowed opacity-60",
                            )}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={checked}
                              onChange={() =>
                                toggleCertification(certification)
                              }
                            />
                            <span
                              aria-hidden="true"
                              className={cn(
                                "grid size-4 shrink-0 place-items-center rounded-[3px] border transition-colors",
                                checked
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border-strong bg-surface",
                              )}
                            >
                              {checked ? (
                                <Check className="size-3" strokeWidth={3} />
                              ) : null}
                            </span>
                            {certification}
                          </label>
                        );
                      })}
                    </fieldset>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t("certificationsHint")}
                      </p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {t("selectedCertifications", {
                          count: certifications.length,
                        })}
                      </p>
                    </div>
                  </div>
                </div>
              </Tabs.Panel>

              <Tabs.Panel
                value="contact"
                className="flex min-w-0 flex-1 flex-col gap-4 px-5 py-5 sm:px-6"
              >
                <div className="flex flex-col gap-4">
                  <span className="label-tech">{t("contactShort")}</span>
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
                        onChange={(event) =>
                          setContactEmail(event.target.value)
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <Label htmlFor="contactPhone">{t("contactPhone")}</Label>
                      <Input
                        id="contactPhone"
                        maxLength={40}
                        value={contactPhone}
                        onChange={(event) =>
                          setContactPhone(event.target.value)
                        }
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
                </div>

                <div className="flex flex-col gap-4 border-t border-border pt-4">
                  <span className="label-tech">{t("fiscalTitle")}</span>
                  <div className="grid gap-4 sm:grid-cols-2">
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
                </div>
              </Tabs.Panel>
            </fieldset>
          </Tabs.Root>

          {canEdit || hasError || saved ? (
            <div className="flex flex-col gap-3 border-t border-border bg-surface-subtle/35 px-5 py-4 sm:px-6">
              {hasError ? (
                <Alert variant="danger" title={t("errorTitle")}>
                  {t("errorBody")}
                </Alert>
              ) : null}

              {saved ? (
                <Alert variant="success" role="status" title={t("saved")} />
              ) : null}

              {canEdit ? (
                <div className="flex flex-col gap-2 sm:flex-row-reverse sm:items-center sm:justify-between">
                  <Button
                    type="submit"
                    size="lg"
                    className="w-full sm:w-auto"
                    disabled={pending || !name.trim() || !dirty}
                  >
                    <Save aria-hidden="true" className="size-4" />
                    {pending ? t("saving") : t("save")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="lg"
                    className="w-full sm:w-auto"
                    onClick={resetChanges}
                    disabled={pending || !dirty}
                  >
                    <RotateCcw aria-hidden="true" className="size-4" />
                    {t("reset")}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </form>

        <aside className="flex min-w-0 flex-col">
          <section className="flex h-full flex-col overflow-hidden rounded-lg border border-border border-t-2 border-t-primary bg-surface shadow-xs">
            <ProfilePreview
              name={name}
              roleLabel={roleLabel}
              locationLabel={locationLabel}
              websiteLabel={websiteLabel}
              description={description}
              certifications={certifications}
            />

            <section
              aria-labelledby="profile-completeness-title"
              className="flex flex-col gap-3 border-t border-border px-4 py-4"
            >
              <div className="flex items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h2 id="profile-completeness-title" className="label-tech">
                    {t("profileCompleteness")}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t("completeSteps", {
                      done: doneCount,
                      total: checklist.length,
                    })}
                  </p>
                </div>
                <span className="font-heading text-3xl leading-none font-semibold tabular-nums">
                  {completeness}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completeness}
                aria-label={t("profileCompleteness")}
                className="flex gap-1"
              >
                {progressSegments.map((segment, index) => (
                  <span
                    key={segment}
                    aria-hidden="true"
                    className={cn(
                      "h-1.5 flex-1 rounded-[1px]",
                      index < filledSegments ? "bg-primary" : "bg-border",
                    )}
                  />
                ))}
              </div>

              {pendingChecklist.length > 0 ? (
                <ul className="flex flex-col">
                  {pendingChecklist.map((item) => (
                    <li
                      key={item.key}
                      className="border-t border-border first:border-t-0"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveTab(item.tab)}
                        className={cn(
                          "group flex min-h-8 w-full items-center gap-2.5 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:text-primary hover:underline hover:underline-offset-4",
                          item.tab === activeTab && "text-primary",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="grid size-3.5 shrink-0 place-items-center rounded-full border border-border-strong bg-surface text-muted-foreground"
                        >
                          <Minus className="size-2" strokeWidth={2.5} />
                        </span>
                        <span className="truncate">{item.label}</span>
                        <span className="sr-only">{t("fieldPending")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 rounded-sm border border-success/25 bg-success-subtle px-3 py-2.5 text-xs text-success">
                  <Check
                    aria-hidden="true"
                    className="size-3.5 shrink-0"
                    strokeWidth={2.5}
                  />
                  {t("completeBody")}
                </p>
              )}

              <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
                {t("profileCompletenessHint")}
              </p>
            </section>

            <p className="mt-auto border-t border-border bg-surface-subtle/60 px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">
              {t("previewNote")}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function ProfilePreview({
  name,
  roleLabel,
  locationLabel,
  websiteLabel,
  description,
  certifications,
}: {
  name: string;
  roleLabel: string;
  locationLabel: string;
  websiteLabel: string;
  description: string;
  certifications: string[];
}) {
  const t = useTranslations("Company");
  const trimmedName = name.trim();
  const initials = monogram(trimmedName) || "?";

  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <h2 id="company-preview-title" className="label-tech">
          {t("previewTitle")}
        </h2>
        <Badge variant="outline">{roleLabel}</Badge>
      </div>

      <div className="flex flex-col gap-3.5 px-4 py-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-primary font-heading text-sm font-semibold text-primary-foreground">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="text-lg leading-snug font-semibold break-words">
              {trimmedName || t("previewUntitled")}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          <p className="flex items-start gap-2">
            <MapPin
              aria-hidden="true"
              className="mt-px size-3.5 shrink-0 text-primary"
              strokeWidth={1.75}
            />
            <span className="min-w-0">
              {locationLabel || t("previewNoLocation")}
            </span>
          </p>
          {websiteLabel ? (
            <p className="flex items-start gap-2">
              <Globe2
                aria-hidden="true"
                className="mt-px size-3.5 shrink-0 text-primary"
                strokeWidth={1.75}
              />
              <span className="truncate">{websiteLabel}</span>
            </p>
          ) : null}
        </div>

        <p
          className={cn(
            "border-t border-border pt-3 text-xs leading-relaxed",
            description.trim()
              ? "line-clamp-3 whitespace-pre-line text-muted-foreground"
              : "text-muted-foreground",
          )}
        >
          {description.trim() ? description : t("previewNoDescription")}
        </p>

        {certifications.length > 0 ? (
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <p className="label-tech">{t("certificationsTitle")}</p>
            <div
              className="flex flex-nowrap items-center gap-1.5 overflow-hidden"
              title={certifications.join(" · ")}
            >
              {certifications.slice(0, 3).map((certification) => (
                <Badge
                  key={certification}
                  variant="outline"
                  className="px-1.5 text-[0.6875rem]"
                >
                  {certification}
                </Badge>
              ))}
              {certifications.length > 3 ? (
                <Badge variant="neutral" className="px-1.5 text-[0.6875rem]">
                  +{certifications.length - 3}
                </Badge>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
