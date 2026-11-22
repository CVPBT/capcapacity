export type ListingFormError = "required" | "title";

export type ListingFormErrors = Record<string, ListingFormError>;

export type ListingAttributeDefinition = {
  key: string;
  dataType: string;
  isRequired: boolean;
};

// Um valor vazio para efeitos de obrigatoriedade. `false` e `0` são valores
// válidos; listas vazias não contam como preenchidas.
export function isMissingAttributeValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

// Validação de conveniência no cliente. A validação autoritativa continua a
// ser a do servidor (validateAttributes). As chaves dos erros são os ids dos
// campos, para permitir foco direto no primeiro inválido.
export function validateListingForm(args: {
  categoryId: string;
  title: string;
  attributes: Record<string, unknown>;
  definitions: ListingAttributeDefinition[];
}): ListingFormErrors {
  const errors: ListingFormErrors = {};

  if (!args.categoryId) {
    errors.categoryId = "required";
  }

  if (args.title.trim().length < 3) {
    errors.title = "title";
  }

  for (const definition of args.definitions) {
    if (!definition.isRequired) continue;

    if (isMissingAttributeValue(args.attributes[definition.key])) {
      errors[`attr-${definition.key}`] = "required";
    }
  }

  return errors;
}
