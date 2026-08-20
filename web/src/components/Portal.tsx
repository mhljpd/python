import { type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** 统一浮层挂载点：渲染到 document.body，SSR 环境下安全返回 null */
export function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null
  return createPortal(children, document.body)
}
