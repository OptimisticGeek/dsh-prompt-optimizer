#!/usr/bin/env node
/**
 * @deprecated Retired routing probe tied to the old five-scene catalogue.
 * Its accuracy score is not evidence for the current plugin.
 */
console.error('prompt-route-eval.mjs is retired and does not call any model or output an accuracy score.')
console.error('Use the explicit-plan runner instead: node scripts/prompt-test-runner.mjs --plan <plan.json> --validate-only')
process.exit(2)
