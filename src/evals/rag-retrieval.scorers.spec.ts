import { describe, expect, it, vi } from 'vitest';
import ragDataset from './datasets/rag-retrieval-hand-labeled.json';
import {
  createRagRetrievalRecallScorer,
  runRagRetrievalEvals,
  scoreRetrievalRecall,
  RAG_RETRIEVAL_RECALL_SCORER_ID,
} from './rag-retrieval.scorers';

describe('Phase 3 RAG retrieval recall scorers', () => {
  it('scores full recall when expected chunk text appears in retrieval', () => {
    const evalCase = ragDataset.cases[0]!;
    const recall = scoreRetrievalRecall({
      case: evalCase,
      retrieval: {
        status: 'ok',
        query: evalCase.query,
        topK: 5,
        chunks: [
          {
            sourceId: 'ntf',
            url: 'https://ntf.se/konsumentupplysning/gaende/halkskydd/',
            title: 'NTF: Halkskydd',
            snippet: 'Leta efter CE-märkta halkskydd, då vet du att det genomförts mätningar',
            score: 0.92,
          },
        ],
      },
    });
    expect(recall).toBe(1);
  });

  it('scores zero recall when retrieval misses labeled chunks', () => {
    const evalCase = ragDataset.cases[1]!;
    const recall = scoreRetrievalRecall({
      case: evalCase,
      retrieval: {
        status: 'ok',
        query: evalCase.query,
        topK: 3,
        chunks: [
          {
            sourceId: 'seniorval',
            url: 'https://seniorval.se/tips-och-guider/sa-undviker-du-att-halka',
            title: 'Seniorval',
            snippet: 'Orelated winter tip',
            score: 0.4,
          },
        ],
      },
    });
    expect(recall).toBe(0);
  });

  it('runs fixture dataset through recall scorer with mocked retrieve', async () => {
    const retrieve = vi.fn().mockImplementation(async (query: string) => {
      const match = ragDataset.cases.find(c => c.query === query);
      return {
        query,
        topK: 5,
        chunks: [
          {
            sourceId: match!.relevantChunks[0]!.sourceId,
            url: match!.relevantChunks[0]!.url,
            title: 'fixture',
            snippet: match!.relevantChunks[0]!.text,
            score: 0.99,
          },
        ],
      };
    });

    const result = await runRagRetrievalEvals({ dataset: ragDataset, retrieve });
    expect(result.cases.every(c => c.passed)).toBe(true);
    expect(result.meanRecall).toBe(1);
    expect(retrieve).toHaveBeenCalledTimes(ragDataset.cases.length);
  });

  it('exposes Mastra createScorer entry with mocked score', async () => {
    const scorer = createRagRetrievalRecallScorer({
      mockScore: () => 1,
    });
    expect(scorer.id).toBe(RAG_RETRIEVAL_RECALL_SCORER_ID);
    const scored = await scorer.run({
      input: 'q',
      output: { query: 'q', topK: 1, chunks: [] },
      groundTruth: ragDataset.cases[0],
    });
    expect(scored.score).toBe(1);
  });
});