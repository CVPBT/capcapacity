import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import type { Prisma } from "../src/generated/prisma/client";
import { PrismaClient } from "../src/generated/prisma/client";

// Seed de demonstração para os mockups do MVP (branch feat/mockups-mvp).
// Limpa os dados de domínio e recria um cenário cheio e coerente.
//
// Executar com: pnpm db:seed:mockups

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL não está definida.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const DEMO_EMAIL = "demo@capcapacity.pt";
const DEMO_PASSWORD = "demo12345";

const categories = [
  {
    name: "Produção CNC",
    slug: "producao-cnc",
    description: "Fresagem e torneamento CNC para lotes pequenos e médios.",
    attributes: [
      {
        name: "Tipo de produção",
        key: "productionType",
        dataType: "STRING" as const,
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Materiais",
        key: "materials",
        dataType: "ARRAY" as const,
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Capacidade mensal",
        key: "monthlyCapacity",
        dataType: "INTEGER" as const,
        unit: "unidades/mês",
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Certificações",
        key: "certifications",
        dataType: "ARRAY" as const,
        isRequired: false,
        isFilterable: true,
        validationRules: {
          options: ["ISO 9001", "AS9100", "ISO 14001", "IATF 16949"],
        },
      },
      {
        name: "Quantidade mínima de encomenda",
        key: "minimumOrderQuantity",
        dataType: "INTEGER" as const,
        unit: "unidades",
        isRequired: false,
        isFilterable: true,
      },
    ],
  },
  {
    name: "Armazenagem",
    slug: "armazenagem",
    description:
      "Espaço de armazém disponível (paletes, temperatura controlada).",
    attributes: [
      {
        name: "Tipo de armazenagem",
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
        isFilterable: true,
        group: "essencial",
        sortOrder: 10,
        offerLabel: "Tipo de armazenagem",
        needLabel: "Tipo de armazenagem",
        validationRules: {
          options: [
            "Armazém seco",
            "Temperatura controlada",
            "Paletes",
            "Contentores",
            "Outdoor",
          ],
        },
      },
      {
        name: "Capacidade",
        key: "availableArea",
        dataType: "NUMBER" as const,
        unit: null,
        isRequired: true,
        isFilterable: true,
        group: "capacidade",
        sortOrder: 20,
        offerLabel: "Capacidade disponível",
        needLabel: "Capacidade necessária",
        helpText: "Indica o número e escolhe a unidade ao lado.",
      },
      {
        name: "Unidade de capacidade",
        key: "capacityUnit",
        dataType: "STRING" as const,
        isRequired: false,
        isFilterable: false,
        group: "capacidade",
        sortOrder: 30,
        offerLabel: "Unidade de capacidade",
        needLabel: "Unidade de capacidade",
        placeholder: "m²",
        helpText: "Usa ‘lugares de palete’ quando o tipo for Paletes.",
        validationRules: { options: ["m²", "lugares de palete"] },
      },
      {
        name: "Temperatura controlada",
        key: "temperatureControlled",
        dataType: "BOOLEAN" as const,
        isRequired: false,
        isFilterable: true,
        group: "condicoes",
        sortOrder: 40,
        offerLabel: "Temperatura controlada",
        needLabel: "Temperatura controlada",
      },
      {
        name: "Temperatura mínima",
        key: "temperatureMin",
        dataType: "NUMBER" as const,
        unit: "°C",
        isRequired: false,
        isFilterable: false,
        group: "condicoes",
        sortOrder: 50,
        showWhen: { key: "temperatureControlled", equals: true },
        offerLabel: "Temperatura mínima suportada",
        needLabel: "Temperatura mínima exigida",
      },
      {
        name: "Temperatura máxima",
        key: "temperatureMax",
        dataType: "NUMBER" as const,
        unit: "°C",
        isRequired: false,
        isFilterable: false,
        group: "condicoes",
        sortOrder: 60,
        showWhen: { key: "temperatureControlled", equals: true },
        offerLabel: "Temperatura máxima suportada",
        needLabel: "Temperatura máxima exigida",
      },
      {
        name: "Certificações",
        key: "certifications",
        dataType: "ARRAY" as const,
        isRequired: false,
        isFilterable: true,
        group: "condicoes",
        sortOrder: 70,
        offerLabel: "Certificações",
        needLabel: "Certificações exigidas",
        validationRules: {
          options: ["ISO 9001", "ISO 22000", "HACCP", "GDP", "IFS", "BRCGS"],
        },
      },
    ],
  },
  {
    name: "Equipamento",
    slug: "equipamento",
    description: "Equipamento industrial disponível para aluguer.",
    attributes: [
      {
        name: "Tipo de equipamento",
        key: "equipmentType",
        dataType: "STRING" as const,
        isRequired: true,
        isFilterable: true,
      },
    ],
  },
];

type SeedAvailabilityType =
  | "IMMEDIATE"
  | "LEAD_TIME"
  | "FROM_DATE"
  | "ON_REQUEST";

function splitAvailability(attributes: Record<string, unknown>): {
  attributes: Record<string, unknown>;
  availability: {
    availabilityType: SeedAvailabilityType | null;
    leadTimeDays: number | null;
    availabilityNote: string | null;
  };
} {
  const { availability: legacyAvailability, ...rest } = attributes;
  const value =
    typeof legacyAvailability === "string" ? legacyAvailability.trim() : "";

  if (value === "Imediata") {
    return {
      attributes: rest,
      availability: {
        availabilityType: "IMMEDIATE",
        leadTimeDays: null,
        availabilityNote: null,
      },
    };
  }

  if (value === "2 semanas" || value === "1 mês") {
    return {
      attributes: rest,
      availability: {
        availabilityType: "LEAD_TIME",
        leadTimeDays: value === "2 semanas" ? 14 : 30,
        availabilityNote: null,
      },
    };
  }

  if (value === "Sob consulta") {
    return {
      attributes: rest,
      availability: {
        availabilityType: "ON_REQUEST",
        leadTimeDays: null,
        availabilityNote: null,
      },
    };
  }

  return {
    attributes: rest,
    availability: {
      availabilityType: value ? "ON_REQUEST" : null,
      leadTimeDays: null,
      availabilityNote: value || null,
    },
  };
}

type SeedCompany = {
  slug: string;
  name: string;
  description: string;
  website?: string;
  location: string;
  metadata?: Record<string, unknown>;
};

const companies: SeedCompany[] = [
  {
    slug: "oficina-demo",
    name: "Oficina Demo",
    description:
      "Oficina de maquinagem de precisão especializada em fresagem e torneamento CNC para componentes industriais. Trabalhamos com alumínio, aço e aço inox, com controlo dimensional em todas as encomendas.",
    website: "https://oficinademo.pt",
    location: "Braga",
    metadata: {
      sector: "cnc",
      companySize: "11-50",
      nif: "501234567",
      cae: "25620",
      contactName: "Marta Silva",
      contactEmail: "marta.silva@oficinademo.pt",
      contactPhone: "+351 253 000 000",
      certifications: ["ISO 9001"],
    },
  },
  {
    slug: "metalurgica-do-ave",
    name: "Metalúrgica do Ave",
    description:
      "Produção metalomecânica para séries pequenas e médias. Torneamento CNC, fresagem e montagem de subconjuntos para a indústria automóvel e de máquinas.",
    website: "https://metalurgicadoave.pt",
    location: "Guimarães",
    metadata: {
      sector: "cnc",
      companySize: "51-200",
      nif: "502345678",
      cae: "25620",
      contactName: "Carlos Ferreira",
      contactEmail: "carlos.ferreira@metalurgicadoave.pt",
      contactPhone: "+351 253 100 000",
      certifications: ["ISO 9001", "IATF 16949"],
    },
  },
  {
    slug: "precisao-norte",
    name: "Precisão Norte",
    description:
      "Maquinagem de alta precisão em 5 eixos para os setores aeronáutico, médico e ferramentas. Certificação AS9100 e ISO 9001.",
    website: "https://precisaonorte.pt",
    location: "Porto",
  },
  {
    slug: "armazens-norte",
    name: "Armazéns Norte",
    description:
      "Armazenagem industrial com 12.000 m² em três unidades, incluindo câmaras de temperatura controlada, gestão de stock e picking.",
    website: "https://armazensnorte.pt",
    location: "Maia",
  },
  {
    slug: "logistica-douro",
    name: "Logística Douro",
    description:
      "Operador logístico com armazém seco e temperatura controlada, cross-docking e distribuição no Norte de Portugal.",
    website: "https://logisticadouro.pt",
    location: "Vila Nova de Gaia",
  },
  {
    slug: "maquinaria-lima",
    name: "Maquinaria Lima",
    description:
      "Aluguer de equipamento industrial e de construção: empilhadores, prensas, geradores e ferramentas profissionais.",
    website: "https://maquinarialima.pt",
    location: "Leiria",
  },
  {
    slug: "construcoes-silva",
    name: "Construções Silva",
    description:
      "Construção e reabilitação industrial. Procura capacidade produtiva e equipamento para obras no Centro e Norte.",
    location: "Aveiro",
  },
  {
    slug: "ceramica-do-vouga",
    name: "Cerâmica do Vouga",
    description:
      "Fabricante de cerâmica técnica e decorativa. Produção própria e desenvolvimento de moldes para coleções sazonais.",
    location: "Aveiro",
  },
];

type SeedOffer = {
  companySlug: string;
  categorySlug: string;
  title: string;
  description: string;
  attributes: Record<string, unknown>;
  status?: "DRAFT" | "ACTIVE" | "PAUSED";
  ageDays: number;
};

const offers: SeedOffer[] = [
  {
    companySlug: "oficina-demo",
    categorySlug: "producao-cnc",
    title: "Fresagem CNC 3 eixos — 1.200 h/mês",
    description:
      "Centro de maquinagem de 3 eixos para peças em alumínio e aço. Inclui inspeção dimensional, desbaste e acabamento. Capacidade para lotes a partir de 50 unidades.",
    attributes: {
      productionType: "Fresagem",
      materials: ["alumínio", "aço"],
      monthlyCapacity: 1200,
      certifications: ["ISO 9001"],
      minimumOrderQuantity: 50,
    },
    ageDays: 2,
  },
  {
    companySlug: "oficina-demo",
    categorySlug: "producao-cnc",
    title: "Torneamento de veios sob medida",
    description:
      "Torneamento CNC para veios e casquilhos em aço. Disponível para encomendas pontuais.",
    attributes: {
      productionType: "Torneamento",
      materials: ["aço"],
      monthlyCapacity: 400,
      minimumOrderQuantity: 20,
    },
    status: "DRAFT",
    ageDays: 6,
  },
  {
    companySlug: "metalurgica-do-ave",
    categorySlug: "producao-cnc",
    title: "Torneamento CNC para séries pequenas",
    description:
      "Torno de 6 eixos com capacidade para 8.000 peças por mês. Indicado para componentes de precisão em aço inox.",
    attributes: {
      productionType: "Torneamento",
      materials: ["aço inox", "aço"],
      monthlyCapacity: 8000,
      certifications: ["ISO 9001"],
      minimumOrderQuantity: 100,
    },
    ageDays: 1,
  },
  {
    companySlug: "precisao-norte",
    categorySlug: "producao-cnc",
    title: "Fresagem CNC 5 eixos de alta precisão",
    description:
      "Maquinagem de 5 eixos para geometrias complexas em alumínio e titânio. Tolerâncias de ±0,01 mm e relatório dimensional incluído.",
    attributes: {
      productionType: "Fresagem",
      materials: ["alumínio", "titânio"],
      monthlyCapacity: 500,
      certifications: ["AS9100", "ISO 9001"],
      minimumOrderQuantity: 10,
    },
    ageDays: 3,
  },
  {
    companySlug: "ceramica-do-vouga",
    categorySlug: "producao-cnc",
    title: "Fresagem de moldes para cerâmica",
    description:
      "Produção de moldes metálicos para cerâmica técnica, com acabamento manual e ensaio de primeira peça.",
    attributes: {
      productionType: "Fresagem",
      materials: ["aço"],
      monthlyCapacity: 300,
      minimumOrderQuantity: 5,
    },
    ageDays: 5,
  },
  {
    companySlug: "armazens-norte",
    categorySlug: "armazenagem",
    title: "Armazém de 800 m² com temperatura controlada",
    description:
      "Área disponível em Gaia para paletes e produtos sensíveis. Cais de carga, vigilância 24 h e acesso diário.",
    attributes: {
      availableArea: 800,
      storageType: "Temperatura controlada",
      temperatureControlled: true,
    },
    ageDays: 1,
  },
  {
    companySlug: "armazens-norte",
    categorySlug: "armazenagem",
    title: "Paletes europeias — 250 lugares",
    description:
      "Espaço seco para armazenagem de curta duração, com picking e expedição incluídos.",
    attributes: {
      availableArea: 250,
      storageType: "Paletes",
      temperatureControlled: false,
    },
    ageDays: 4,
  },
  {
    companySlug: "logistica-douro",
    categorySlug: "armazenagem",
    title: "Armazém seco de 1.500 m²",
    description:
      "Armazém seco com 1.500 m², 1.200 posições de palete e gestão de stock por WMS. Ideal para campanhas sazonais.",
    attributes: {
      availableArea: 1500,
      storageType: "Armazém seco",
      temperatureControlled: false,
    },
    ageDays: 7,
  },
  {
    companySlug: "maquinaria-lima",
    categorySlug: "equipamento",
    title: "Empilhador eléctrico 2,5 t",
    description:
      "Empilhador contratual com carregador e assistência. Disponibilidade imediata por períodos de 1 a 6 meses.",
    attributes: {
      equipmentType: "Empilhador eléctrico",
      availability: "Imediata",
    },
    ageDays: 2,
  },
  {
    companySlug: "maquinaria-lima",
    categorySlug: "equipamento",
    title: "Prensa hidráulica 100 t",
    description:
      "Prensa hidráulica de 100 toneladas com mesa de 1.200 × 800 mm. Inclui formação inicial e manutenção preventiva.",
    attributes: {
      equipmentType: "Prensa hidráulica",
      availability: "2 semanas",
    },
    ageDays: 8,
  },
  {
    companySlug: "construcoes-silva",
    categorySlug: "equipamento",
    title: "Gerador industrial 60 kVA",
    description:
      "Gerador trifásico silencioso para apoio a obra ou eventos. Consumo incluído no aluguer semanal.",
    attributes: {
      equipmentType: "Gerador",
      availability: "Imediata",
    },
    ageDays: 3,
  },
];

type SeedNeed = {
  companySlug: string;
  categorySlug: string;
  title: string;
  description: string;
  attributes: Record<string, unknown>;
  status?: "DRAFT" | "ACTIVE" | "PAUSED";
  ageDays: number;
};

const needs: SeedNeed[] = [
  {
    companySlug: "oficina-demo",
    categorySlug: "producao-cnc",
    title: "Torneamento CNC de 8.000 peças/mês",
    description:
      "Precisamos de um parceiro para torneamento de casquilhos em aço inox, com entrega semanal e controlo dimensional.",
    attributes: {
      productionType: "Torneamento",
      materials: ["aço inox"],
      monthlyCapacity: 8000,
      certifications: ["ISO 9001"],
      minimumOrderQuantity: 10,
    },
    ageDays: 1,
  },
  {
    companySlug: "metalurgica-do-ave",
    categorySlug: "producao-cnc",
    title: "Fresagem de componentes em alumínio",
    description:
      "Procura de capacidade de fresagem para 2.000 peças por mês em alumínio 6082, com acabamento anodizado.",
    attributes: {
      productionType: "Fresagem",
      materials: ["alumínio"],
      monthlyCapacity: 2000,
      certifications: ["ISO 9001"],
      minimumOrderQuantity: 10,
    },
    ageDays: 2,
  },
  {
    companySlug: "ceramica-do-vouga",
    categorySlug: "producao-cnc",
    title: "Fresagem de moldes em aço",
    description:
      "Necessidade pontual de fresagem de moldes em aço para a coleção de outono. Lotes de 20 a 30 unidades.",
    attributes: {
      productionType: "Fresagem",
      materials: ["aço"],
      monthlyCapacity: 300,
      certifications: ["ISO 14001"],
      minimumOrderQuantity: 10,
    },
    ageDays: 3,
  },
  {
    companySlug: "construcoes-silva",
    categorySlug: "producao-cnc",
    title: "Produção CNC para ferragens de obra",
    description:
      "Ferragens metálicas para reabilitação industrial, 500 unidades por mês, em aço galvanizado.",
    attributes: {
      productionType: "Fresagem",
      materials: ["aço"],
      monthlyCapacity: 500,
      certifications: ["ISO 9001"],
      minimumOrderQuantity: 10,
    },
    ageDays: 4,
  },
  {
    companySlug: "logistica-douro",
    categorySlug: "armazenagem",
    title: "Preciso de 400 m² com temperatura controlada",
    description:
      "Armazenagem de produtos alimentares embalados entre 8 °C e 12 °C, com entrada e saída diária.",
    attributes: {
      availableArea: 400,
      storageType: "Temperatura controlada",
      temperatureControlled: true,
    },
    ageDays: 1,
  },
  {
    companySlug: "construcoes-silva",
    categorySlug: "armazenagem",
    title: "Armazém para materiais de obra",
    description:
      "Espaço seco para armazenar perfis, tubos e ferragens durante uma obra de 9 meses.",
    attributes: {
      availableArea: 600,
      storageType: "Armazém seco",
      temperatureControlled: false,
    },
    ageDays: 5,
  },
  {
    companySlug: "construcoes-silva",
    categorySlug: "equipamento",
    title: "Aluguer de empilhador para obra",
    description:
      "Empilhador eléctrico de 2,5 t para obra em Aveiro, durante 3 meses, com operador.",
    attributes: {
      equipmentType: "Empilhador eléctrico",
      availability: "Imediata",
    },
    ageDays: 2,
  },
  {
    companySlug: "ceramica-do-vouga",
    categorySlug: "equipamento",
    title: "Gerador de apoio à fábrica",
    description:
      "Gerador de 60 kVA para apoio à linha de produção durante uma intervenção eléctrica programada.",
    attributes: {
      equipmentType: "Gerador",
      availability: "Imediata",
    },
    ageDays: 6,
  },
];

type CompanySector = "cnc" | "armazenagem" | "equipamento";

type GeneratedCompanySeed = {
  name: string;
  location: string;
  sector: CompanySector;
  activity: string;
};

const extraCompanySeeds: GeneratedCompanySeed[] = [
  // Produção CNC
  {
    name: "Metalomecânica de Braga",
    location: "Braga",
    sector: "cnc",
    activity: "maquinagem CNC e montagem de subconjuntos metálicos",
  },
  {
    name: "Moldes do Sousa",
    location: "Paços de Ferreira",
    sector: "cnc",
    activity: "fabrico de moldes e maquinagem de precisão",
  },
  {
    name: "Estamparia Aveiro",
    location: "Aveiro",
    sector: "cnc",
    activity: "estampagem metálica e maquinagem de ferramentas",
  },
  {
    name: "Serralharia Central",
    location: "Coimbra",
    sector: "cnc",
    activity: "serralharia industrial e maquinagem CNC",
  },
  {
    name: "Fundição do Lima",
    location: "Viana do Castelo",
    sector: "cnc",
    activity: "fundição e acabamento mecânico de peças",
  },
  {
    name: "Corte e Dobra Norte",
    location: "Barcelos",
    sector: "cnc",
    activity: "corte, dobragem e maquinagem de chapa",
  },
  {
    name: "Precision Tools Porto",
    location: "Porto",
    sector: "cnc",
    activity: "ferramentas de precisão e maquinagem CNC",
  },
  {
    name: "Plásticos do Mondego",
    location: "Coimbra",
    sector: "cnc",
    activity: "injeção de plásticos e maquinagem de moldes",
  },
  {
    name: "Cerâmica de Aveiro",
    location: "Aveiro",
    sector: "cnc",
    activity: "cerâmica técnica e maquinagem de moldes",
  },
  // Armazenagem
  {
    name: "Armazém Atlântico",
    location: "Matosinhos",
    sector: "armazenagem",
    activity: "armazenagem industrial e gestão de stock",
  },
  {
    name: "Logística Ribatejo",
    location: "Santarém",
    sector: "armazenagem",
    activity: "logística, distribuição e armazenagem de mercadorias",
  },
  {
    name: "Embalagens do Douro",
    location: "Vila Nova de Gaia",
    sector: "armazenagem",
    activity: "fabrico de embalagens e armazenagem de produtos acabados",
  },
  {
    name: "Acabamentos Têxteis",
    location: "Guimarães",
    sector: "armazenagem",
    activity: "acabamentos têxteis e armazenagem de artigos confecionados",
  },
  // Equipamento
  {
    name: "Equipamentos Beira",
    location: "Coimbra",
    sector: "equipamento",
    activity: "aluguer de equipamento industrial e de construção",
  },
  {
    name: "Aluguer Sul",
    location: "Setúbal",
    sector: "equipamento",
    activity: "aluguer de máquinas para obra e indústria",
  },
  {
    name: "Fábrica de Estruturas",
    location: "Leiria",
    sector: "equipamento",
    activity:
      "fabrico de estruturas metálicas e aluguer de equipamento de apoio",
  },
];

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

type GeneratedCompany = SeedCompany & {
  sector: CompanySector;
  sectorIndex: number;
};

const generatedSectorCounters: Record<CompanySector, number> = {
  cnc: 0,
  armazenagem: 0,
  equipamento: 0,
};

const generatedCompanies: GeneratedCompany[] = extraCompanySeeds.map((seed) => {
  const sectorIndex = generatedSectorCounters[seed.sector];
  generatedSectorCounters[seed.sector] += 1;

  const slug = slugify(seed.name);

  return {
    slug,
    name: seed.name,
    sector: seed.sector,
    sectorIndex,
    location: seed.location,
    website: `https://${slug}.pt`,
    description: `${seed.name} é uma empresa industrial sediada em ${seed.location}, dedicada a ${seed.activity}.`,
  };
});

const cncMaterials = [
  ["alumínio", "aço"],
  ["aço inox"],
  ["alumínio"],
  ["aço"],
  ["alumínio", "titânio"],
] as const;

const cncCapacities = [600, 1200, 2400, 8000, 500, 1800] as const;
const cncNeedCapacities = [
  400, 600, 800, 1000, 300, 900, 500, 400, 1100,
] as const;
const minimumOrderQuantities = [10, 25, 50, 100] as const;

const storageTypes = [
  "Paletes",
  "Armazém seco",
  "Temperatura controlada",
] as const;

const storageAreas = [250, 400, 800, 1200, 1500] as const;
const storageNeedAreas = [200, 400, 200, 800] as const;

const equipmentTypes = [
  "Empilhador eléctrico",
  "Prensa hidráulica",
  "Gerador",
] as const;

const equipmentAvailabilities = ["Imediata", "2 semanas", "1 mês"] as const;

const equipmentNeedTypes = [
  "Gerador",
  "Prensa hidráulica",
  "Empilhador eléctrico",
] as const;

const equipmentNeedAvailabilities = ["1 mês", "2 semanas", "Imediata"] as const;

function buildCncOffer(company: GeneratedCompany, variant: number): SeedOffer {
  const productionType = variant % 2 === 0 ? "Fresagem" : "Torneamento";
  const optionIndex = company.sectorIndex + variant;
  const materials = cncMaterials[optionIndex % cncMaterials.length];
  const monthlyCapacity = cncCapacities[optionIndex % cncCapacities.length];
  const certifications =
    optionIndex % 3 === 0 ? ["ISO 9001", "AS9100"] : ["ISO 9001"];

  return {
    companySlug: company.slug,
    categorySlug: "producao-cnc",
    title: `${productionType} CNC — ${monthlyCapacity} un/mês`,
    description: `${company.name} disponibiliza capacidade de ${productionType.toLowerCase()} CNC para peças em ${materials.join(
      " e ",
    )}, em ${company.location}, com controlo dimensional e entrega semanal.`,
    attributes: {
      productionType,
      materials,
      monthlyCapacity,
      certifications,
      minimumOrderQuantity:
        minimumOrderQuantities[optionIndex % minimumOrderQuantities.length],
    },
    ageDays: 1 + company.sectorIndex * 2 + variant,
  };
}

function buildStorageOffer(
  company: GeneratedCompany,
  variant: number,
): SeedOffer {
  const optionIndex = company.sectorIndex * 2 + variant;
  const availableArea = storageAreas[optionIndex % storageAreas.length];
  const storageType = storageTypes[optionIndex % storageTypes.length];

  return {
    companySlug: company.slug,
    categorySlug: "armazenagem",
    title: `Armazém de ${availableArea} m² — ${storageType}`,
    description: `${company.name} disponibiliza ${availableArea} m² de armazenagem (${storageType.toLowerCase()}) em ${company.location}, com gestão de stock e acesso diário.`,
    attributes: {
      availableArea,
      storageType,
      temperatureControlled: storageType === "Temperatura controlada",
    },
    ageDays: 2 + optionIndex,
  };
}

function buildEquipmentOffer(
  company: GeneratedCompany,
  variant: number,
): SeedOffer {
  const optionIndex = company.sectorIndex * 2 + variant;
  const equipmentType = equipmentTypes[optionIndex % equipmentTypes.length];
  const availability =
    equipmentAvailabilities[optionIndex % equipmentAvailabilities.length];

  return {
    companySlug: company.slug,
    categorySlug: "equipamento",
    title: `${equipmentType} para aluguer`,
    description: `${company.name} disponibiliza ${equipmentType.toLowerCase()} para aluguer em ${company.location}, com assistência e manutenção incluídas.`,
    attributes: { equipmentType, availability },
    ageDays: 3 + optionIndex,
  };
}

function buildCncNeed(company: GeneratedCompany): SeedNeed {
  const productionType =
    company.sectorIndex % 2 === 0 ? "Fresagem" : "Torneamento";
  const materials = cncMaterials[company.sectorIndex % cncMaterials.length];
  const monthlyCapacity =
    cncNeedCapacities[company.sectorIndex % cncNeedCapacities.length];

  return {
    companySlug: company.slug,
    categorySlug: "producao-cnc",
    title: `Preciso de ${productionType.toLowerCase()} CNC — ${monthlyCapacity} un/mês`,
    description: `${company.name} procura capacidade adicional de ${productionType.toLowerCase()} CNC para peças em ${materials.join(
      " e ",
    )}, em ${company.location}, para resposta a picos de procura.`,
    attributes: {
      productionType,
      materials,
      monthlyCapacity,
      certifications: ["ISO 9001"],
      minimumOrderQuantity:
        minimumOrderQuantities[
          company.sectorIndex % minimumOrderQuantities.length
        ],
    },
    ageDays: 2 + company.sectorIndex,
  };
}

function buildStorageNeed(company: GeneratedCompany): SeedNeed {
  const availableArea =
    storageNeedAreas[company.sectorIndex % storageNeedAreas.length];
  const storageType = storageTypes[company.sectorIndex % storageTypes.length];

  return {
    companySlug: company.slug,
    categorySlug: "armazenagem",
    title: `Preciso de ${availableArea} m² — ${storageType}`,
    description: `${company.name} procura ${availableArea} m² de armazenagem (${storageType.toLowerCase()}) para resposta a picos de ocupação.`,
    attributes: {
      availableArea,
      storageType,
      temperatureControlled: storageType === "Temperatura controlada",
    },
    ageDays: 2 + company.sectorIndex,
  };
}

function buildEquipmentNeed(company: GeneratedCompany): SeedNeed {
  const equipmentType =
    equipmentNeedTypes[company.sectorIndex % equipmentNeedTypes.length];
  const availability =
    equipmentNeedAvailabilities[
      company.sectorIndex % equipmentNeedAvailabilities.length
    ];

  return {
    companySlug: company.slug,
    categorySlug: "equipamento",
    title: `Aluguer de ${equipmentType.toLowerCase()}`,
    description: `${company.name} procura ${equipmentType.toLowerCase()} em regime de aluguer para reforço de operação.`,
    attributes: { equipmentType, availability },
    ageDays: 3 + company.sectorIndex,
  };
}

function buildGeneratedOffer(
  company: GeneratedCompany,
  variant: number,
): SeedOffer {
  switch (company.sector) {
    case "cnc":
      return buildCncOffer(company, variant);
    case "armazenagem":
      return buildStorageOffer(company, variant);
    case "equipamento":
      return buildEquipmentOffer(company, variant);
  }
}

function buildGeneratedNeed(company: GeneratedCompany): SeedNeed {
  switch (company.sector) {
    case "cnc":
      return buildCncNeed(company);
    case "armazenagem":
      return buildStorageNeed(company);
    case "equipamento":
      return buildEquipmentNeed(company);
  }
}

const allCompanies = [...companies, ...generatedCompanies];

const allOffers: SeedOffer[] = [
  ...offers,
  ...generatedCompanies.flatMap((company) => [
    buildGeneratedOffer(company, 0),
    buildGeneratedOffer(company, 1),
  ]),
];

const allNeeds: SeedNeed[] = [
  ...needs,
  ...generatedCompanies.map((company) => buildGeneratedNeed(company)),
];

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function main() {
  console.log("A limpar dados de domínio…");
  await prisma.match.deleteMany();
  await prisma.organization.deleteMany();

  console.log("A preparar catálogo…");
  const categoryBySlug = new Map<string, string>();

  for (const category of categories) {
    const { attributes, ...data } = category;
    const created = await prisma.category.upsert({
      where: { slug: data.slug },
      update: { name: data.name, description: data.description },
      create: data,
    });

    for (const attribute of attributes) {
      await prisma.attributeDefinition.upsert({
        where: {
          categoryId_key: { categoryId: created.id, key: attribute.key },
        },
        update: attribute,
        create: { ...attribute, categoryId: created.id },
      });
    }

    categoryBySlug.set(created.slug, created.id);
  }

  console.log("A criar empresas…");
  const companyBySlug = new Map<string, string>();

  for (const company of allCompanies) {
    const organization = await prisma.organization.create({
      data: {
        id: randomUUID(),
        name: company.name,
        slug: company.slug,
        metadata: company.metadata
          ? JSON.stringify(company.metadata)
          : undefined,
        createdAt: daysAgo(90 + allCompanies.indexOf(company) * 3),
        profile: {
          create: {
            description: company.description,
            website: company.website,
            location: company.location,
          },
        },
      },
    });

    companyBySlug.set(company.slug, organization.id);
  }

  console.log("A criar utilizador demo…");
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const demoUser = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {
      name: "Marta Silva",
      emailVerified: true,
      locale: "pt",
    },
    create: {
      id: randomUUID(),
      name: "Marta Silva",
      email: DEMO_EMAIL,
      emailVerified: true,
      locale: "pt",
    },
  });

  await prisma.session.deleteMany({ where: { userId: demoUser.id } });
  await prisma.account.deleteMany({ where: { userId: demoUser.id } });
  await prisma.account.create({
    data: {
      id: randomUUID(),
      accountId: demoUser.id,
      providerId: "credential",
      userId: demoUser.id,
      password: passwordHash,
    },
  });

  const demoOrganizationId = companyBySlug.get("oficina-demo");

  if (!demoOrganizationId) {
    throw new Error("Empresa demo não criada.");
  }

  await prisma.member.create({
    data: {
      id: randomUUID(),
      organizationId: demoOrganizationId,
      userId: demoUser.id,
      role: "owner",
    },
  });

  // Equipa de apoio para o ecrã de dashboard/equipa.
  const team = [
    {
      name: "Rui Costa",
      email: "rui.costa@oficinademo.pt",
      role: "admin",
    },
    {
      name: "Ana Martins",
      email: "ana.martins@oficinademo.pt",
      role: "member",
    },
    {
      name: "João Pereira",
      email: "joao.pereira@oficinademo.pt",
      role: "viewer",
    },
  ];

  for (const person of team) {
    const user = await prisma.user.upsert({
      where: { email: person.email },
      update: { name: person.name, emailVerified: true, locale: "pt" },
      create: {
        id: randomUUID(),
        name: person.name,
        email: person.email,
        emailVerified: true,
        locale: "pt",
      },
    });

    await prisma.member.create({
      data: {
        id: randomUUID(),
        organizationId: demoOrganizationId,
        userId: user.id,
        role: person.role,
      },
    });
  }

  // Segunda conta com correspondências, para ver o outro lado do mercado.
  const secondEmail = "metalurgica@capcapacity.pt";
  const secondUser = await prisma.user.upsert({
    where: { email: secondEmail },
    update: {
      name: "Carlos Ferreira",
      emailVerified: true,
      locale: "pt",
    },
    create: {
      id: randomUUID(),
      name: "Carlos Ferreira",
      email: secondEmail,
      emailVerified: true,
      locale: "pt",
    },
  });

  await prisma.session.deleteMany({ where: { userId: secondUser.id } });
  await prisma.account.deleteMany({ where: { userId: secondUser.id } });
  await prisma.account.create({
    data: {
      id: randomUUID(),
      accountId: secondUser.id,
      providerId: "credential",
      userId: secondUser.id,
      password: passwordHash,
    },
  });

  const metalurgicaOrganizationId = companyBySlug.get("metalurgica-do-ave");

  if (!metalurgicaOrganizationId) {
    throw new Error("Empresa Metalúrgica do Ave não criada.");
  }

  await prisma.member.create({
    data: {
      id: randomUUID(),
      organizationId: metalurgicaOrganizationId,
      userId: secondUser.id,
      role: "owner",
    },
  });

  console.log("A criar ofertas…");
  for (const offer of allOffers) {
    const organizationId = companyBySlug.get(offer.companySlug);
    const categoryId = categoryBySlug.get(offer.categorySlug);

    if (!organizationId || !categoryId) {
      throw new Error(`Referência inválida na oferta "${offer.title}".`);
    }

    const status = offer.status ?? "ACTIVE";
    const createdAt = daysAgo(offer.ageDays);
    const { attributes, availability } = splitAvailability(offer.attributes);

    await prisma.offer.create({
      data: {
        id: randomUUID(),
        organizationId,
        categoryId,
        title: offer.title,
        description: offer.description,
        attributes: attributes as Prisma.InputJsonValue,
        ...availability,
        status,
        createdAt,
        publishedAt: status === "ACTIVE" ? createdAt : null,
      },
    });
  }

  console.log("A criar necessidades…");
  for (const need of allNeeds) {
    const organizationId = companyBySlug.get(need.companySlug);
    const categoryId = categoryBySlug.get(need.categorySlug);

    if (!organizationId || !categoryId) {
      throw new Error(`Referência inválida na necessidade "${need.title}".`);
    }

    const status = need.status ?? "ACTIVE";
    const createdAt = daysAgo(need.ageDays);
    const { attributes, availability } = splitAvailability(need.attributes);

    await prisma.need.create({
      data: {
        id: randomUUID(),
        organizationId,
        categoryId,
        title: need.title,
        description: need.description,
        attributes: attributes as Prisma.InputJsonValue,
        ...availability,
        status,
        createdAt,
        publishedAt: status === "ACTIVE" ? createdAt : null,
      },
    });
  }

  console.log(
    `Cenário criado: ${allCompanies.length} empresas, ${allOffers.length} ofertas, ${allNeeds.length} necessidades.`,
  );
  console.log(`Entrar com ${DEMO_EMAIL} / ${DEMO_PASSWORD} (Oficina Demo)`);
  console.log(
    `Entrar com ${secondEmail} / ${DEMO_PASSWORD} (Metalúrgica do Ave)`,
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
