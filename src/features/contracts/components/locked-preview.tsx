import type { ReactNode } from "react";
import { ContractGate } from "./contract-gate";

type Props = {
  /** Internal path to return to after signing, e.g. "/matches". */
  returnTo?: string;
  /** Static skeleton with the shape of the locked content. */
  children: ReactNode;
};

/**
 * Estado bloqueado por contrato: o gate aparece como um popup centrado sobre
 * uma pré-visualização inerte do conteúdo. O skeleton fica recortado pelo
 * contentor, por isso não acrescenta altura à página. É estático (sem shimmer)
 * e escondido de leitores de ecrã.
 */
function LockedPreview({ returnTo, children }: Props) {
  return (
    <div className="relative isolate flex min-h-[26rem] items-center justify-center overflow-hidden rounded-xl border border-border bg-surface px-4 py-8 shadow-xs sm:min-h-[30rem] sm:px-8 sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 select-none p-5 opacity-75 [&_[data-slot=skeleton]]:animate-none [&_[data-slot=skeleton]]:bg-border sm:p-7"
      >
        {children}
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-background/45"
      />

      <div className="relative z-10 w-full">
        <ContractGate returnTo={returnTo} />
      </div>
    </div>
  );
}

export { LockedPreview };
