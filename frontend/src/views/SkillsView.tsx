import { useState } from 'react'
import { Alert, Button, Card, Empty, Input, Space, Spin, Tabs, Tag } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { loadSkills, loadTools } from '@/services/catalog'
import { useResource } from '@/services/useResource'
import './SkillsView.css'

export default function SkillsView() {
  const skills = useResource(loadSkills)
  const tools = useResource(loadTools)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('skills')
  const resource = tab === 'skills' ? skills : tools
  const items = tab === 'skills'
    ? skills.data?.map(s => ({ ...s, title: '', sourceLabel: s.plugin || '本地技能' }))
    : tools.data?.map(t => ({ ...t, sourceLabel: t.source === 'builtin' ? '内置工具' : 'MCP · ' + t.server }))
  const matches = items?.filter(item =>
    [item.name, item.title, item.description, item.sourceLabel].join(' ').toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <div className="skills-view">
      <Space className="search-bar" wrap>
        <Input allowClear placeholder="搜索名称、描述或来源" value={search} onChange={e => setSearch(e.target.value)} />
        <Button icon={<ReloadOutlined />} onClick={() => { skills.refresh(); tools.refresh() }}>刷新</Button>
      </Space>
      <Alert showIcon type="info" message="主服务技能与工具目录（只读）"
        description="本页未接入执行和测试。按需连接的工具目录可能来自缓存。买家背调请在主工作台通过已授权的真实工具查询，并核对信息来源。" />
      <Tabs activeKey={tab} onChange={setTab} items={[
        { key: 'skills', label: skills.data ? `技能 (${skills.data.length})` : '技能' },
        { key: 'tools', label: tools.data ? `工具 (${tools.data.length})` : '工具' }
      ]} />
      {resource.loading && <Spin />}
      {resource.error && <Alert type="error" showIcon message={resource.error} />}
      {matches?.length === 0 && <Empty description={search.trim() ? '没有匹配项' : '主服务未返回任何条目'} />}
      <div className="skills-grid">
        {matches?.map(item => (
          <Card key={item.sourceLabel + '/' + item.name} className="skill-card" style={{ cursor: 'default' }}>
            <h3 className="skill-name" title={item.name}>{item.title || item.name}</h3>
            <p className="skill-description" title={item.description}>{item.title && item.name + ' · '}{item.description || '暂无说明'}</p>
            <div className="skill-category"><Tag style={{ whiteSpace: 'normal' }}>{item.sourceLabel}</Tag></div>
            <div className="skill-actions"><Button size="small" disabled>测试未接入</Button></div>
          </Card>
        ))}
      </div>
    </div>
  )
}
