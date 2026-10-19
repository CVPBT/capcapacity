import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { organization } from "better-auth/plugins";
import { getPrisma } from "@/server/db/client";

// Configuração do Better Auth.
// Fase 3 adiciona: envio de emails, rate limiting, access control por papéis.
export const auth = betterAuth({
  database: prismaAdapter(getPrisma(), { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
  },
  plugins: [organization()],
});
