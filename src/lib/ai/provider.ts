import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "./context";

export interface AskInput {
  question: string;
  history: { role: "user" | "assistant"; text: string }[];
  language: string;
  weather: string;
}

/** Swap this implementation to use another LLM vendor: yield text as it arrives, throw before the first chunk on failure. */
export type AiProvider = (input: AskInput, signal: AbortSignal) => AsyncGenerator<string>;

export class AiRefused extends Error {}

let client: Anthropic | null = null;

export const claude: AiProvider = async function* (input, signal) {
  client ??= new Anthropic({ timeout: 45_000, maxRetries: 1 });
  const stream = client.beta.messages.stream(
    {
      model: process.env.ANTHROPIC_MODEL || "claude-opus-5-6",
      max_tokens: 16000,
      output_config: { effort: "low" },
      // If a safety classifier declines, the API retries on a suitable model within the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [
        ...input.history.map((m) => ({ role: m.role, content: m.text })),
        {
          role: "user" as const,
          content: `<weather_data>${input.weather}</weather_data>\n<answer_language>${input.language}</answer_language>\n<question>${input.question}</question>`,
        },
      ],
    },
    { signal },
  );
  for await (const e of stream) {
    if (e.type === "content_block_delta" && e.delta.type === "text_delta") yield e.delta.text;
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") throw new AiRefused();
};

/** After an authentication failure, stop trying for a while so every question does not wait on it. */
let pausedUntil = 0;

export function activeProvider(): AiProvider | null {
  if (process.env.SKY_AI_PROVIDER === "off" || Date.now() < pausedUntil) return null;
  return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.SKY_AI_PROVIDER === "claude" ? claude : null;
}

export function describeFailure(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    pausedUntil = Date.now() + 300_000;
    return "The AI credentials were rejected.";
  }
  if (e instanceof Anthropic.RateLimitError) return "The AI service is busy.";
  if (e instanceof Anthropic.APIConnectionError) return "The AI service could not be reached.";
  if (e instanceof Anthropic.APIError) return "The AI service returned an error.";
  if (e instanceof AiRefused) return "The AI service declined this question.";
  return "The AI service is not available.";
}
