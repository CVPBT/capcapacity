import { Award } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * Company certifications are a quality signal, distinct from listing
 * attributes. The award mark and success tone make them recognisable at a
 * glance without turning every card into a wall of colour.
 */
function CertificationBadge({ children }: { children: string }) {
  return (
    <Badge variant="success">
      <Award aria-hidden="true" className="size-3" />
      {children}
    </Badge>
  );
}

export { CertificationBadge };
