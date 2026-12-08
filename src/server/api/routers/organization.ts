import { z } from "zod";
import { assertRole, organizationProcedure, router } from "@/server/api/trpc";

function parseMetadata(value: string | null): Record<string, unknown> {
  if (!value) {
    return {};
  }

  try {
    const parsed = JSON.parse(value);

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }

    return {};
  } catch {
    return {};
  }
}

const metadataSchema = z.object({
  sector: z.string().max(80).optional(),
  companySize: z.string().max(40).optional(),
  country: z
    .string()
    .length(2)
    .regex(/^[A-Z]{2}$/)
    .optional(),
  nif: z.string().max(20).optional(),
  cae: z.string().max(20).optional(),
  contactName: z.string().max(120).optional(),
  contactEmail: z.string().max(200).optional(),
  contactPhone: z.string().max(40).optional(),
  certifications: z.array(z.string().max(80)).max(20).optional(),
});

export const organizationRouter = router({
  // Perfil de domínio da organização ativa (isolado por `organizationId`).
  profile: organizationProcedure.query(async ({ ctx }) => {
    const [organization, profile, memberCount] = await Promise.all([
      ctx.db.organization.findUnique({
        where: { id: ctx.activeOrganizationId },
        select: { name: true, slug: true, metadata: true },
      }),
      ctx.db.companyProfile.findUnique({
        where: { organizationId: ctx.activeOrganizationId },
      }),
      ctx.db.member.count({
        where: { organizationId: ctx.activeOrganizationId },
      }),
    ]);

    return {
      organizationId: ctx.activeOrganizationId,
      name: organization?.name ?? "",
      slug: organization?.slug ?? "",
      role: ctx.membership.role,
      profile,
      metadata: parseMetadata(organization?.metadata ?? null),
      memberCount,
    };
  }),

  // Só `owner`/`admin` podem editar o perfil.
  updateProfile: organizationProcedure
    .input(
      z.object({
        description: z.string().max(2000).optional(),
        website: z.string().max(200).optional(),
        city: z.string().max(200).optional(),
        region: z
          .string()
          .max(6)
          .regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/)
          .nullable()
          .optional(),
        metadata: metadataSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      assertRole(ctx.membership.role, ["owner", "admin"]);

      const { metadata, ...profileInput } = input;

      if (metadata) {
        const organization = await ctx.db.organization.findUnique({
          where: { id: ctx.activeOrganizationId },
          select: { metadata: true },
        });

        await ctx.db.organization.update({
          where: { id: ctx.activeOrganizationId },
          data: {
            metadata: JSON.stringify({
              ...parseMetadata(organization?.metadata ?? null),
              ...metadata,
            }),
          },
        });
      }

      return ctx.db.companyProfile.upsert({
        where: { organizationId: ctx.activeOrganizationId },
        update: profileInput,
        create: {
          organizationId: ctx.activeOrganizationId,
          ...profileInput,
        },
      });
    }),
});
