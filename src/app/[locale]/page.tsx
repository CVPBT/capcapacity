import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";

export const instant = false;

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ locale: string }>;
};

// A app não serve a landing page. A raiz encaminha para o login ou para a
// empresa ativa; a homepage pública vive em capcapacity.com.
export default async function AppEntryPage({ params }: Props) {
  const { locale } = await params;
  const session = await getSession();

  redirect(session?.user ? `/${locale}/company` : `/${locale}/sign-in`);
}
