"use client";

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Globe,
  LoaderCircle,
  LockKeyhole,
  MapPin,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import { regionForCity } from "@/features/company/regions";
import { authClient } from "@/lib/auth-client";
import { trpc } from "@/lib/trpc/react";
import type { OnboardingCompany } from "../../types";

const CITIES = [
  "Braga",
  "Porto",
  "Guimarães",
  "Aveiro",
  "Coimbra",
  "Leiria",
  "Lisboa",
  "Setúbal",
  "Faro",
  "Viseu",
  "Viana do Castelo",
  "Santarém",
];

const SIZES = ["1-10", "11-50", "51-200", "201-500", "500+"] as const;

const SIZE_LABELS: Record<(typeof SIZES)[number], string> = {
  "1-10": "sizeMicro",
  "11-50": "sizeSmall",
  "51-200": "sizeMedium",
  "201-500": "sizeLarge",
  "500+": "sizeEnterprise",
};

const DRAFT_KEY_PREFIX = "capcapacity:onboarding-company-draft";

type CompanyDraft = {
  name: string;
  companySize: string;
  city: string;
  website: string;
  description: string;
};

type Props = {
  company: OnboardingCompany | null;
  userId: string | null;
  onBack: () => void;
  onSaved: () => void;
};

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function randomSuffix() {
  return Math.random().toString(36).slice(2, 7);
}

function readDraft(draftKey: string): Partial<CompanyDraft> | null {
  try {
    const raw = window.sessionStorage.getItem(draftKey);

    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);

    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function clearDraft(draftKey: string) {
  try {
    window.sessionStorage.removeItem(draftKey);
  } catch {
    // O rascunho é uma conveniência; falhas de storage não bloqueiam o fluxo.
  }
}

export default function CompanyStep({
  company,
  userId,
  onBack,
  onSaved,
}: Props) {
  const t = useTranslations("SignUp");
  const updateProfile = trpc.organization.updateProfile.useMutation();
  const draftKey = `${DRAFT_KEY_PREFIX}:${userId ?? "anon"}`;

  const [organizationId, setOrganizationId] = useState(
    company?.organizationId ?? null,
  );
  const [companyName, setCompanyName] = useState(company?.name ?? "");
  const [companySize, setCompanySize] = useState(company?.companySize ?? "");
  const [city, setCity] = useState(company?.city ?? "");
  const [website, setWebsite] = useState(company?.website ?? "");
  const [description, setDescription] = useState(company?.description ?? "");
  const [draftReady, setDraftReady] = useState(Boolean(company));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ao voltar ao passo sem empresa criada, recupera o que já estava escrito.
  // Com empresa no servidor, os dados do servidor são a fonte de verdade.
  useEffect(() => {
    if (company) {
      setDraftReady(true);
      return;
    }

    const draft = readDraft(draftKey);

    if (draft) {
      if (typeof draft.name === "string") setCompanyName(draft.name);
      if (typeof draft.companySize === "string") {
        setCompanySize(draft.companySize);
      }
      if (typeof draft.city === "string") setCity(draft.city);
      if (typeof draft.website === "string") setWebsite(draft.website);
      if (typeof draft.description === "string") {
        setDescription(draft.description);
      }
    }

    setDraftReady(true);
  }, [company, draftKey]);

  useEffect(() => {
    if (!draftReady || company) {
      return;
    }

    try {
      const draft: CompanyDraft = {
        name: companyName,
        companySize,
        city,
        website,
        description,
      };

      window.sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      // Sem storage, o formulário continua a funcionar durante a sessão.
    }
  }, [
    draftReady,
    company,
    draftKey,
    companyName,
    companySize,
    city,
    website,
    description,
  ]);

  async function createOrganization(name: string) {
    const base = slugify(name) || "empresa";
    let lastError: string | null = null;

    // O slug é único na base de dados. Se colidir, tenta um sufixo curto em
    // vez de mostrar um erro genérico logo no primeiro nome repetido.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const slug =
        attempt === 0 ? base : `${base.slice(0, 42)}-${randomSuffix()}`;

      const { data, error: createError } = await authClient.organization.create(
        { name, slug },
      );

      if (data) {
        return data;
      }

      lastError = createError?.message ?? null;

      // O Better Auth devolve `ORGANIZATION_ALREADY_EXISTS` quando o slug
      // colide (o nome pode ser comum). Nesse caso vale a pena tentar um
      // sufixo; para os restantes erros não insistimos.
      const errorCode = createError?.code;
      const isSlugCollision =
        errorCode === "ORGANIZATION_ALREADY_EXISTS" ||
        errorCode === "ORGANIZATION_SLUG_ALREADY_TAKEN" ||
        /slug/i.test(lastError ?? "");

      if (!isSlugCollision) {
        break;
      }
    }

    throw new Error(lastError ?? "create-failed");
  }

  async function onCompanySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      let id = organizationId;

      if (!id) {
        const created = await createOrganization(companyName.trim());
        id = created.id;
        setOrganizationId(id);
      }

      const { error: activeError } = await authClient.organization.setActive({
        organizationId: id,
      });

      if (activeError) {
        throw new Error(activeError.message ?? "active-failed");
      }

      if (!company || companyName.trim() !== company.name) {
        const { error: updateError } = await authClient.organization.update({
          organizationId: id,
          data: { name: companyName.trim() },
        });

        if (updateError) {
          throw new Error(updateError.message ?? "update-failed");
        }
      }

      await updateProfile.mutateAsync({
        description: description.trim(),
        website: website.trim(),
        city: city.trim(),
        region: regionForCity(city) ?? null,
        metadata: {
          companySize: companySize || undefined,
          country: "PT",
        },
      });

      clearDraft(draftKey);
      onSaved();
    } catch {
      setError(t("companyError"));
    } finally {
      setPending(false);
    }
  }

  const cityOptions =
    company?.city && !CITIES.includes(company.city)
      ? [company.city, ...CITIES]
      : CITIES;

  return (
    <div className="flex flex-col gap-5">
      <AuthPageHeader
        title={t("companyTitle")}
        description={company ? t("companyEditSubtitle") : t("companySubtitle")}
      />

      <form
        onSubmit={onCompanySubmit}
        className="flex flex-col gap-4"
        aria-busy={pending}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="onboarding-company-name">{t("companyName")}</Label>
          <div className="relative">
            <Building2
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="onboarding-company-name"
              required
              maxLength={100}
              autoComplete="organization"
              className="pl-9"
              placeholder={t("companyNamePlaceholder")}
              value={companyName}
              onChange={(event) => setCompanyName(event.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="onboarding-company-size">{t("companySize")}</Label>
            <Select
              id="onboarding-company-size"
              value={companySize}
              onChange={(event) => setCompanySize(event.target.value)}
            >
              <option value="">{t("companySizePlaceholder")}</option>
              {SIZES.map((size) => (
                <option key={size} value={size}>
                  {t(SIZE_LABELS[size])}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="onboarding-company-city">{t("location")}</Label>
            <div className="relative">
              <MapPin
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Select
                id="onboarding-company-city"
                required
                className="pl-9"
                value={city}
                onChange={(event) => setCity(event.target.value)}
              >
                <option value="">{t("locationPlaceholder")}</option>
                {cityOptions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="onboarding-company-website">{t("website")}</Label>
            <div className="relative">
              <Globe
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="onboarding-company-website"
                className="pl-9"
                maxLength={200}
                inputMode="url"
                autoComplete="url"
                placeholder={t("websitePlaceholder")}
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="onboarding-company-description">
              {t("companyDescription")}
            </Label>
            <Textarea
              id="onboarding-company-description"
              maxLength={2000}
              placeholder={t("companyDescriptionPlaceholder")}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("companyDescriptionHint")}
            </p>
          </div>
        </div>

        {error ? <Alert variant="danger" title={error} /> : null}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onBack}
            disabled={pending}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t("back")}
          </Button>

          <Button
            type="submit"
            size="lg"
            className="flex-1"
            disabled={pending || !companyName.trim()}
          >
            {pending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
              />
            ) : null}
            {pending ? t("companySaving") : t("companySave")}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>

        <p className="flex items-center gap-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
          <LockKeyhole aria-hidden="true" className="size-3.5" />
          {t("companyPrivacy")}
        </p>
      </form>
    </div>
  );
}
