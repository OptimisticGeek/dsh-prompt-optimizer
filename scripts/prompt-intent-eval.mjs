#!/usr/bin/env node
/**
 * @deprecated Retired semantic regression runner.
 *
 * The old script pinned an obsolete built-in prompt/config shape and retried
 * requests on its own. Batch execution now lives in the explicit-plan runner;
 * no score or pass conclusion is produced here.
 */
console.error('prompt-intent-eval.mjs is retired and does not call any model.')
console.error('Use the explicit-plan runner instead: node scripts/prompt-test-runner.mjs --plan <plan.json> --validate-only')
process.exit(2)
