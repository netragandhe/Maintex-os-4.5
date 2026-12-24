import { AIProviderFactory } from "./providers/providerFactory.js";
import { OperationalContextBuilder } from "./context/operationalContext.js";

export class AIService {
  // No in-memory sample insights; returns [] until persisted in DB.
  async listInsights() {
    return [];
  }

  async approveInsight(id: string) {
    return { id, status: "Approved", persisted: false };
  }

  async rejectInsight(id: string) {
    return { id, status: "Rejected", persisted: false };
  }

  async chatQuery(query: string, tenantId?: string) {
    if (!query || !query.trim()) {
      throw new Error("Query cannot be empty");
    }

    const aiProviderEnv = String(process.env.AI_PROVIDER || "mock").toLowerCase().trim();
    if (aiProviderEnv === "mock" || !aiProviderEnv) {
      return {
        query: query.trim(),
        reply: "AI assistant is not connected in this environment.",
        connected: false,
        tag: "Offline",
        confidence: null,
        sources: [],
        provider: "none",
        timestamp: new Date().toISOString(),
      };
    }

    // 1. Build ground-truth operational context from active factory state
    const systemContext = await OperationalContextBuilder.buildContext(tenantId);

    // 2. Obtain configured AI provider adapter
    const provider = AIProviderFactory.getProvider();

    try {
      // 3. Generate completion with context grounding
      const result = await provider.generateCompletion(query.trim(), systemContext);

      return {
        query: query.trim(),
        reply: result.reply,
        connected: true,
        tag: result.tag,
        confidence: result.confidence,
        sources: result.sources || [],
        provider: result.provider,
        modelUsed: result.modelUsed,
        timestamp: new Date().toISOString(),
      };
    } catch (err: any) {
      console.warn(`[AIService] Provider ${provider.name} failed:`, err.message);
      return {
        query: query.trim(),
        reply: "AI assistant is not connected in this environment.",
        connected: false,
        tag: "Offline",
        confidence: null,
        sources: [],
        provider: provider.name,
        error: err.message,
        timestamp: new Date().toISOString(),
      };
    }
  }
}

export const aiService = new AIService();
