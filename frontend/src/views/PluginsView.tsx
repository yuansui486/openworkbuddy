import { useState } from 'react'
import { Alert, Button, Empty, Input, Space, Spin } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { loadPlugins } from '@/services/catalog'
import { useResource } from '@/services/useResource'
import PluginCard from '@/components/PluginCard'
import './PluginsView.css'

export default function PluginsView() {
  const { data, error, loading, refresh } = useResource(loadPlugins)
  const [query, setQuery] = useState('')
  const matches = data?.plugins.filter(p =>
    [p.name, p.description, ...p.skills.map(s => s.name), ...p.mcp_servers.map(s => s.name)]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div className="plugins-view">
      <Space className="plugins-header" direction="vertical">
        <Space wrap>
          <Input allowClear placeholder="搜索本机插件、技能或 MCP" value={query} onChange={e => setQuery(e.target.value)} />
          <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading}>刷新</Button>
        </Space>
        <Alert showIcon type="info" message="本机插件（只读）"
          description="本页未接入安装、更新、卸载和授权管理，请到主工作台操作。MCP 连接状态不代表店铺已授权。" />
      </Space>
      {loading && <Spin />}
      {error && <Alert type="error" showIcon message={error} />}
      {matches?.length === 0 && <Empty description={query.trim() ? '没有匹配的插件' : '主服务未发现插件'} />}
      <div className="plugins-grid">
        {data && matches?.map(plugin => <PluginCard key={plugin.name} plugin={plugin} mcp={data.mcp} />)}
      </div>
    </div>
  )
}
