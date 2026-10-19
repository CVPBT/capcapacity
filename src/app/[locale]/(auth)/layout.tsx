import LocaleSwitcher from "@/components/locale-switcher";

type Props = {
  children: React.ReactNode;
};

export default function AuthLayout({ children }: Props) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-neutral-500">
          CapCapacity
        </span>
        <LocaleSwitcher />
      </div>
      {children}
    </main>
  );
}
