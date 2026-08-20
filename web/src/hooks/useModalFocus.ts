import { useEffect, useRef } from 'react'

export function useModalFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const focusable = el.querySelector<HTMLElement>(
      'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href]',
    )
    focusable?.focus()
  }, [])

  return ref
}
