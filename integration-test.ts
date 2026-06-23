import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { runCodePatchingPipeline } from './engine';
import { extractCode } from './utils';

dotenv.config();

// ── Config ────────────────────────────────────────────────────────────────────

const TEST_API_KEY = 'cae-test-key-2026';
const TEST_PROJECT_NAME = 'core-agent-engine (integration test)';

const SAMPLE_CODE = `
function getUser(id) {
  const query = "SELECT * FROM users WHERE id = " + id;
  return db.execute(query);
}
`;

const SAMPLE_REQUIREMENTS = `
Crear una función TypeScript segura que busque un usuario en la base de datos por su ID.
El ID debe estar tipado como string, la función debe tener try/catch y no debe ser vulnerable a SQL injection.
`;

// ── Helpers ───────────────────────────────────────────────────────────────────

function getDb() {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env');
  return createClient(url, key);
}

function ok(label: string, value: unknown) {
  console.log(`  ✅ ${label}:`, value);
}

function fail(label: string, err: unknown): never {
  console.error(`  ❌ ${label}:`, err);
  process.exit(1);
}

// ── Test ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n══════════════════════════════════════════════════════════');
  console.log('🧪  INTEGRATION TEST — core-agent-engine + Supabase');
  console.log('══════════════════════════════════════════════════════════\n');

  const db = getDb();

  // 1. Upsert test project
  console.log('📦 [1/6] Registrando proyecto de prueba en cae_projects...');
  const { data: project, error: pe } = await db
    .from('cae_projects')
    .upsert({ name: TEST_PROJECT_NAME, api_key: TEST_API_KEY }, { onConflict: 'api_key' })
    .select('id')
    .single();
  if (pe || !project) fail('upsert cae_projects', pe);
  ok('project_id', project.id);

  // 2. Validate API key (mirrors route logic)
  console.log('\n🔑 [2/6] Validando x-api-key contra cae_projects...');
  const { data: found, error: fe } = await db
    .from('cae_projects')
    .select('id')
    .eq('api_key', TEST_API_KEY)
    .single();
  if (fe || !found) fail('validar api_key', fe);
  ok('API key válida, project_id', found.id);

  // 3. Open audit session
  console.log('\n📋 [3/6] Abriendo audit session...');
  const { data: session, error: se } = await db
    .from('cae_audit_sessions')
    .insert({
      project_id: found.id,
      commit_sha: 'test-sha-001',
      branch_name: 'integration-test',
      status: 'running',
    })
    .select('id')
    .single();
  if (se || !session) fail('crear cae_audit_sessions', se);
  ok('session_id', session.id);

  // 4. Run AI pipeline
  console.log('\n🤖 [4/6] Ejecutando runCodePatchingPipeline...');
  const result = await runCodePatchingPipeline(SAMPLE_CODE, SAMPLE_REQUIREMENTS);
  ok('approved', result.approved);
  ok('iterations', result.iterations);

  // 5. Persist iteration logs
  console.log('\n💾 [5/6] Guardando logs en cae_audit_logs...');
  const { error: le } = await db.from('cae_audit_logs').insert(
    result.iterationLogs.map((log) => ({
      session_id: session.id,
      iteration_number: log.iteration,
      generated_code: log.code,
      auditor_status: log.verdict,
      auditor_review: log.review,
      errors: log.errors,
    })),
  );
  if (le) fail('insertar cae_audit_logs', le);
  ok('logs insertados', result.iterationLogs.length);

  // 6. Close session
  console.log('\n🔒 [6/6] Actualizando estado de la sesión...');
  const { error: ue } = await db
    .from('cae_audit_sessions')
    .update({
      status: result.approved ? 'approved' : 'rejected',
      total_iterations: result.iterations,
    })
    .eq('id', session.id);
  if (ue) fail('actualizar cae_audit_sessions', ue);
  ok('status', result.approved ? 'approved' : 'rejected');

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════');
  console.log('✅  INTEGRATION TEST COMPLETADO');
  console.log('══════════════════════════════════════════════════════════');
  console.log(`  Session ID   : ${session.id}`);
  console.log(`  Aprobado     : ${result.approved}`);
  console.log(`  Iteraciones  : ${result.iterations} / 3`);
  console.log(`  Logs en DB   : ${result.iterationLogs.length}`);
  console.log('\n📝 CÓDIGO FINAL LIMPIO:\n');
  console.log(extractCode(result.code));
  console.log('\n══════════════════════════════════════════════════════════\n');
}

main().catch((err) => {
  console.error('\n💥 Error fatal:', err);
  process.exit(1);
});
