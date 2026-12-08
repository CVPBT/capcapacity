import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ locale: string }>;
};

/**
 * As introduções passaram para dentro da dashboard da empresa, ao lado das
 * publicações. O URL antigo mantém-se como redirecionamento.
 */
export default async function IntroductionsRedirectPage({ params }: Props) {
  const { locale } = await params;
  redirect(`/${locale}/company/introductions`);
}
