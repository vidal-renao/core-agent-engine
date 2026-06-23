import * as path from 'path';
import * as fs from 'fs/promises';
import { runCodePatchingPipeline } from '../engine';

// ── Helpers ────────────────────────────────────────────────────────────────────

function extractCode(raw: string): string {
  const match = raw.match(/```(?:\w+)?\n([\s\S]*?)```/);
  return match ? match[1].trim() : raw.trim();
}

async function findReqsFile(absSourcePath: string): Promise<string | null> {
  const basename = path.basename(absSourcePath, path.extname(absSourcePath));
  const projectRoot = path.resolve(path.dirname(absSourcePath), '..');
  const reqsDir = path.join(projectRoot, 'reqs');

  const candidates = [
    `${basename}-reqs.md`,
    `${basename}.md`,
    `${basename}-requirements.md`,
    `${basename}-req.md`,
  ];

  for (const candidate of candidates) {
    try {
      const full = path.join(reqsDir, candidate);
      await fs.access(full);
      return full;
    } catch {
      // try next candidate
    }
  }

  return null;
}

// ── Audit a single file ────────────────────────────────────────────────────────

async function auditFile(filePath: string): Promise<void> {
  const absPath = path.resolve(filePath);
  const label = path.basename(absPath);

  const reqsFile = await findReqsFile(absPath);

  if (!reqsFile) {
    console.log(`\n⚠️  [SKIP] Sin reqs para ${label} — auditoría omitida.`);
    return;
  }

  console.log(`\n🔍 Auditando: ${label}`);
  console.log(`   Reqs:       ${path.basename(reqsFile)}`);

  const [sourceCode, requirements] = await Promise.all([
    fs.readFile(absPath, 'utf-8'),
    fs.readFile(reqsFile, 'utf-8'),
  ]);

  const result = await runCodePatchingPipeline(sourceCode, requirements);

  if (result.approved) {
    const cleanCode = extractCode(result.code);
    await fs.writeFile(absPath, cleanCode, 'utf-8');
    console.log(`\n✅ ${label} APROBADO en ${result.iterations} iteración(es). Añadido al commit.`);
    // lint-staged auto-stages the modified file on exit 0
  } else {
    const lastLog = result.iterationLogs.at(-1);

    console.error(`\n╔══════════════════════════════════════════════════════╗`);
    console.error(`║  🚫 COMMIT BLOQUEADO                                  ║`);
    console.error(`║  Archivo  : ${label.padEnd(40)}║`);
    console.error(`║  Motivo   : No aprobado tras ${result.iterations} iteración(es)      ║`);
    console.error(`╠══════════════════════════════════════════════════════╣`);

    if (lastLog?.errors?.length) {
      lastLog.errors.forEach((e) =>
        console.error(`║  · ${e.slice(0, 50).padEnd(50)}║`)
      );
    }

    console.error(`╚══════════════════════════════════════════════════════╝\n`);
    process.exit(1);
  }
}

// ── Entry point ────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const files = process.argv.slice(2);

  if (files.length === 0) {
    console.log('Nada que auditar en src/.');
    process.exit(0);
  }

  for (const file of files) {
    await auditFile(file);
  }
}

main().catch((err) => {
  console.error('Error fatal en pre-commit-audit:', err);
  process.exit(1);
});
