import { type APIRequestContext, expect } from "@playwright/test";

type TrpcEnvelope = Array<{
  error?: { json?: { data?: { code?: string } } };
}>;

/**
 * Assina o contrato de intermediação pela organização ativa.
 *
 * Desde que a criação de publicações e o acesso ao detalhe passaram a exigir
 * contrato ativo, os testes E2E têm de o aceitar depois de criar a empresa.
 */
export async function acceptContract(
  request: APIRequestContext,
  origin: string,
) {
  const response = await request.post(
    `${origin}/api/trpc/contract.accept?batch=1`,
    {
      headers: { Origin: origin },
      data: { "0": { json: {} } },
    },
  );
  expect(response.ok()).toBeTruthy();

  const payload = (await response.json()) as TrpcEnvelope;
  expect(payload[0]?.error).toBeUndefined();
}
