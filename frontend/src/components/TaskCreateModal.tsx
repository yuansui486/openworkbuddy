import { useState } from 'react'
import { Alert, Form, Input, Modal, Radio, message } from 'antd'
import { saveSchedule, type ScheduledTask } from '@/services/schedules'
import CronEditor from './CronEditor'
import { errorText } from '@/services/api'

function localTime(iso?: string) {
  if (!iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

interface Props {
  task?: ScheduledTask
  onClose: () => void
  refresh: () => void
}

export default function TaskCreateModal({ task, onClose, refresh }: Props) {
  const [form] = Form.useForm()
  const [once, setOnce] = useState(!!task?.at)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const originalTime = localTime(task?.at)

  async function submit(values: { name: string; task: string; cron?: string; at?: string }) {
    setSaving(true)
    setError('')
    try {
      // 原样提交 at 会重新启用已触发的一次性任务，编辑描述时省略未改动的排期。
      const schedule = once
        ? values.at === originalTime ? {} : { at: new Date(values.at!).toISOString() }
        : { cron: values.cron!.trim() }
      await saveSchedule({ name: values.name.trim(), task: values.task.trim(), ...schedule }, task?.id)
      message.success(task ? '任务已更新' : '任务已创建')
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
      refresh()
    }
  }

  return (
    <Modal open title={task ? '编辑任务' : '创建任务'} okText="保存到主服务" confirmLoading={saving}
      cancelButtonProps={{ disabled: saving }} onCancel={() => !saving && onClose()} onOk={() => form.submit()}>
      <Alert type="info" showIcon message="新建任务默认启用，修改一次性时间会重新启用任务。实际执行可能消耗模型额度。" />
      <Form layout="vertical" form={form} onFinish={submit}
        initialValues={{ name: task?.name, task: task?.task, cron: task?.cron, at: originalTime }}>
        <Form.Item name="name" label="任务名称" rules={[{ required: true, whitespace: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name="task" label="任务指令" rules={[{ required: true, whitespace: true }]}>
          <Input.TextArea rows={4} placeholder="描述要交给主服务执行的工作" />
        </Form.Item>
        <Radio.Group value={once} onChange={e => setOnce(e.target.value)}>
          <Radio value={false}>周期执行</Radio>
          <Radio value={true}>仅一次</Radio>
        </Radio.Group>
        {once ? (
          <Form.Item name="at" label="执行时间（本机时区）" rules={[{ required: true }]}>
            <Input type="datetime-local" />
          </Form.Item>
        ) : (
          <Form.Item name="cron" label="Cron（分 时 日 月 周，主服务时区）"
            rules={[{ required: true, whitespace: true }]}>
            <CronEditor />
          </Form.Item>
        )}
      </Form>
      {error && <Alert type="error" showIcon message={error} />}
    </Modal>
  )
}
