import React, { useState, useEffect } from 'react'
import { Modal, Tabs, Button, Input, Tag, Space, message, Popconfirm } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import { useExpertsStore } from '@/stores/useExpertsStore'
import type { Expert } from '@/stores/useExpertsStore'
import './ExpertDetailModal.css'

const { TextArea } = Input

interface ExpertDetailModalProps {
  open: boolean
  expert: Expert | null
  onClose: () => void
  onSave?: (data: Partial<Expert>) => void
}

export default function ExpertDetailModal({
  open,
  expert,
  onClose,
  onSave
}: ExpertDetailModalProps) {
  const expertsStore = useExpertsStore()

  const [activeTab, setActiveTab] = useState('identity')

  // Form state
  const [name, setName] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [description, setDescription] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [systemPrompt, setSystemPrompt] = useState('')

  // Initialize form data when expert changes
  useEffect(() => {
    if (expert) {
      setName(expert.name)
      setSpecialty(expert.specialty)
      setDescription(expert.description)
      setTags(expert.tags)
      setSystemPrompt(expert.systemPrompt || '')
    }
  }, [expert])

  if (!expert) return null

  const handleSave = () => {
    const updates = {
      name,
      specialty,
      description,
      tags,
      systemPrompt,
    }

    onSave?.(updates)
  }

  const handleDelete = () => {
    if (expert) {
      expertsStore.deleteExpert(expert.id)
      message.success('专家已删除')
      onClose()
    }
  }

  const tabItems = [
    {
      key: 'identity',
      label: '身份'
    },
    {
      key: 'plugins',
      label: '插件'
    },
    {
      key: 'skills',
      label: '技能'
    },
    {
      key: 'instructions',
      label: '核心指令'
    },
    {
      key: 'knowledge',
      label: '知识库'
    },
    {
      key: 'settings',
      label: '设置'
    }
  ]

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={900}
      className="expert-detail-modal"
      destroyOnClose
    >
      <div className="expert-detail-container">
        {/* 左侧 Tab 导航 */}
        <div className="expert-detail-sidebar">
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            tabPosition="left"
            items={tabItems}
            className="expert-detail-tabs"
          />
        </div>

        {/* 右侧内容区域 */}
        <div className="expert-detail-content">
          <div className="expert-detail-content-inner">
            {activeTab === 'identity' && (
              <div className="expert-detail-section">
                <h3 className="section-title">专家身份</h3>

                <div className="expert-identity-header">
                  <div
                    className="expert-identity-avatar"
                    style={{ background: expert.avatarColor }}
                  >
                    {expert.avatarText}
                  </div>
                  <div className="expert-identity-info">
                    <h2 className="expert-identity-name">{expert.name}</h2>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">专家名称</label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="例如：跨境贸易专家"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">专长</label>
                  <Input
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    placeholder="例如：国际站运营 · RFQ · 买家管理"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">描述</label>
                  <TextArea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    placeholder="介绍这位专家的能力和特长..."
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">标签</label>
                  <div className="expert-tags">
                    {tags.map((tag, idx) => (
                      <Tag
                        key={idx}
                        closable
                        onClose={() => setTags(tags.filter((_, i) => i !== idx))}
                        color="blue"
                      >
                        {tag}
                      </Tag>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {['plugins', 'skills', 'knowledge'].includes(activeTab) && (
              <div className="expert-detail-section">
                本地专家仅使用提示词。插件、技能绑定与知识库未接入。
              </div>
            )}

            {activeTab === 'instructions' && (
              <div className="expert-detail-section">
                <h3 className="section-title">核心指令</h3>
                <p className="section-subtitle">
                  定义专家的行为准则和回答风格
                </p>

                <div className="form-group">
                  <label className="form-label">系统提示词</label>
                  <TextArea
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    rows={16}
                    placeholder="输入专家的核心指令..."
                    style={{ fontFamily: 'monospace', fontSize: '13px' }}
                  />
                  <span className="form-hint">
                    定义专家的角色、能力和回答风格
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="expert-detail-section">
                <h3 className="section-title">高级设置</h3>

                <div className="danger-zone">
                  <h4 className="danger-zone-title">危险操作</h4>
                  <Popconfirm
                    title="确认删除专家？"
                    description="删除后无法恢复，确定要继续吗？"
                    onConfirm={handleDelete}
                    okText="确认删除"
                    cancelText="取消"
                    okButtonProps={{ danger: true }}
                  >
                    <Button danger icon={<DeleteOutlined />}>
                      删除专家
                    </Button>
                  </Popconfirm>
                </div>
              </div>
            )}
          </div>

          {/* 底部保存按钮 - 固定在右下角 */}
          <div className="expert-detail-footer">
            <Space>
              <Button onClick={onClose}>取消</Button>
              <Button
                type="primary"
                onClick={handleSave}
                className="save-btn"
              >
                保存更改
              </Button>
            </Space>
          </div>
        </div>
      </div>
    </Modal>
  )
}
