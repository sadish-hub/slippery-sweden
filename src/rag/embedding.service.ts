import {
  GoogleGenerativeAI,
  TaskType,
  type GenerativeModel,
} from '@google/generative-ai';
import {
  EMBEDDING_DIMENSIONS,
  GEMINI_EMBEDDING_MODEL,
} from './embedding.constants';

export interface ChunkEmbedder {
  embedDocumentChunk(text: string, title?: string): Promise<number[]>;
}

export interface QueryEmbedder {
  embedQuery(text: string): Promise<number[]>;
}

export interface GeminiEmbeddingClient {
  getGenerativeModel(model: { model: string }): GenerativeModel;
}

/**
 * Gemini `gemini-embedding-2` document embeddings (768-dim per schema stub).
 * Pass a mocked `client` in tests — no live API in default `npm test`.
 */
export class GeminiEmbeddingService implements ChunkEmbedder, QueryEmbedder {
  constructor(
    private readonly apiKey: string,
    private readonly modelName: string = GEMINI_EMBEDDING_MODEL,
    private readonly client?: GeminiEmbeddingClient,
  ) {}

  async embedDocumentChunk(text: string, title?: string): Promise<number[]> {
    const genAI =
      this.client ?? new GoogleGenerativeAI(this.apiKey);
    const model = genAI.getGenerativeModel({ model: this.modelName });
    const result = await model.embedContent({
      content: { role: 'user', parts: [{ text }] },
      taskType: TaskType.RETRIEVAL_DOCUMENT,
      title,
    });
    const values = result.embedding.values;
    if (values.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(
        `Expected ${EMBEDDING_DIMENSIONS} embedding dimensions, got ${values.length}`,
      );
    }
    return values;
  }

  async embedQuery(text: string): Promise<number[]> {
    const genAI =
      this.client ?? new GoogleGenerativeAI(this.apiKey);
    const model = genAI.getGenerativeModel({ model: this.modelName });
    const result = await model.embedContent({
      content: { role: 'user', parts: [{ text }] },
      taskType: TaskType.RETRIEVAL_QUERY,
    });
    const values = result.embedding.values;
    if (values.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(
        `Expected ${EMBEDDING_DIMENSIONS} embedding dimensions, got ${values.length}`,
      );
    }
    return values;
  }
}