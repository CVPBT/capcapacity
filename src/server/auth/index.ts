import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import { env, isEmailVerificationRequired } from "@/env";
import { ac, roles } from "@/lib/auth/access";
import { trustedOrigins } from "@/lib/auth/origins";
import { EMAIL_VERIFICATION_ENABLED } from "@/lib/auth/verification";
import { getPrisma } from "@/server/db/client";
import {
  normalizeEmailLocale,
  renderInvitationEmail,
  renderPasswordResetEmail,
  renderVerificationEmail,
  resolveInvitationLocale,
  sendEmail,
} from "@/server/platform/email";

const appUrl = (
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.BETTER_AUTH_URL ??
  "http://localhost:3000"
).replace(/\/+$/, "");

// Restrição atual do produto: uma empresa por utilizador.
async function userHasOrganization(userId: string): Promise<boolean> {
  const memberships = await getPrisma().member.count({ where: { userId } });
  return memberships > 0;
}

// Apagar a conta não pode deixar empresas órfãs: se for o último membro, a
// empresa (e publicações) é eliminada; se houver mais membros, garante que
// fica pelo menos um `owner`.
async function releaseOrganizations(userId: string): Promise<void> {
  const db = getPrisma();
  const memberships = await db.member.findMany({
    where: { userId },
    select: {
      role: true,
      organization: {
        select: {
          id: true,
          members: {
            where: { userId: { not: userId } },
            select: { id: true, role: true },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  for (const membership of memberships) {
    const { organization } = membership;

    if (organization.members.length === 0) {
      // Retenção: deals, eventos, reviews e faturas de comissão não podem
      // desaparecer em cascata com a organização. Bloquear a eliminação
      // automática e deixar a remoção para um processo administrativo.
      const managedDealCount = await db.deal.count({
        where: {
          OR: [
            { buyerOrganizationId: organization.id },
            { supplierOrganizationId: organization.id },
          ],
        },
      });

      if (managedDealCount > 0) {
        throw new APIError("CONFLICT", {
          message:
            "Esta empresa tem negócios geridos e não pode ser eliminada automaticamente. Contacte o suporte.",
        });
      }

      await db.organization.delete({ where: { id: organization.id } });
      continue;
    }

    const hasOwner = organization.members.some(
      (member) => member.role === "owner",
    );

    if (membership.role === "owner" && !hasOwner) {
      const successor =
        organization.members.find((member) => member.role === "admin") ??
        organization.members[0];

      if (successor) {
        await db.member.update({
          where: { id: successor.id },
          data: { role: "owner" },
        });
      }
    }
  }
}

// Access control das organizações: papéis e permissões (`owner`, `admin`,
// `member`, `viewer`) definidos em `@/lib/auth/access`.

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? appUrl,
  trustedOrigins,

  database: prismaAdapter(getPrisma(), { provider: "postgresql" }),

  // O E2E cria várias contas/organizações no mesmo processo e IP; o limite
  // de auth do Better Auth tornaria a suite dependente da ordem/execuções.
  // Em produção e dev normal continua ligado.
  rateLimit: {
    enabled: process.env.E2E !== "true",
  },

  emailAndPassword: {
    enabled: true,
    // Produção exige verificação; dev/test não bloqueia (override por env).
    // O interruptor temporário desliga a exigência em qualquer ambiente.
    requireEmailVerification:
      EMAIL_VERIFICATION_ENABLED && isEmailVerificationRequired(env),
    sendResetPassword: async ({ user, url }) => {
      const locale = normalizeEmailLocale(
        (user as { locale?: string | null }).locale,
      );
      const email = renderPasswordResetEmail({
        locale,
        name: user.name,
        url,
      });

      await sendEmail({ to: user.email, ...email });
    },
  },

  emailVerification: {
    sendOnSignUp: EMAIL_VERIFICATION_ENABLED,
    // O link do email confirma a conta e inicia sessão. O callback leva a
    // pessoa diretamente ao onboarding (ou ao convite), sem um segundo login.
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      // Defesa extra: mesmo que o endpoint de reenvio seja chamado, não
      // sai email enquanto a verificação estiver desligada.
      if (!EMAIL_VERIFICATION_ENABLED) {
        return;
      }

      const locale = normalizeEmailLocale(
        (user as { locale?: string | null }).locale,
      );
      const email = renderVerificationEmail({
        locale,
        name: user.name,
        url,
      });

      await sendEmail({ to: user.email, ...email });
    },
  },

  user: {
    additionalFields: {
      locale: {
        type: "string",
        required: false,
        input: true,
        defaultValue: "pt",
      },
    },
    deleteUser: {
      enabled: true,
      beforeDelete: async (user) => {
        await releaseOrganizations(user.id);
      },
    },
  },

  // Bypass temporário: sem verificação de email, as contas novas ficam logo
  // marcadas como verificadas para o resto da app as tratar como tal.
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (EMAIL_VERIFICATION_ENABLED) {
            return;
          }

          return { data: { ...user, emailVerified: true } };
        },
      },
    },
  },

  plugins: [
    organization({
      ac,
      roles,
      // Um utilizador só pode criar uma empresa.
      async allowUserToCreateOrganization(user) {
        return !(await userHasOrganization(user.id));
      },
      async sendInvitationEmail(data) {
        const locale = await resolveInvitationLocale(
          data.email,
          (data.inviter.user as { locale?: string | null }).locale,
        );
        const email = renderInvitationEmail({
          locale,
          inviterName: data.inviter.user.name,
          organizationName: data.organization.name,
          url: `${appUrl}/${locale}/accept-invitation/${data.id}`,
        });

        await sendEmail({ to: data.email, ...email });
      },
      organizationHooks: {
        // Garante o perfil de domínio da empresa (F-TEAM-01).
        afterCreateOrganization: async ({ organization: created }) => {
          await getPrisma().companyProfile.upsert({
            where: { organizationId: created.id },
            update: {},
            create: { organizationId: created.id },
          });
        },
        // Uma empresa por utilizador: bloquear a adição a uma segunda empresa.
        beforeAddMember: async ({ user }) => {
          if (await userHasOrganization(user.id)) {
            throw new APIError("BAD_REQUEST", {
              message: "Cada utilizador só pode pertencer a uma empresa.",
            });
          }
        },
        beforeAcceptInvitation: async ({ user }) => {
          if (await userHasOrganization(user.id)) {
            throw new APIError("BAD_REQUEST", {
              message:
                "Já pertence a uma empresa. Cada utilizador só pode ter uma.",
            });
          }
        },
      },
    }),
    // Tem de ser o último plugin (gere cookies em Server Actions).
    nextCookies(),
  ],
});
