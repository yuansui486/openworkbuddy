import { Card, Alert } from 'antd'

export default function ShortcutsSettings() {
  return (
    <Card title="快捷键">
      <Alert type="info" showIcon message="聊天输入框支持 Enter 发送、Shift + Enter 换行。快捷键自定义未接入。" />
    </Card>
  )
}
