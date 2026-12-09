export type OnboardingStep = "conta" | "empresa" | "objetivo";

export type OnboardingUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
};

export type OnboardingCompany = {
  organizationId: string;
  name: string;
  companySize: string;
  city: string;
  region: string;
  website: string;
  description: string;
};
