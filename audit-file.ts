import * as fs from 'fs/promises';
import * as path from 'path';
import { runCodePatchingPipeline } from './engine';

function extractCode(raw: string): string {
  const match = raw.match(/```(?:\w+)?\n([\s\S]*?)```/);
  return match ? match[1].trim() : raw.trim();
}

async function main() {
  const [, , sourceArg, reqsArg] = process.argv;

  if (!sourceArg || !reqsArg) {
    console.error('Uso: npx tsx audit-file.ts <archivo-fuente> <archivo-requerimientos>');
    console.error('Ej:  npx tsx audit-file.ts src/user.ts reqs/user-reqs.md');
    process.exit(1);
  }

  const sourcePath = path.resolve(sourceArg);
  const reqsPath = path.resolve(reqsArg);

  console.log(`\n📂 Archivo fuente:        ${sourcePath}`);
  console.log(`📋 Archivo requerimientos: ${reqsPath}`);

  const [sourceCode, requirements] = await Promise.all([
    fs.readFile(sourcePath, 'utf-8'),
    fs.readFile(reqsPath, 'utf-8'),
  ]);

  const result = await runCodePatchingPipeline(sourceCode, requirements);

  const cleanCode = extractCode(result.code);
  await fs.writeFile(sourcePath, cleanCode, 'utf-8');

  console.log('\n════════════════════════════════════════');
  console.log('📊 METADATA DEL PIPELINE');
  console.log('════════════════════════════════════════');
  console.log(`  Veredicto final : ${result.approved ? '✅ APROBADO' : '⚠️  NO APROBADO'}`);
  console.log(`  Iteraciones     : ${result.iterations} / 3`);
  console.log(`  Archivo escrito : ${sourcePath}`);

  for (const log of result.iterationLogs) {
    const icon = log.verdict === 'APPROVED' ? '✅' : '❌';
    console.log(`\n  ${icon} Iter ${log.iteration} — ${log.verdict}`);
    if (log.errors.length > 0) {
      log.errors.forEach((e) => console.log(`     · ${e}`));
    }
  }

  console.log('\n════════════════════════════════════════\n');
}

main().catch((err) => {
  console.error('Error fatal:', err);
  process.exit(1);
});
