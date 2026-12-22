/** Tells the UI which optional integrations are configured. Never returns the values. */
export function GET() {
  const has = (k: string) => Boolean(process.env[k]);
  return Response.json({
    ai: process.env.SKY_AI_PROVIDER !== "off" && (has("ANTHROPIC_API_KEY") || has("ANTHROPIC_AUTH_TOKEN") || process.env.SKY_AI_PROVIDER === "claude"),
    openweather: has("OPENWEATHER_API_KEY"),
    supabase: has("NEXT_PUBLIC_SUPABASE_URL") && has("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  });
}
