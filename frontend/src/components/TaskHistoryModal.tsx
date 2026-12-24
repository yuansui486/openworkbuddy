import { useCallback } from 'react'
import { Alert, Button, Empty, List, Modal, Space, Spin, Tag } from 'antd'
import { loadRuns, type ScheduledTask } from '@/services/schedules'
import { useResource } from '@/services/useResource'

export default function TaskHistoryModal({ task, onClose }: { task: ScheduledTask; onClose: () => void }) {
  const load = useCallback((signal: AbortSignal) => loadRuns(task.id, signal), [task.id])
  const { data, loading, error, refresh } = useResource(load)
  return (
    <Modal open title={task.name + ' · 运行历史'} onCancel={onClose} footer={null} width={720}>
      <Space>
        从主服务最近 300 条运行记录中筛选
        <Button onClick={refresh} disabled={loading}>刷新</Button>
      </Space>
      {loading && <Spin />}
      {error && <Alert type="error" showIcon message={error} />}
      {data && <List dataSource={data} rowKey="id" pagination={{ pageSize: 5 }}
        locale={{ emptyText: <Empty description="该范围内暂无本任务记录" /> }}
        renderItem={run => (
          <List.Item>
            <div style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
              <Tag color={run.ok === null ? 'default' : !run.ok ? 'red' : run.doubt ? 'orange' : 'green'}>
                {run.ok === null ? '未返回结果' : !run.ok ? '失败' : run.doubt ? '待核实' : '已完成'}
              </Tag>
              {new Date(run.started_at).toLocaleString('zh-CN')} {run.trigger}
              <div>{run.result}</div>
              {run.doubt && <Alert type="warning" message={run.doubt} />}
              {run.hint && <div>{run.hint}</div>}
            </div>
          </List.Item>
        )} />}
    </Modal>
  )
}
