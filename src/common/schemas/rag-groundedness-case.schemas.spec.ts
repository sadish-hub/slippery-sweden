import { describe, expect, it } from 'vitest';
import groundednessDataset from '../../evals/datasets/rag-groundedness-hand-labeled.json';
import { ragGroundednessEvalDatasetSchema } from './rag-groundedness-case.schemas';

describe('rag-groundedness-case.schemas', () => {
  it('parses hand-labeled groundedness fixture dataset', () => {
    const parsed = ragGroundednessEvalDatasetSchema.parse(groundednessDataset);
    expect(parsed.cases.length).toBeGreaterThanOrEqual(3);
    for (const evalCase of parsed.cases) {
      expect(evalCase.expectedAdvice.mustCite.length).toBeGreaterThan(0);
      expect(evalCase.sampleAgentOutput.length).toBeGreaterThan(0);
    }
  });
});