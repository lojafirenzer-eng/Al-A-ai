/**
 * Structured JSON answers from Claude (Messages API `output_config.format`).
 * Claude 5.5 models reject forced tool use (tool_choice "tool"/"any"), so schema-shaped answers
 * come from structured outputs instead: every object must be closed (additionalProperties: false).
 */

type JsonSchema = { [k: string]: unknown };

/** Deep copy of a JSON Schema with `additionalProperties: false` on every object. PURE. */
export function closeSchema<T>(schema: T): T {
  if (Array.isArray(schema)) return schema.map((s) => closeSchema(s)) as unknown as T;
  if (!schema || typeof schema !== 'object') return schema;
  const out: JsonSchema = {};
  for (const [k, v] of Object.entries(schema as JsonSchema)) out[k] = closeSchema(v);
  if (out.type === 'object') out.additionalProperties = false;
  return out as T;
}

export function jsonOutputConfig(schema: unknown) {
  return { format: { type: 'json_schema', schema: closeSchema(schema) } };
}

/** The JSON object in Claude's answer, or null (no text, cut by max_tokens, refusal or not JSON). */
export function readJsonAnswer(body: Record<string, unknown>): Record<string, unknown> | null {
  if (body.stop_reason === 'max_tokens' || body.stop_reason === 'refusal') return null;
  const content = Array.isArray(body.content) ? (body.content as Array<Record<string, unknown>>) : [];
  const text = content
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text as string)
    .join('');
  if (!text.trim()) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
