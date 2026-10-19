import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import { ac, roles } from "@/lib/auth/access";
import { getPrisma } from "@/server/db/client";
import { sendEmail } from "@/server/platform/email";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

// Em desenvolvimento, aceitar as portas locais habituais (o Next pode
// saltar para 3001/3002 se a 3000 estiver ocupada).
const trustedOrigins = [appUrl];
if (process.env.NODE_ENV !== "production") {
  trustedOrigins.push(
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
  );
}

// Restrição atual do produto: uma empresa por utilizador.
async function userHasOrganization(userId: string): Promise<boolean> {
  const memberships = await getPrisma().member.count({ where: { userId } });
  return memberships > 0;
}

// Access control das organizações: papéis e permissões (`owner`, `admin`,
// `member`, `viewer`) definidos em `@/lib/auth/access`.

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? appUrl,
  trustedOrigins,

  database: prismaAdapter(getPrisma(), { provider: "postgresql" }),

  emailAndPassword: {
    enabled: true,
    // Em dev permite entrar sem verificar; ligar em produção (Fase 7).
    requireEmailVerification: false,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Redefinir a palavra-passe — CapCapacity",
        text: `Segue a ligação para definir uma nova palavra-passe:\n${url}`,
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Confirma o teu email — CapCapacity",
        text: `Confirma o teu email através da ligação:\n${url}`,
      });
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
        const inviteLink = `${appUrl}/pt/accept-invitation/${data.id}`;

        await sendEmail({
          to: data.email,
          subject: `Convite para ${data.organization.name} — CapCapacity`,
          text: `Foste convidado por ${data.inviter.user.email} para ${data.organization.name}.\nAceita em: ${inviteLink}`,
        });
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
                "Já pertences a uma empresa. Cada utilizador só pode ter uma.",
            });
          }
        },
      },
    }),
    // Tem de ser o último plugin (gere cookies em Server Actions).
    nextCookies(),
  ],
});
