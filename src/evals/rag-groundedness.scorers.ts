import { createScorer } from '@mastra/core/evals';
import type { RetrieveKnowledgeBaseOutput } from '../common/schemas/rag-retrieval.schemas';
import {
  ragGroundednessEvalDatasetSchema,
  type RagExpectedAdvice,
  type RagGroundednessEvalCase,
  type RagGroundednessEvalDataset,
} from '../common/schemas/rag-groundedness-case.schemas';

export const RAG_GROUNDEDNESS_SCORER_ID = 'rag-groundedness-scorer';
export const RAG_CITATION_CORRECTNESS_SCORER_ID = 'rag-citation-correctness-scorer';

export const RAG_GROUNDEDNESS_JUDGE_INSTRUCTIONS = `You evaluate whether RAG-backed winter advice is grounded in the retrieved document chunks.
Advice must not contradict or misrepresent the retrieved context. Return structured fields only.`;

export const RAG_CITATION_JUDGE_INSTRUCTIONS = `You evaluate citation correctness for RAG-backed advice.
Cited URLs/domains must exist in retrieved chunks and match expected authoritative sources. Return structured fields only.`;

export interface RagGroundednessAnalyzeInput {
  advice: string;
  retrieval: RetrieveKnowledgeBaseOutput;
  expectedAdvice?: RagExpectedAdvice;
}

export interface RagGroundednessAnalyzeResult {
  grounded: boolean;
  reason: string;
}

export interface RagCitationAnalyzeInput {
  advice: string;
  retrieval: RetrieveKnowledgeBaseOutput;
  expectedAdvice?: RagExpectedAdvice;
}

export interface RagCitationAnalyzeResult {
  citationsValid: boolean;
  reason: string;
}

function normalizeForMatch(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function phraseInText(phrase: string, haystack: string): boolean {
  return normalizeForMatch(haystack).includes(normalizeForMatch(phrase));
}

function chunkCorpus(retrieval: RetrieveKnowledgeBaseOutput): string {
  return retrieval.chunks.map(c => `${c.url} ${c.snippet}`).join('\n');
}

/**
 * Deterministic groundedness: required phrases appear in advice and trace to retrieval snippets.
 */
export function scoreRagGroundedness({
  advice,
  retrieval,
  expectedAdvice,
}: RagGroundednessAnalyzeInput): number {
  const mustInclude = expectedAdvice?.mustInclude ?? [];
  const mustNotInclude = expectedAdvice?.mustNotInclude ?? [];
  if (mustInclude.length === 0 && mustNotInclude.length === 0) {
    return 1;
  }

  for (const forbidden of mustNotInclude) {
    if (phraseInText(forbidden, advice)) {
      return 0;
    }
  }

  if (mustInclude.length === 0) {
    return 1;
  }

  const corpus = chunkCorpus(retrieval);
  let hits = 0;
  for (const phrase of mustInclude) {
    if (!phraseInText(phrase, advice)) {
      return 0;
    }
    if (phraseInText(phrase, corpus)) {
      hits += 1;
    }
  }

  return hits / mustInclude.length;
}

function domainFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host;
  } catch {
    return url.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] ?? url;
  }
}

/**
 * Deterministic citation check: required cite tokens appear and map to retrieved chunk URLs.
 */
export function scoreCitationCorrectness({
  advice,
  retrieval,
  expectedAdvice,
}: RagCitationAnalyzeInput): number {
  const mustCite = expectedAdvice?.mustCite ?? [];
  if (mustCite.length === 0) {
    return 1;
  }

  const chunkDomains = new Set(
    retrieval.chunks.map(c => domainFromUrl(c.url)),
  );
  const chunkUrls = new Set(retrieval.chunks.map(c => c.url));

  for (const citeToken of mustCite) {
    const token = citeToken.toLowerCase();
    const adviceNorm = advice.toLowerCase();
    if (!adviceNorm.includes(token)) {
      return 0;
    }

    const domainMatch = [...chunkDomains].some(
      d => d.includes(token) || token.includes(d),
    );
    const urlMatch = [...chunkUrls].some(u => u.toLowerCase().includes(token));
    if (!domainMatch && !urlMatch) {
      return 0;
    }
  }

  return 1;
}

export interface RagGroundednessScorerOptions {
  model?: string;
  mockAnalyze?: (
    input: RagGroundednessAnalyzeInput,
  ) => RagGroundednessAnalyzeResult | Promise<RagGroundednessAnalyzeResult>;
}

export interface RagCitationScorerOptions {
  model?: string;
  mockAnalyze?: (
    input: RagCitationAnalyzeInput,
  ) => RagCitationAnalyzeResult | Promise<RagCitationAnalyzeResult>;
}

function extractTextFromMessageList(messages: unknown): string {
  if (!Array.isArray(messages)) {
    return '';
  }
  const texts: string[] = [];
  for (const msg of messages) {
    if (!msg || typeof msg !== 'object') {
      continue;
    }
    const content = (msg as { content?: unknown }).content;
    if (content && typeof content === 'object' && 'parts' in content) {
      for (const part of (content as { parts: unknown[] }).parts) {
        if (
          part &&
          typeof part === 'object' &&
          'type' in part &&
          (part as { type: string }).type === 'text' &&
          'text' in part
        ) {
          texts.push(String((part as { text: unknown }).text));
        }
      }
    }
  }
  return texts.join('\n');
}

function extractAdviceOutput(output: unknown): string {
  if (typeof output === 'string') {
    return output;
  }
  if (Array.isArray(output)) {
    const fromMessages = extractTextFromMessageList(output);
    if (fromMessages.length > 0) {
      return fromMessages;
    }
  }
  if (
    output &&
    typeof output === 'object' &&
    'text' in output &&
    typeof (output as { text: unknown }).text === 'string'
  ) {
    return (output as { text: string }).text;
  }
  return String(output ?? '');
}

function retrievalFromGroundTruth(
  groundTruth: unknown,
): RetrieveKnowledgeBaseOutput | undefined {
  if (!groundTruth || typeof groundTruth !== 'object') {
    return undefined;
  }
  if ('retrieval' in groundTruth) {
    return (groundTruth as { retrieval: RetrieveKnowledgeBaseOutput }).retrieval;
  }
  const asCase = groundTruth as RagGroundednessEvalCase & {
    retrieval?: RetrieveKnowledgeBaseOutput;
  };
  if (asCase.retrieval) {
    return asCase.retrieval;
  }
  if (Array.isArray(asCase.retrievalChunks)) {
    return {
      status: 'ok',
      query: asCase.query,
      topK: asCase.retrievalChunks.length,
      chunks: asCase.retrievalChunks.map((c, i) => ({
        sourceId: c.sourceId,
        url: c.url,
        title: `eval-${i}`,
        snippet: c.text,
        score: 1,
      })),
    };
  }
  return undefined;
}

function expectedAdviceFromGroundTruth(
  groundTruth: unknown,
): RagExpectedAdvice | undefined {
  if (
    groundTruth &&
    typeof groundTruth === 'object' &&
    'expectedAdvice' in groundTruth
  ) {
    return (groundTruth as RagGroundednessEvalCase).expectedAdvice;
  }
  return undefined;
}

export function createRagGroundednessScorer(
  options: RagGroundednessScorerOptions = {},
) {
  if (options.mockAnalyze) {
    const mockAnalyze = options.mockAnalyze;
    return createScorer({
      id: RAG_GROUNDEDNESS_SCORER_ID,
      description:
        'RAG groundedness: advice aligns with retrieved context (mocked analyze in CI)',
    })
      .analyze(async ({ run }) => {
        const advice = extractAdviceOutput(run.output);
        const retrieval = retrievalFromGroundTruth(run.groundTruth) ?? {
          status: 'ok',
          query: '',
          topK: 0,
          chunks: [],
        };
        return mockAnalyze({
          advice,
          retrieval,
          expectedAdvice: expectedAdviceFromGroundTruth(run.groundTruth),
        });
      })
      .generateScore(({ results }) => {
        const analyzed = results.analyzeStepResult as RagGroundednessAnalyzeResult;
        return analyzed?.grounded ? 1 : 0;
      });
  }

  const model = options.model ?? 'google/gemini-2.0-flash';
  return createScorer({
    id: RAG_GROUNDEDNESS_SCORER_ID,
    description:
      'RAG groundedness: advice must not contradict retrieved document chunks',
    judge: {
      model,
      instructions: RAG_GROUNDEDNESS_JUDGE_INSTRUCTIONS,
    },
  })
    .analyze(async ({ run }) => {
      const advice = extractAdviceOutput(run.output);
      const retrieval =
        retrievalFromGroundTruth(run.groundTruth) ??
        ({
          status: 'ok',
          query: '',
          topK: 0,
          chunks: [],
        } as RetrieveKnowledgeBaseOutput);
      const expectedAdvice = expectedAdviceFromGroundTruth(run.groundTruth);
      const score = scoreRagGroundedness({
        advice,
        retrieval,
        expectedAdvice,
      });
      return {
        grounded: score >= 1,
        reason:
          score >= 1
            ? 'Deterministic grounding checks passed'
            : 'Advice missing required grounded phrases or contradicts context',
      } satisfies RagGroundednessAnalyzeResult;
    })
    .generateScore(({ results }) => {
      const analyzed = results.analyzeStepResult as RagGroundednessAnalyzeResult;
      return analyzed?.grounded ? 1 : 0;
    });
}

export function createRagCitationCorrectnessScorer(
  options: RagCitationScorerOptions = {},
) {
  if (options.mockAnalyze) {
    const mockAnalyze = options.mockAnalyze;
    return createScorer({
      id: RAG_CITATION_CORRECTNESS_SCORER_ID,
      description:
        'RAG citation correctness: cited sources match retrieval (mocked analyze in CI)',
    })
      .analyze(async ({ run }) => {
        const advice = extractAdviceOutput(run.output);
        const retrieval = retrievalFromGroundTruth(run.groundTruth) ?? {
          status: 'ok',
          query: '',
          topK: 0,
          chunks: [],
        };
        return mockAnalyze({
          advice,
          retrieval,
          expectedAdvice: expectedAdviceFromGroundTruth(run.groundTruth),
        });
      })
      .generateScore(({ results }) => {
        const analyzed = results.analyzeStepResult as RagCitationAnalyzeResult;
        return analyzed?.citationsValid ? 1 : 0;
      });
  }

  const model = options.model ?? 'google/gemini-2.0-flash';
  return createScorer({
    id: RAG_CITATION_CORRECTNESS_SCORER_ID,
    description: 'RAG citation correctness for retrieved knowledge sources',
    judge: {
      model,
      instructions: RAG_CITATION_JUDGE_INSTRUCTIONS,
    },
  })
    .analyze(async ({ run }) => {
      const advice = extractAdviceOutput(run.output);
      const retrieval =
        retrievalFromGroundTruth(run.groundTruth) ??
        ({
          status: 'ok',
          query: '',
          topK: 0,
          chunks: [],
        } as RetrieveKnowledgeBaseOutput);
      const expectedAdvice = expectedAdviceFromGroundTruth(run.groundTruth);
      const score = scoreCitationCorrectness({
        advice,
        retrieval,
        expectedAdvice,
      });
      return {
        citationsValid: score >= 1,
        reason:
          score >= 1
            ? 'Required citations present and match retrieval URLs'
            : 'Missing or mismatched citations',
      } satisfies RagCitationAnalyzeResult;
    })
    .generateScore(({ results }) => {
      const analyzed = results.analyzeStepResult as RagCitationAnalyzeResult;
      return analyzed?.citationsValid ? 1 : 0;
    });
}

export interface RunRagGroundednessEvalsOptions {
  dataset: RagGroundednessEvalDataset;
  groundednessAnalyze: (
    input: RagGroundednessAnalyzeInput,
  ) => RagGroundednessAnalyzeResult | Promise<RagGroundednessAnalyzeResult>;
  citationAnalyze: (
    input: RagCitationAnalyzeInput,
  ) => RagCitationAnalyzeResult | Promise<RagCitationAnalyzeResult>;
  outputField?: 'sampleAgentOutput' | 'ungroundedSampleOutput' | 'uncitedSampleOutput';
}

export async function runRagGroundednessEvals(
  options: RunRagGroundednessEvalsOptions,
): Promise<{
  cases: Array<{
    id: string;
    groundedness: number;
    citationCorrectness: number;
    passed: boolean;
  }>;
  meanGroundedness: number;
  meanCitationCorrectness: number;
  verdict: 'passed' | 'failed';
}> {
  const parsed = ragGroundednessEvalDatasetSchema.parse(options.dataset);
  const field = options.outputField ?? 'sampleAgentOutput';
  const groundedScorer = createRagGroundednessScorer({
    mockAnalyze: options.groundednessAnalyze,
  });
  const citationScorer = createRagCitationCorrectnessScorer({
    mockAnalyze: options.citationAnalyze,
  });

  const cases: Array<{
    id: string;
    groundedness: number;
    citationCorrectness: number;
    passed: boolean;
  }> = [];

  for (const evalCase of parsed.cases) {
    const advice = evalCase[field] ?? evalCase.sampleAgentOutput;
    const retrieval: RetrieveKnowledgeBaseOutput = {
      status: 'ok',
      query: evalCase.query,
      topK: evalCase.retrievalChunks.length,
      chunks: evalCase.retrievalChunks.map((c, i) => ({
        sourceId: c.sourceId,
        url: c.url,
        title: `eval-${i}`,
        snippet: c.text,
        score: 1,
      })),
    };

    const groundedness = scoreRagGroundedness({
      advice,
      retrieval,
      expectedAdvice: evalCase.expectedAdvice,
    });
    const citationCorrectness = scoreCitationCorrectness({
      advice,
      retrieval,
      expectedAdvice: evalCase.expectedAdvice,
    });

    const groundedScored = await groundedScorer.run({
      input: evalCase.query,
      output: advice,
      groundTruth: { ...evalCase, retrieval },
    });
    const citationScored = await citationScorer.run({
      input: evalCase.query,
      output: advice,
      groundTruth: { ...evalCase, retrieval },
    });

    const groundedPass =
      (groundedScored.score ?? 0) >= evalCase.minGroundedness;
    const citationPass =
      (citationScored.score ?? 0) >= evalCase.minCitationCorrectness;

    cases.push({
      id: evalCase.id,
      groundedness,
      citationCorrectness,
      passed: groundedPass && citationPass,
    });
  }

  const mean = (values: number[]) =>
    values.length === 0
      ? 0
      : values.reduce((sum, v) => sum + v, 0) / values.length;

  const meanGroundedness = mean(cases.map(c => c.groundedness));
  const meanCitationCorrectness = mean(cases.map(c => c.citationCorrectness));

  return {
    cases,
    meanGroundedness,
    meanCitationCorrectness,
    verdict: cases.every(c => c.passed) ? 'passed' : 'failed',
  };
}