/**
 * Strips markdown code fences from a string returned by the LLM executor.
 * Handles optional language tags (e.g. ```typescript ... ```).
 * Falls back to the trimmed raw string if no fences are found.
 */
export function extractCode(raw: string): string {
  const match = raw.match(/```(?:\w+)?\n([\s\S]*?)```/);
  return (match?.[1] ?? raw).trim();
}
