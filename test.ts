import { runCodePatchingPipeline } from './engine';
import { extractCode } from './utils';

const requirements = `
Crear una función segura que busque un usuario en la base de datos por su ID y retorne sus datos.
El ID debe estar tipado y la función debe manejar errores de forma segura.
`;

const dangerousCode = `
function getUser(id) {
    // Código sin tipar, expuesto y sin try-catch
    const query = "SELECT * FROM users WHERE id = " + id;
    const result = db.execute(query);
    return result;
}
`;

async function main() {
  const result = await runCodePatchingPipeline(dangerousCode, requirements);

  console.log('\n════════════════════════════════════════════════════');
  console.log('📊 METADATA DEL PIPELINE');
  console.log('════════════════════════════════════════════════════');
  console.log(`  Veredicto   : ${result.approved ? '✅ APROBADO' : '⚠️  NO APROBADO'}`);
  console.log(`  Iteraciones : ${result.iterations} / 3`);

  for (const log of result.iterationLogs) {
    const icon = log.verdict === 'APPROVED' ? '✅' : '❌';
    console.log(`\n  ${icon} Iter ${log.iteration} — ${log.verdict}`);
    if (log.errors.length > 0) {
      log.errors.forEach((e) => console.log(`     · ${e}`));
    } else {
      console.log(`     Review: ${log.review.slice(0, 120)}...`);
    }
  }

  console.log('\n════════════════════════════════════════════════════');
  console.log('📝 CÓDIGO FINAL');
  console.log('════════════════════════════════════════════════════\n');
  console.log(extractCode(result.code));
}

main().catch((err) => {
  console.error('Error fatal:', err);
  process.exit(1);
});
