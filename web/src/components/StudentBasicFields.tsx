import type { StudentBasicFormValue } from './studentForm'
import { DateField } from './DateField'
import { DropdownSelect } from './DropdownSelect'
import { TagInput } from './TagInput'

/** 学籍卡字段，视觉与系统深色卡片/表单一致 */
export function StudentBasicFields({
  form,
  setForm,
  classes,
  showSystemId = false,
}: {
  form: StudentBasicFormValue
  setForm: (next: StudentBasicFormValue) => void
  classes: string[]
  showSystemId?: boolean
}) {
  const set = (patch: Partial<StudentBasicFormValue>) =>
    setForm({ ...form, ...patch })

  const classOptions =
    form.className && !classes.includes(form.className)
      ? [form.className, ...classes]
      : classes

  return (
    <>
      <div className="card">
        <div className="card-title">基本信息</div>
        <div className="card-sub">按学籍卡模板采集</div>
        <div className="form-grid">
          <div className="field">
            <label>所在班级 *</label>
            <DropdownSelect
              value={form.className || ''}
              onChange={(v) => set({ className: v })}
              options={
                [
                  { value: '', label: '请选择班级' },
                  ...classOptions.map((c) => ({ value: c, label: c })),
                ] as { value: string; label: string }[]
              }
              width="100%"
              ariaLabel="所在班级"
            />
          </div>
          <div className="field">
            <label>系统编号</label>
            {showSystemId && form.id ? (
              <input value={form.id} disabled readOnly />
            ) : (
              <input value="新建后自动生成" disabled readOnly />
            )}
          </div>
          <div className="field">
            <label>学生姓名 *</label>
            <input
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label>电话</label>
            <input
              value={form.phone}
              onChange={(e) => set({ phone: e.target.value })}
            />
          </div>
          <div className="field">
            <label>性别</label>
            <DropdownSelect
              value={(form.gender as '男' | '女') || ('男' as const)}
              onChange={(v) => set({ gender: v as '男' | '女' })}
              options={['男', '女']}
              width="100%"
              ariaLabel="性别"
            />
          </div>
          <div className="field">
            <label>学历</label>
            <input
              value={form.education}
              onChange={(e) => set({ education: e.target.value })}
            />
          </div>
          <div className="field">
            <label>专业</label>
            <input
              value={form.major}
              onChange={(e) => set({ major: e.target.value })}
            />
          </div>
          <div className="field">
            <label>毕业时间</label>
            <DateField
              value={form.graduationDate}
              onChange={(graduationDate) => set({ graduationDate })}
            />
          </div>
          <div className="field">
            <label>试听进班时间 *</label>
            <DateField
              value={form.enrollDate}
              onChange={(enrollDate) => set({ enrollDate })}
              required
            />
          </div>
          <div className="field">
            <label>离开班级时间</label>
            <DateField
              value={form.leaveClassDate}
              onChange={(leaveClassDate) => set({ leaveClassDate })}
            />
          </div>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label>标签（回车添加）</label>
            <TagInput
              tags={form.tags}
              onChange={(tags) => set({ tags })}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">特殊备注情况</div>
        <div className="field" style={{ marginBottom: 0, marginTop: 12 }}>
          <textarea
            value={form.note}
            onChange={(e) => set({ note: e.target.value })}
            rows={3}
          />
        </div>
      </div>

      <div className="card">
        <div className="card-title">签约意向沟通及问题反馈</div>
        <div className="field" style={{ marginTop: 12 }}>
          <label>沟通及问题反馈</label>
          <textarea
            value={form.contractFeedback}
            onChange={(e) => set({ contractFeedback: e.target.value })}
            rows={3}
          />
        </div>
        <div className="field">
          <label>是否签约</label>
          <div className="contract-row">
            <label className="radio">
              <input
                type="radio"
                name="contracted"
                checked={form.contracted === '是'}
                onChange={() => set({ contracted: '是', notContractReason: '' })}
              />
              是
            </label>
            <label className="radio">
              <input
                type="radio"
                name="contracted"
                checked={form.contracted === '否'}
                onChange={() => set({ contracted: '否', contractDate: '' })}
              />
              否
            </label>
          </div>
        </div>
        {form.contracted === '是' && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label>签约日期</label>
            <DateField
              value={form.contractDate}
              onChange={(contractDate) => set({ contractDate })}
            />
          </div>
        )}
        {form.contracted === '否' && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label>未签约原因</label>
            <textarea
              value={form.notContractReason}
              onChange={(e) => set({ notContractReason: e.target.value })}
              rows={2}
              placeholder="请填写未签约原因"
            />
          </div>
        )}
      </div>
    </>
  )
}
