import SignUpFlow from "@/features/auth/components/sign-up-flow";

// O registo pode receber `next` (ex.: aceitar um convite depois de criar
// conta); não é uma página estática.
export const instant = false;

type Props = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function SignUpPage({ searchParams }: Props) {
  const { next } = await searchParams;
  const nextPath = Array.isArray(next) ? next[0] : next;

  return <SignUpFlow next={nextPath} />;
}
