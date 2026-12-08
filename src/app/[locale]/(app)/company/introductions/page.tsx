import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ locale: string }>;
};

/**
 * Os negócios passaram a viver em /company/deals.
 * Mantém-se o URL antigo como redirecionamento para não quebrar links.
 */
export default async function CompanyIntroductionsRedirectPage({
  params,
}: Props) {
  const { locale } = await params;
  redirect(`/${locale}/company/deals`);
}
