/** Node-side bridge used by tests and non-bundled tools. The browser build aliases this module to prompt-assets.browser.js. */
export * from '../host/prompt-files.js'
// Keep the Node bridge's expert-prompt surface aligned with its browser twin.
export { MAX_EXPERT_PROMPT_CHARS, normalizeExpertPrompt } from '../shared/expert-prompt.js'
export * from '../shared/iteration-policy.js'
