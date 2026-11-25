type Props = {
  title: string;
  description?: string;
};

/**
 * Cabeçalho comum dos formulários de autenticação. A barra de acento e a
 * hierarquia título → descrição mantêm as quatro páginas (entrar, registar,
 * recuperar e redefinir) visualmente coerentes.
 */
export default function AuthPageHeader({ title, description }: Props) {
  return (
    <header className="flex flex-col gap-2 border-b border-border pb-5">
      <span aria-hidden="true" className="h-0.5 w-10 bg-accent" />
      <h1 className="text-h2 text-balance">{title}</h1>
      {description ? (
        <p className="max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
    </header>
  );
}
