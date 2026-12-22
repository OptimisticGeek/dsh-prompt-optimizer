#!/usr/bin/env node
/**
 * @deprecated Retired legacy generator. It pinned an old baseline module and
 * the obsolete multi-scene catalogue, so its outputs are not acceptance evidence.
 */
console.error('prompt-eval.mjs is retired and does not call any model.')
console.error('Use the explicit-plan runner instead: node scripts/prompt-test-runner.mjs --plan <plan.json> --validate-only')
process.exit(2)
