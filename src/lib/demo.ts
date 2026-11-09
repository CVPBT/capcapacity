// Funcionalidades de demonstração.
//
// Alguns ecrãs usam métricas ilustrativas (match, distância, selo de
// verificação) para os mockups do relatório. Esses valores são derivados do id
// e não representam dados reais; só devem aparecer quando `NEXT_PUBLIC_DEMO_MODE`
// estiver explicitamente ligado. Ver docs/15-mockups-mvp.md e docs/16.
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
