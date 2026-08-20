import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { settingsApi, type AiSettings } from '../api'
import { ApiError } from '../api/client'
import { useModalFocus } from '../hooks/useModalFocus'
import { ConfirmModal } from './ConfirmModal'
import { Portal } from './Portal'
import { useToast } from './Toast'

export function AiSettingsModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const modalRef = useModalFocus<HTMLDivElement>()
  const [data, setData] = useState<AiSettings | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [cooldownHours, setCooldownHours] = useState(24)
  const [okMsg, setOkMsg] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [showClearConfirm, setShowClearConfirm] = useState(false)

  const load = useCallback(async () => {
    const s = await settingsApi.getAi()
    setData(s)
    setBaseUrl(s.baseUrl)
    setModel(s.model)
    setCooldownHours(s.cooldownHours)
    setApiKey('')
  }, [])

  useEffect(() => {
    load().catch((e) =>
      toast.error(e instanceof ApiError ? e.message : '加载失败'),
    )
  }, [load, toast])

  function applyPreset(id: string) {
    const p = data?.presets.find((x) => x.id === id)
    if (!p) return
    setBaseUrl(p.baseUrl)
    setModel(p.model)
    setOkMsg(`已套用 ${p.label} 预设，请填写 API Key 后保存`)
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setOkMsg('')
    setSaving(true)
    try {
      const next = await settingsApi.saveAi({
        apiKey: apiKey.trim() || undefined,
        baseUrl: baseUrl.trim(),
        model: model.trim(),
        cooldownHours,
      })
      setApiKey('')
      setOkMsg(
        next.mode === 'live'
          ? '已保存，当前为正式分析模式'
          : '已保存，未配置 Key，仍为演示模式',
      )
      await load()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function onClearKey() {
    setOkMsg('')
    setSaving(true)
    try {
      await settingsApi.saveAi({ clearApiKey: true })
      setApiKey('')
      setShowClearConfirm(false)
      setOkMsg('已清除 API Key')
      await load()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '清除失败')
    } finally {
      setSaving(false)
    }
  }

  async function onTest() {
    setOkMsg('')
    setTesting(true)
    try {
      const r = await settingsApi.testAi()
      setOkMsg(`连通成功 · 模型 ${r.model}`)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '测试失败')
    } finally {
      setTesting(false)
    }
  }

  return (
    <Portal>
      <div ref={modalRef} className="modal-backdrop" onClick={onClose}>
      <form
        className="modal"
        style={{ width: 'min(520px, 100%)', maxHeight: '90vh', overflow: 'auto' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={onSave}
      >
        <h2>分析配置</h2>
        <p style={{ margin: '0 0 12px', color: 'var(--text-3)', fontSize: 12.5 }}>
          OpenAI 兼容接口 · Key 仅保存在服务端
          {data && (
            <>
              {' '}
              · 当前{data.mode === 'live' ? '正式分析' : '演示分析'}
              {data.hasApiKey ? ` · ${data.apiKeyMasked}` : ''}
            </>
          )}
        </p>

        {okMsg && (
          <div className="note-box" style={{ marginBottom: 12 }}>
            {okMsg}
          </div>
        )}

        <div className="tag-row" style={{ marginBottom: 12 }}>
          {(data?.presets || []).map((p) => (
            <button
              key={p.id}
              type="button"
              className="btn-ghost"
              onClick={() => applyPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="field">
          <label>API Key</label>
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={data?.hasApiKey ? '留空则保持现有 Key 不变' : '粘贴 API Key'}
          />
        </div>
        <div className="field">
          <label>Base URL</label>
          <input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.deepseek.com/v1"
            required
          />
        </div>
        <div className="field">
          <label>模型名</label>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="deepseek-chat"
            required
          />
        </div>
        <div className="field">
          <label>自动分析冷却（小时）</label>
          <input
            type="number"
            min={0}
            step={1}
            value={cooldownHours}
            onChange={(e) => setCooldownHours(Number(e.target.value))}
          />
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-ghost"
            disabled={saving || !data?.hasApiKey}
            onClick={() => setShowClearConfirm(true)}
          >
            清除 Key
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={testing || saving}
            onClick={onTest}
          >
            {testing ? '测试中…' : '测试连通'}
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            关闭
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
        </div>
      </form>

      {showClearConfirm && (
        <ConfirmModal
          title="确认清除 API Key"
          message="清除后将回到演示分析模式，已生成的 AI 画像不会被删除。"
          confirmText="清除"
          cancelText="取消"
          danger
          onConfirm={onClearKey}
          onClose={() => setShowClearConfirm(false)}
        />
      )}
    </div>
    </Portal>
  )
}
