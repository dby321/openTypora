import { Extension, InputRule } from '@tiptap/core'
import { get, has } from 'node-emoji'
import { settings } from '../composables/useSettings'

const emojiRegex = /:([a-zA-Z][a-zA-Z0-9_+-]*):$/

export const EmojiShortcode = Extension.create({
  name: 'emojiShortcode',
  addInputRules() {
    return [
      new InputRule({
        find: emojiRegex,
        handler: ({ state, range, match, chain }) => {
          if (!settings.emojiShortcodes) return null
          const name = match[1]
          if (!has(name)) return null
          const emoji = get(name)
          if (!emoji) return null
          if (state.selection.$from.parent.type.name === 'codeBlock') return null
          if (state.selection.$from.marks().some((m) => m.type.name === 'code')) return null
          return chain().insertContentAt({ from: range.from, to: range.to }, emoji).run()
        },
      }),
    ]
  },
})
