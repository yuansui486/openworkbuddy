import { Alert, Card, Space, Tag } from 'antd'
import type { Plugin, PluginCatalog } from '@/services/catalog'
import './PluginCard.css'

export default function PluginCard({ plugin, mcp }: { plugin: Plugin; mcp: PluginCatalog['mcp'] }) {
  return (
    <Card className="plugin-card">
      <Space direction="vertical" style={{ overflowWrap: 'anywhere' }}>
        <strong>{plugin.name}</strong>
        <div>
          <Tag color={plugin.ok ? 'green' : 'red'}>{plugin.ok ? '已加载' : '加载失败'}</Tag>
          {plugin.version && <Tag>{plugin.version}</Tag>}
        </div>
        {plugin.description && <div>{plugin.description}</div>}
        {plugin.error && <Alert type="error" message={plugin.error} />}
        {plugin.warnings?.map((warning, index) => <Alert key={index} type="warning" message={warning} />)}
        {plugin.skills.length > 0 && <div>技能 · {plugin.skills.map(s => s.name).join('、')}</div>}
        {plugin.mcp_servers.map(({ name }) => {
          const connection = mcp.connected.find(c => c.name === name && (!c.plugin || c.plugin === plugin.name))
          const failure = mcp.failures.find(f => f.name === name)
          return (
            <div key={name}>
              <div>MCP · {name}</div>
              {connection ? <Tag color={connection.lazy ? 'blue' : 'green'}>
                {connection.lazy ? '按需连接' : '已连接'} · {connection.tools} 个工具
              </Tag> : <Tag color={failure ? 'red' : 'default'}>{failure ? '连接失败' : '未连接'}</Tag>}
              {failure && <Alert type="warning" message={failure.error} />}
            </div>
          )
        })}
        {plugin.name === 'alibaba-international' &&
          <Alert type="info" message="使用本机卖家授权。请在主工作台检查卖家登录状态并按需重连连接器。" />}
      </Space>
    </Card>
  )
}
