import { createClient } from '@supabase/supabase-js';
import { runCodePatchingPipeline } from '../../../../engine';
import { extractCode } from '../../../../utils';

// ── CORS ──────────────────────────────────────────────────────────────────────

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-api-key',
  'Access-Control-Max-Age': '86400',
};

function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers as HeadersInit | undefined);
  headers.set('Content-Type', 'application/json');
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(JSON.stringify(body), { ...init, headers });
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

// ── Supabase client (service role — bypasses RLS) ─────────────────────────────

function getDb() {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars');
  return createClient(url, key);
}

// ── POST /api/v1/audit ────────────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  // ── 1. Parse body ─────────────────────────────────────────────────────────
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (typeof body !== 'object' || body === null) {
    return json({ error: 'Body must be a JSON object' }, { status: 400 });
  }

  const { code, requirements, commit_sha, branch_name } = body as Record<string, unknown>;

  if (typeof code !== 'string' || !code.trim()) {
    return json({ error: '"code" must be a non-empty string' }, { status: 400 });
  }
  if (typeof requirements !== 'string' || !requirements.trim()) {
    return json({ error: '"requirements" must be a non-empty string' }, { status: 400 });
  }

  // ── 2. Authenticate via x-api-key header ─────────────────────────────────
  const apiKey = request.headers.get('x-api-key');
  if (!apiKey) {
    return json({ error: 'Missing x-api-key header' }, { status: 401 });
  }

  const db = getDb();

  const { data: project, error: projectError } = await db
    .from('cae_projects')
    .select('id')
    .eq('api_key', apiKey)
    .single();

  if (projectError || !project) {
    return json({ error: 'Invalid or unknown API key' }, { status: 401 });
  }

  // ── 3. Open audit session ─────────────────────────────────────────────────
  const { data: session, error: sessionError } = await db
    .from('cae_audit_sessions')
    .insert({
      project_id: project.id,
      commit_sha: typeof commit_sha === 'string' ? commit_sha : null,
      branch_name: typeof branch_name === 'string' ? branch_name : null,
      status: 'running',
    })
    .select('id')
    .single();

  if (sessionError || !session) {
    return json({ error: 'Failed to create audit session' }, { status: 500 });
  }

  const sessionId = session.id as string;

  // ── 4. Run AI pipeline ────────────────────────────────────────────────────
  let pipelineResult;
  try {
    pipelineResult = await runCodePatchingPipeline(code, requirements);
  } catch (err) {
    await db
      .from('cae_audit_sessions')
      .update({ status: 'rejected', total_iterations: 0 })
      .eq('id', sessionId);

    return json({ error: 'Pipeline execution failed', detail: String(err) }, { status: 500 });
  }

  // ── 5. Persist per-iteration logs ─────────────────────────────────────────
  if (pipelineResult.iterationLogs.length > 0) {
    await db.from('cae_audit_logs').insert(
      pipelineResult.iterationLogs.map((log) => ({
        session_id: sessionId,
        iteration_number: log.iteration,
        generated_code: log.code,
        auditor_status: log.verdict,
        auditor_review: log.review,
        errors: log.errors,
      })),
    );
  }

  // ── 6. Close session with final status ───────────────────────────────────
  await db
    .from('cae_audit_sessions')
    .update({
      status: pipelineResult.approved ? 'approved' : 'rejected',
      total_iterations: pipelineResult.iterations,
    })
    .eq('id', sessionId);

  // ── 7. Return result ──────────────────────────────────────────────────────
  return json({
    session_id: sessionId,
    approved: pipelineResult.approved,
    iterations: pipelineResult.iterations,
    code: extractCode(pipelineResult.code),
    logs: pipelineResult.iterationLogs.map((log) => ({
      iteration: log.iteration,
      verdict: log.verdict,
      review: log.review,
      errors: log.errors,
    })),
  });
}
