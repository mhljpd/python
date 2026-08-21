import { useState, type KeyboardEvent } from 'react'

export function TagInput({
  tags,
  onChange,
}: {
  tags: string[]
  onChange: (tags: string[]) => void
}) {
  const [input, setInput] = useState('')

  function addTag(raw: string) {
    const tag = raw.trim()
    if (!tag) return
    if (tags.includes(tag)) return
    onChange([...tags, tag])
  }

  function removeTag(tag: string) {
    onChange(tags.filter((t) => t !== tag))
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      addTag(input)
      setInput('')
    }
  }

  return (
    <div className="tag-input-wrap">
      {tags.map((t) => (
        <span className="tag-input-tag" key={t}>
          {t}
          <button
            type="button"
            className="tag-input-remove"
            onClick={() => removeTag(t)}
            aria-label={`移除标签「${t}」`}
          >
            ×
          </button>
        </span>
      ))}
      <input
        className="tag-input-field"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          addTag(input)
          setInput('')
        }}
        placeholder={tags.length === 0 ? '输入标签后回车' : ''}
      />
    </div>
  )
}