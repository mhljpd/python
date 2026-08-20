import { useEffect, useRef } from 'react'
import { Portal } from './Portal'

export function ConfirmModal({
  title,
  message,
  confirmText = '确认',
  cancelText = '取消',
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    confirmRef.current?.focus()
  }, [])

  return (
    <Portal>
      <div
        className="modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
      >
        <div className="modal" style={{ width: 'min(420px, 100%)' }}>
          <h2 id="confirm-title" style={{ margin: '0 0 8px', fontSize: 17 }}>
            {title}
          </h2>
          <p
            style={{
              margin: 0,
              color: 'var(--text-2)',
              fontSize: 13,
              lineHeight: 1.6,
              whiteSpace: 'pre-line',
            }}
          >
            {message}
          </p>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              {cancelText}
            </button>
            <button
              ref={confirmRef}
              type="button"
              className={danger ? 'btn-danger' : 'btn-primary'}
              onClick={onConfirm}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
