import { generateText, generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import * as dotenv from 'dotenv';
import { extractCode } from './utils';

dotenv.config();

// ── Tipos públicos ─────────────────────────────────────────────────────────────

export interface IterationLog {
  iteration: number;
  verdict: 'APPROVED' | 'REJECTED';
  review: string;
  errors: string[];
  code: string;
}

export interface PipelineResult {
  code: string;
  approved: boolean;
  iterations: number;
  iterationLogs: IterationLog[];
}

// ── Schemas ────────────────────────────────────────────────────────────────────

const AuditSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  criticalReview: z.string().describe('Análisis detallado de por qué el código cumple o falla.'),
  errors: z.array(z.string()).describe('Lista de fallos de seguridad, rendimiento, tipado o arquitectura encontrados.'),
});

// ── Prompts ────────────────────────────────────────────────────────────────────

const EXECUTOR_SYSTEM = `Actúas como un Ingeniero de Software Fullstack Senior experto en TypeScript, Next.js y arquitecturas seguras.
Tu única misión es escribir código perfecto o corregir el código existente basándote estrictamente en el feedback del Auditor.
Devuelve SIEMPRE el código limpio dentro de bloques de código markdown (\`\`\`typescript ... \`\`\`). No des explicaciones innecesarias fuera del código.`;

const AUDITOR_SYSTEM = `Actúas como un Solution Architect y Auditor de Seguridad Cloud.
Tu trabajo es auditar de forma implacable el código entregado.
Busca: fallos de tipado (any), vulnerabilidades de seguridad, inyecciones, falta de manejo de errores (try/catch), o código ineficiente.
Sé extremadamente estricto. No apruebes nada que no sea de nivel de producción corporativa.`;

// ── Pipeline ───────────────────────────────────────────────────────────────────

export async function runCodePatchingPipeline(
  brokenCode: string,
  requirements: string,
): Promise<PipelineResult> {
  let currentCode = brokenCode;
  let auditFeedback = 'Primer intento de optimización y limpieza.';
  let isApproved = false;
  let iteration = 0;
  const maxIterations = 3;
  const iterationLogs: IterationLog[] = [];

  console.log(`\n==================================================`);
  console.log(`🚀 INICIANDO PIPELINE DE AUDITORÍA AUTÓNOMA`);
  console.log(`==================================================`);

  while (!isApproved && iteration < maxIterations) {
    iteration++;
    console.log(`\n🤖 [Iteración ${iteration}/${maxIterations}] - Claude Sonnet ejecutando correcciones...`);

    const executorResponse = await generateText({
      model: anthropic('claude-sonnet-4-6'),
      system: EXECUTOR_SYSTEM,
      prompt: `Requerimientos del sistema: ${requirements}\n\nCódigo actual:\n${currentCode}\n\nFeedback del Auditor:\n${auditFeedback}\n\nPor favor, genera la versión corregida e impecable del código:`,
      temperature: 0.2,
    });

    currentCode = executorResponse.text;
    console.log(`⚙️  Código regenerado. Enviando a auditoría...`);
    console.log(`🧐 [Iteración ${iteration}/${maxIterations}] - Claude Haiku ejecutando auditoría estricta...`);

    const auditorResponse = await generateObject({
      model: anthropic('claude-haiku-4-5-20251001'),
      system: AUDITOR_SYSTEM,
      schema: AuditSchema,
      prompt: `Requerimientos originales: ${requirements}\n\nCódigo a evaluar:\n${currentCode}`,
      temperature: 0.0,
    });

    const auditResult = auditorResponse.object;

    const log: IterationLog = {
      iteration,
      verdict: auditResult.status,
      review: auditResult.criticalReview,
      errors: auditResult.errors,
      code: extractCode(currentCode),
    };
    iterationLogs.push(log);

    if (auditResult.status === 'APPROVED') {
      isApproved = true;
      console.log(`\n██████████████████████████████████████████████████`);
      console.log(`✅ ¡CÓDIGO APROBADO EN LA ITERACIÓN ${iteration}!`);
      console.log(`Review: ${auditResult.criticalReview}`);
      console.log(`██████████████████████████████████████████████████\n`);
    } else {
      console.log(`❌ RECHAZADO — ${auditResult.errors.length} fallo(s) crítico(s).`);
      console.log(`Crítica: ${auditResult.criticalReview}`);
      auditFeedback =
        `El código previo fue RECHAZADO por los siguientes motivos:\n` +
        auditResult.errors.map((e) => `- ${e}`).join('\n') +
        `\nPor favor, soluciona cada uno de estos puntos de forma obligatoria.`;
    }
  }

  if (!isApproved) {
    console.log(`\n⚠️  Límite de ${maxIterations} iteraciones alcanzado sin aprobación. Retornando última versión.`);
  }

  return {
    code: currentCode,
    approved: isApproved,
    iterations: iteration,
    iterationLogs,
  };
}
