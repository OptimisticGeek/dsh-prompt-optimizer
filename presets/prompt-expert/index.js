/**
 * Local subpath plugin for the integrated Prompt Expert preset.
 *
 * A workspace-linked bundle is loaded from its real path, outside DSH's own
 * node_modules. Importing `@deepseek-ai/dsh-agent-preset` by bare package name
 * therefore fails in that layout. Keep this entry self-contained and implement
 * the same tiny preset-declaration contract using Cordis' public global symbols:
 * register the declaration with `agentPresets` and preserve child EntryGroup
 * expressions until their own plugins load.
 */
const SERVICE_INIT = Symbol.for('cordis.init')
const ENTRY_GROUP = Symbol.for('cordis.group')

export default class PromptExpertPreset {
  static inject = ['agentPresets']
  /** Preserve child !!js expressions until each child plugin resolves them. */
  static [ENTRY_GROUP] = true

  constructor(ctx, config) {
    this.ctx = ctx
    this.config = config
  }

  async* [SERVICE_INIT]() {
    yield await this.ctx.agentPresets.register(this.config)
  }
}
