import type { LandingMessages } from "../fr/landing";
import { BRANDING } from "@/lib/site-features";
import { site } from "./site";

const COUNT_WORDS = [
  "zero", "one", "two", "three", "four", "five",
  "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
];

export const landing: LandingMessages = {
  nav: {
    howItWorks: "How it works",
    explore: "Explore by commune",
    faq: "Questions",
    articles: "Articles (in French)",
    about: "About",
  },
  hero: {
    eyebrow: "Open data · France",
    title: "Check a French address",
    emphasis: "before you rent or buy.",
    lead: site.description,
    trust: ["Free", "No sign-up", "Official sources"],
  },
  description: site.description,
  discover: {
    title: ["What you ", "find out", ""],
    count: (n) => {
      const word = COUNT_WORDS[n] ?? String(n);
      return `${word.charAt(0).toUpperCase()}${word.slice(1)} dimensions`;
    },
  },
  features: {
    immobilier: {
      blurb:
        "Recent sales from the DVF register and prices per m², placed on the map. Advertised rents and high-demand housing areas. Energy ratings (DPE) of the homes at the address, one per dwelling. Cadastral plot, zoning under the local plan (PLU) and planning restrictions.",
      schemaLabel: "Property prices (DVF), rents, high-demand areas, energy ratings (DPE), cadastre and PLU zoning",
    },
    enseignement: {
      blurb:
        "Nearby secondary schools on a map: exam pass rates, value added, social profile, languages and special sections. In Paris, the catchment nursery, primary and secondary schools; in Lyon, the catchment secondary school.",
      schemaLabel: "Secondary schools: results, value added, languages; catchment schools",
    },
    proximite: {
      blurb: "Schools, pharmacies, shops, parks: everyday services and how long it takes to walk there.",
      schemaLabel: "Shops, schools and services nearby",
    },
    deplacer: {
      blurb:
        "Bus, tram, metro, RER, railway station. The nearest stops and the walking time to reach them.",
      schemaLabel: "Public transport and stations",
    },
    environnement: {
      blurb: "Temperature, rainfall and sunshine month by month, 1991-2020 normals.",
      schemaLabel: "Climate (Météo-France normals)",
    },
    securite: {
      blurb:
        "Burglaries, thefts, criminal damage, violence: ten years of offences recorded by the police and gendarmerie, at commune level.",
      schemaLabel: "Recorded crime (SSMSI)",
    },
    risques: {
      blurb:
        "Flooding, clay shrink-swell, earthquake, radon, classified industrial sites. The level of exposure, overlaid on the map.",
      schemaLabel: "Natural and technological risks (Géorisques)",
    },
    population: {
      blurb:
        "Age, income, qualifications, household composition, housing stock. At the level of the IRIS statistical neighbourhood, compared with the commune and with France.",
      schemaLabel: "Population, housing and income (INSEE, IRIS neighbourhood)",
    },
    elections: {
      blurb:
        "2026 municipal and 2022 presidential elections: results in the commune, turnout, gap with the national vote.",
      schemaLabel: "Election results by commune",
    },
    fiscalite: {
      blurb:
        "Property tax rates, waste collection tax, transfer duty on purchase and the commune's accounts, compared with communes of similar size.",
      schemaLabel: "Local taxes and municipal finances",
    },
    histoire: {
      blurb:
        "The address on historical IGN maps and aerial photographs, from the Cassini map to today, with the outline of the plot.",
      schemaLabel: "Historical maps and aerial photographs (IGN)",
    },
  },
  environnementWithAirQuality: {
    blurb:
      "Temperature, rainfall and sunshine month by month, 1991-2020 normals. Daily air quality index for the last few days.",
    schemaLabel: "Climate (Météo-France normals) and air quality",
  },
  steps: {
    title: ["How it ", "works", ""],
    meta: "Three steps",
    items: [
      {
        title: "Enter the address",
        text: "Any address in France, from a Paris studio to a house in the countryside.",
      },
      {
        title: "The analysis runs",
        text: "Public databases are cross-checked automatically in a few seconds.",
      },
      {
        title: "Decide with confidence",
        text: "An interactive map and indicators so you rent or buy knowing the facts.",
      },
    ],
  },
  explore: {
    title: ["Explore by ", "commune", ""],
    meta: "Dedicated pages · aggregated data",
    languageNote: "(in French)",
    cities: {
      paris: {
        region: "Île-de-France",
        name: "Paris",
        text: "The 20 arrondissements analysed: property prices, demographics, amenities, air quality and election results.",
        cta: "See the 20 arrondissements →",
      },
      lyon: {
        region: "Auvergne-Rhône-Alpes",
        name: "Lyon",
        text: "The 9 arrondissements analysed: prices, demographics, amenities, air quality.",
        cta: "See the 9 arrondissements →",
      },
      marseille: {
        region: "Provence-Alpes-Côte d'Azur",
        name: "Marseille",
        text: "The 16 arrondissements analysed: prices, demographics, amenities, air quality.",
        cta: "See the 16 arrondissements →",
      },
    },
    soon: {
      eyebrow: "Coming soon",
      name: "Top 500 communes",
      text: "Every French town with more than 20,000 inhabitants.",
      cta: "In preparation",
    },
  },
  faq: {
    title: ["Frequently asked ", "questions", ""],
    meta: "About the service",
    items: ({ showAirQuality, showRents, showEnergy, hasSEOPages }) => [
      {
        question: `Is ${BRANDING.name} free?`,
        answer:
          "Yes. Analysing a French address is entirely free and needs no sign-up. The service relies on open public data.",
      },
      {
        question: "Where does the data come from?",
        answer:
          "Every figure comes from an official public source: DVF (the tax authority's register of property sales) for prices, " +
          (showRents
            ? "ANIL (the national housing information agency) for rents, the Ministry for the Ecological Transition for high-demand housing areas (zone tendue), "
            : "") +
          (showEnergy ? "ADEME (the ecological transition agency) for energy performance certificates (DPE), " : "") +
          "Géorisques for natural and technological risks, IGN and the Géoportail de l'Urbanisme for plots, the local plan (PLU) and flood-risk prevention zoning, INSEE for population, income, employment and housing, INSEE's permanent database of facilities and OpenStreetMap for shops and local services, transport.data.gouv.fr for transport, Météo-France for climate, " +
          (showAirQuality ? "the European Environment Agency for air quality, " : "") +
          "SSMSI (the Interior Ministry's statistical service) for crime, the Interior Ministry for elections, the Ministry of Education for secondary schools, the City of Paris and the Lyon Metropolis for school catchment areas, and IGN for address search, base maps and historical aerial views. Each figure stays tied to its source and publication date. Only the “In brief” sentences under the section titles are written by a language model: it rewords those same figures and invents none.",
      },
      {
        question: "Which addresses can I analyse?",
        answer:
          "Any address in mainland France and in the overseas departments and regions, from a Paris studio to a house in the countryside.",
      },
      {
        question: "Can I analyse a whole commune?",
        answer:
          "Yes: type the name of a commune instead of an address. The analysis switches to commune level — price per m² across the commune, population, safety, elections, climate and natural risks. What only makes sense at a precise point then disappears: cadastral plot, PLU zone, shops within walking distance and school catchment." +
          (hasSEOPages
            ? " Paris, Lyon and Marseille are the exception: searching for the whole city opens a page listing its arrondissements, because INSEE and the facilities databases only publish their figures arrondissement by arrondissement — an average “Paris” price does not exist in this data. Each arrondissement then has its own page (in French) and its detailed analysis, reachable from “Explore by commune”."
            : ""),
      },
      {
        question: "How long does an analysis take?",
        answer: `A few seconds. ${BRANDING.name} queries the public databases in parallel and brings the results together on an interactive map.`,
      },
      {
        question: "Where can I find the price per m² of sales around an address?",
        answer:
          "In the Property section. Enter the address: sales recorded in the public DVF database (the last five published years) within one kilometre appear on the map with their price, floor area and date; the median price per m² is taken from the 100 closest.",
      },
      ...(showEnergy
        ? [
            {
              question: "How can I find the energy rating (DPE) of a home from its address?",
              answer:
                "Enter the address: the “Energy performance” section lists the certificates recorded by ADEME at that address since July 2021, one per dwelling, with the date, floor area, DPE class, emissions and energy use. In a block of flats, the floor area helps you find a given flat. Each certificate carries its ADEME number, which can be checked on ADEME's DPE observatory.",
            },
          ]
        : []),
      {
        question: "How can I tell whether an address is in a flood zone?",
        answer:
          "The Risks section shows, from Géorisques, the address's exposure to river flooding and groundwater flooding, and the map shows the flood-risk prevention plan zones published on the Géoportail de l'Urbanisme. The zoning covers an area: what a home actually suffers depends mostly on its floor and on whether it has a basement.",
      },
      ...(showRents
        ? [
            {
              question: "How can I tell whether a commune is a high-demand housing area (zone tendue)?",
              answer:
                "The Rents section says so, from the zoning published by the Ministry for the Ecological Transition (decree of 22 December 2025). In a zone tendue, the tenant's notice for an unfurnished let drops to one month and, when the home is re-let, the rent cannot exceed the previous tenant's. A “tourist and high-demand area” only changes local taxation.",
            },
          ]
        : []),
      {
        question: "Are the prices per m² reliable?",
        answer:
          "Prices come from the DVF database (Demandes de Valeurs Foncières) published by the French state, which records actual property transactions registered by notaries. The figures are sales that really took place.",
      },
      ...(showRents
        ? [
            {
              question: "Where do the rents come from?",
              answer:
                "From the « Carte des loyers » published by ANIL (the national housing information agency) and the French Ministry of Housing, estimated from millions of rental listings. They are advertised rents per m², charges included, for unfurnished dwellings, given by commune — and by arrondissement in Paris, Lyon and Marseille — for flats by size and for houses, with a range. In small communes, where listings are scarce, the estimate covers a group of neighbouring communes, and the analysis says so. The rent finally signed may differ from the advertised one.",
            },
          ]
        : []),
    ],
  },
  footer: {
    baseline: "French open data · Free, no sign-up",
  },
};
