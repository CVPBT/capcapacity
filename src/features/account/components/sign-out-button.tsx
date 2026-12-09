"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

export default function SignOutButton() {
  const t = useTranslations("Auth");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();

  function onSignOut() {
    startTransition(async () => {
      // Nunca deixar dados de intros/deals de outra conta no cache do
      // separador. Limpa antes e depois de terminar a sessão.
      await queryClient.cancelQueries();
      queryClient.clear();
      await authClient.signOut();
      queryClient.clear();
      router.push("/sign-in");
      router.refresh();
    });
  }

  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={onSignOut}>
      {pending ? t("signingOut") : t("signOut")}
    </Button>
  );
}
