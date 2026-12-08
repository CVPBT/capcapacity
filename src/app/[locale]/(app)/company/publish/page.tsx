import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ locale: string }>;
};

/** Publicar passou a ser uma ação dentro de Publicações. */
export default async function PublishRedirectPage({ params }: Props) {
  const { locale } = await params;
  redirect(`/${locale}/company/publications`);
}
