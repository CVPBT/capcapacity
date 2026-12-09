import type { ReactNode } from "react";
import { ContractGate } from "./contract-gate";

type Props = {
  /** Internal path to return to after signing, e.g. "/matches". */
  returnTo?: string;
  /** Static skeleton with the shape of the locked content. */
  children: ReactNode;
};

/**
 * Estado bloqueado por contrato: o gate com o CTA de assinatura seguido de uma
 * pré-visualização inerte do conteúdo que fica disponível depois. A
 * pré-visualização usa skeletons estáticos (sem shimmer) para não parecer um
 * carregamento e fica escondida de leitores de ecrã.
 */
function LockedPreview({ returnTo, children }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <ContractGate returnTo={returnTo} />
      <div
        aria-hidden="true"
        className="pointer-events-none select-none opacity-70 [&_[data-slot=skeleton]]:animate-none"
      >
        {children}
      </div>
    </div>
  );
}

export { LockedPreview };
