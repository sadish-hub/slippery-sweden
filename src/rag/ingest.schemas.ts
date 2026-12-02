import { z } from 'zod';

/** Four authoritative winter-safety sources from docs/spec.md and open-questions #15. */
export const knowledgeSourceIdSchema = z.enum([
  '1177',
  'ntf',
  'trafikverket',
  'seniorval',
]);

export type KnowledgeSourceId = z.infer<typeof knowledgeSourceIdSchema>;

export interface RagSourceDescriptor {
  id: KnowledgeSourceId;
  title: string;
  url: string;
  licenseNote: string;
}

export const ragSourceCatalog: Record<KnowledgeSourceId, RagSourceDescriptor> = {
  '1177': {
    id: '1177',
    title: '1177 Vårdguiden: Fall prevention',
    url: 'https://www.1177.se/olyckor--skador/skador-pa-overkropp-och-hofter/fallskador/',
    licenseNote: 'Swedish public healthcare advice',
  },
  ntf: {
    id: 'ntf',
    title: 'NTF: Halkskydd',
    url: 'https://ntf.se/konsumentupplysning/gaende/halkskydd/',
    licenseNote: 'Public traffic safety information',
  },
  trafikverket: {
    id: 'trafikverket',
    title: 'Trafikverket: Vinterväghållning',
    url: 'https://www.trafikverket.se/resa-och-trafik/underhall/sa-skotervi-vagar/vintervaghallning/',
    licenseNote: 'Public infrastructure information',
  },
  seniorval: {
    id: 'seniorval',
    title: 'Seniorval: Undvika att halka',
    url: 'https://seniorval.se/tips-och-guider/sa-undviker-du-att-halka',
    licenseNote: 'Public advisory content',
  },
};

export const scrapedDocumentSchema = z.object({
  sourceId: knowledgeSourceIdSchema,
  url: z.string().url(),
  title: z.string().min(1),
  html: z.string().min(1),
  fetchedAt: z.string().datetime(),
  plainText: z.string().min(1).optional(),
});

export type ScrapedDocument = z.infer<typeof scrapedDocumentSchema>;

export const documentChunkSchema = z.object({
  chunkId: z.string().min(1),
  sourceId: knowledgeSourceIdSchema,
  url: z.string().url(),
  title: z.string().min(1),
  section: z.string().min(1),
  content: z.string().min(1),
  index: z.number().int().nonnegative(),
});

export type DocumentChunk = z.infer<typeof documentChunkSchema>;