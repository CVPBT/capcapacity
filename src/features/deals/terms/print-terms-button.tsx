"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  label: string;
};

/** Opens the browser print dialog; the document itself has print styles. */
function PrintTermsButton({ label }: Props) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="print:hidden"
      onClick={() => window.print()}
    >
      <Printer aria-hidden="true" />
      {label}
    </Button>
  );
}

export { PrintTermsButton };
