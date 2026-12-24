import { Input, Select, Space } from 'antd'

const fields = [
  { label: '分', min: 0, max: 59 },
  { label: '时', min: 0, max: 23 },
  { label: '日', min: 1, max: 31 },
  { label: '月', min: 1, max: 12 },
  { label: '周', min: 0, max: 6 }
]

interface CronEditorProps {
  id?: string
  value?: string
  onChange?: (value: string) => void
}

export default function CronEditor({ id, value = '', onChange }: CronEditorProps) {
  const parts = value.trim().split(/\s+/)
  const values = parts.length === 5 ? parts : ['0', '9', '*', '*', '*']
  return (
    <Space direction="vertical">
      <Input id={id} value={value} onChange={e => onChange?.(e.target.value)}
        placeholder="例如每天上午九点填 0 9 * * *" />
      <Space wrap>
        {fields.map(({ label, min, max }, index) => (
          <Select key={label} aria-label={label} style={{ width: 76 }}
            placeholder={label} value={parts.length === 5 ? values[index] : undefined}
            disabled={!!value.trim() && parts.length !== 5}
            onChange={next => onChange?.(values.map((v, i) => i === index ? next : v).join(' '))}
            options={[
              { value: '*', label: '每' + label },
              ...Array.from({ length: max - min + 1 }, (_, i) => ({
                value: String(i + min),
                label: label === '周' ? '周' + '日一二三四五六'[i] : (i + min) + label
              }))
            ]}
          />
        ))}
      </Space>
    </Space>
  )
}
