import { useState } from 'react'
import { Alert, Button, Card, Table, Tag, Space, message, Popconfirm } from 'antd'
import { DeleteOutlined, PlusOutlined, HistoryOutlined, EditOutlined, ReloadOutlined } from '@ant-design/icons'
import TaskCreateModal from '@/components/TaskCreateModal'
import TaskHistoryModal from '@/components/TaskHistoryModal'
import type { ColumnsType } from 'antd/es/table'
import { changeSchedule, loadSchedules, type ScheduledTask, type ScheduleAction } from '@/services/schedules'
import { useResource } from '@/services/useResource'
import { errorText } from '@/services/api'
import './TasksView.css'

export default function TasksView() {
  const { data, loading, error, refresh } = useResource(loadSchedules)
  const [editing, setEditing] = useState<ScheduledTask | 'new' | null>(null)
  const [history, setHistory] = useState<ScheduledTask | null>(null)
  const [pending, setPending] = useState<{ id: string; action: ScheduleAction }>()

  async function perform(id: string, action: ScheduleAction) {
    setPending({ id, action })
    try {
      await changeSchedule(id, action)
      if (action === 'run') message.info('主服务已返回，请查看运行历史核对结果')
      else message.success({ enable: '已启用排期', pause: '已暂停排期', delete: '任务已删除' }[action])
    } catch (err) {
      message.error(errorText(err))
    } finally {
      setPending(undefined)
      refresh()
    }
  }

  const columns: ColumnsType<ScheduledTask> = [
    {
      title: '任务名称', dataIndex: 'name',
      render: (name, task) => <div style={{ overflowWrap: 'anywhere' }}>
        <strong>{name}</strong>
        <div>{task.task}</div>
      </div>
    },
    {
      title: '排期', width: 165,
      render: (_, t) => t.at ? new Date(t.at).toLocaleString('zh-CN') : <code>{t.cron}</code>
    },
    {
      title: '上次执行', width: 210,
      render: (_, t) => t.running ? '执行中，请刷新查看结果' : <>
        {t.last_run && <div>{new Date(t.last_run).toLocaleString('zh-CN')}</div>}
        <div style={{ overflowWrap: 'anywhere' }}>{t.last_result || '暂无结果'}</div>
      </>
    },
    {
      title: '状态', width: 115,
      render: (_, t) => <>
        <Tag color={t.enabled ? 'green' : 'default'}>{t.enabled ? '已启用' : t.at && t.fired_at ? '已到期' : '已停用'}</Tag>
        {t.disabled_reason && <div>{t.disabled_reason}</div>}
      </>
    },
    {
      title: '操作', width: 260,
      render: (_, t) => {
        const busy = t.running || !!pending
        return (
          <Space wrap size="small">
            <Button size="small" disabled={busy || !!(t.at && t.fired_at && !t.enabled)}
              onClick={() => perform(t.id, t.enabled ? 'pause' : 'enable')}>
              {t.enabled ? '暂停' : '启用'}
            </Button>
            <Popconfirm title="立即执行真实任务？" description="可能调用工具并消耗模型额度。"
              disabled={busy} onConfirm={() => perform(t.id, 'run')}>
              <Button size="small" type="primary" disabled={busy} loading={pending?.id === t.id && pending.action === 'run'}>立即执行</Button>
            </Popconfirm>
            <Button size="small" disabled={busy} icon={<EditOutlined />} onClick={() => setEditing(t)}>编辑</Button>
            <Button size="small" icon={<HistoryOutlined />} onClick={() => setHistory(t)}>历史</Button>
            <Popconfirm title="删除任务及其运行记录？" disabled={busy} onConfirm={() => perform(t.id, 'delete')}>
              <Button size="small" danger disabled={busy} aria-label="删除任务" icon={<DeleteOutlined />} />
            </Popconfirm>
          </Space>
        )
      }
    }
  ]

  return (
    <div className="tasks-view">
      <Card title={<div className="tasks-header">
        <div className="tasks-title">定时任务管理</div>
        <div className="tasks-subtitle">由主服务调度执行，刷新可查看最新状态</div>
      </div>} extra={<Space>
        <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading}>刷新</Button>
        <Button type="primary" disabled={!data || !!pending} icon={<PlusOutlined />} onClick={() => setEditing('new')}>
          创建任务
        </Button>
      </Space>}>
        {error ? <Alert type="error" showIcon message={error} /> :
          <Table columns={columns} dataSource={data} rowKey="id" loading={loading} scroll={{ x: 960 }}
            pagination={{ pageSize: 10, showTotal: total => `共 ${total} 个任务` }} />}
      </Card>
      {editing && <TaskCreateModal task={editing === 'new' ? undefined : editing}
        onClose={() => setEditing(null)} refresh={refresh} />}
      {history && <TaskHistoryModal task={history} onClose={() => setHistory(null)} />}
    </div>
  )
}
