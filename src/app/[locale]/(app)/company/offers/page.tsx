import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ locale: string }>;
};

/**
 * A lista de ofertas passou a viver em Publicações, com filtro por tipo.
 * Mantém-se o URL antigo como redirecionamento para não quebrar links.
 */
export default async function MyOffersRedirectPage({ params }: Props) {
  const { locale } = await params;
  redirect(`/${locale}/company/publications?type=offer`);
}
