#!/usr/bin/env node
/**
 * @deprecated Retired automatic rubric grader. Rubric scores and hard-coded
 * quality weights are not acceptance gates for Prompt Expert output.
 */
console.error('prompt-grade.mjs is retired and does not call any model or output a grade.')
console.error('Use the explicit-plan runner for raw observations: node scripts/prompt-test-runner.mjs --plan <plan.json> --validate-only')
process.exit(2)
