import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ locale: string }>;
};

/**
 * Os negócios passaram para dentro da dashboard da empresa, ao lado das
 * publicações. O URL antigo mantém-se como redirecionamento.
 */
export default async function IntroductionsRedirectPage({ params }: Props) {
  const { locale } = await params;
  redirect(`/${locale}/company/deals`);
}
