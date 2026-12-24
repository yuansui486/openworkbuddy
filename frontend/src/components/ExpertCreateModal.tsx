import React, { useState, useMemo } from 'react'
import { Modal, Steps, Button, Input, Space, Tag, message, Radio } from 'antd'
import { PlusOutlined, CheckCircleFilled } from '@ant-design/icons'
import './ExpertCreateModal.css'

const { TextArea } = Input

export interface ExpertCreateData {
  name: string
  avatarColor: string
  avatarText: string
  specialty: string
  description: string
  tags: string[]
  systemPrompt: string
}

interface ExpertCreateModalProps {
  open: boolean
  onClose: () => void
  onCreate: (data: ExpertCreateData) => void
}

const AVATAR_COLORS = [
  '#1677ff', '#52c41a', '#722ed1', '#fa8c16', '#eb2f96',
  '#13c2c2', '#faad14', '#f5222d', '#2f54eb', '#a0d911'
]

const PROMPT_TEMPLATES = [
  {
    id: 'professional',
    name: '专业顾问',
    template: `你是{{name}}，{{description}}

在回答问题时，你应该：
1. 保持专业和友好的态度
2. 提供准确、实用的建议
3. 结合实际案例说明
4. 主动提供相关的延伸知识

请始终记住你的专长是：{{specialty}}`
  },
  {
    id: 'casual',
    name: '轻松对话',
    template: `嗨！我是{{name}}，{{description}}

我的风格：
- 用轻松幽默的方式交流
- 化繁为简，通俗易懂
- 多用实际例子
- 保持耐心，随时解答疑问

我最擅长的是：{{specialty}}`
  },
  {
    id: 'analytical',
    name: '数据分析',
    template: `你是{{name}}，一位数据驱动的专家。{{description}}

工作方式：
1. 基于数据和事实进行分析
2. 提供量化的洞察和建议
3. 使用图表和可视化辅助说明
4. 给出可执行的优化方案

核心能力：{{specialty}}`
  }
]

export default function ExpertCreateModal({ open, onClose, onCreate }: ExpertCreateModalProps) {

  const [currentStep, setCurrentStep] = useState(0)
  const [formData, setFormData] = useState<Partial<ExpertCreateData>>({
    avatarColor: AVATAR_COLORS[0],
    avatarText: '',
    name: '',
    specialty: '',
    description: '',
    tags: [],
    systemPrompt: '',
  })

  const [tagInput, setTagInput] = useState('')
  const [selectedTemplate, setSelectedTemplate] = useState('professional')

  const updateField = <K extends keyof ExpertCreateData>(key: K, value: ExpertCreateData[K]) => {
    setFormData(prev => ({ ...prev, [key]: value }))
  }

  const handleAddTag = () => {
    if (tagInput.trim() && !formData.tags?.includes(tagInput.trim())) {
      updateField('tags', [...(formData.tags || []), tagInput.trim()])
      setTagInput('')
    }
  }

  const handleRemoveTag = (tag: string) => {
    updateField('tags', formData.tags?.filter(t => t !== tag) || [])
  }

  const applyTemplate = (templateId: string) => {
    const template = PROMPT_TEMPLATES.find(t => t.id === templateId)
    if (template) {
      let prompt = template.template
      prompt = prompt.replace(/\{\{name\}\}/g, formData.name || '专家')
      prompt = prompt.replace(/\{\{description\}\}/g, formData.description || '')
      prompt = prompt.replace(/\{\{specialty\}\}/g, formData.specialty || '')
      updateField('systemPrompt', prompt)
      setSelectedTemplate(templateId)
    }
  }

  const canGoNext = useMemo(() => {
    switch (currentStep) {
      case 0: // 基础信息
        return Boolean(formData.name && formData.specialty && formData.description)
      case 1: // 核心指令
        return Boolean(formData.systemPrompt)
      default:
        return true
    }
  }, [currentStep, formData])

  const handleNext = () => {
    if (currentStep < 2) {
      setCurrentStep(currentStep + 1)
    }
  }

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1)
    }
  }

  const handleCreate = () => {
    if (!formData.name || !formData.specialty || !formData.description || !formData.systemPrompt) {
      message.error('请完成所有必填项')
      return
    }

    onCreate({
      name: formData.name,
      avatarColor: formData.avatarColor || AVATAR_COLORS[0],
      avatarText: formData.avatarText || formData.name.charAt(0),
      specialty: formData.specialty,
      description: formData.description,
      tags: formData.tags || [],
      systemPrompt: formData.systemPrompt,
    })

    // Reset form
    setFormData({
      avatarColor: AVATAR_COLORS[0],
      avatarText: '',
      name: '',
      specialty: '',
      description: '',
      tags: [],
      systemPrompt: '',
    })
    setCurrentStep(0)
  }

  const renderStepContent = () => {
    switch (currentStep) {
      case 0:
        return (
          <div className="step-content">
            <h3 className="step-title">基础信息</h3>
            <p className="step-subtitle">设置专家的基本身份信息</p>

            <div className="form-group">
              <label className="form-label required">专家名称</label>
              <Input
                value={formData.name}
                onChange={(e) => {
                  const name = e.target.value
                  updateField('name', name)
                  if (!formData.avatarText || formData.avatarText === formData.name?.charAt(0)) {
                    updateField('avatarText', name.charAt(0))
                  }
                }}
                placeholder="例如：跨境贸易专家"
                maxLength={30}
              />
            </div>

            <div className="form-group">
              <label className="form-label">头像</label>
              <div className="avatar-selector">
                <div
                  className="avatar-preview"
                  style={{ backgroundColor: formData.avatarColor }}
                >
                  {formData.avatarText || '?'}
                </div>
                <div className="avatar-controls">
                  <Input
                    value={formData.avatarText}
                    onChange={(e) => updateField('avatarText', e.target.value)}
                    placeholder="头像文字（1-2字）"
                    maxLength={2}
                    style={{ width: 150 }}
                  />
                  <div className="color-picker">
                    {AVATAR_COLORS.map(color => (
                      <div
                        key={color}
                        className={`color-option ${formData.avatarColor === color ? 'active' : ''}`}
                        style={{ backgroundColor: color }}
                        onClick={() => updateField('avatarColor', color)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label required">专长描述</label>
              <Input
                value={formData.specialty}
                onChange={(e) => updateField('specialty', e.target.value)}
                placeholder="例如：国际站运营 · RFQ · 买家管理"
                maxLength={50}
              />
              <span className="form-hint">简短描述专家的核心能力，用 · 分隔多个领域</span>
            </div>

            <div className="form-group">
              <label className="form-label required">详细描述</label>
              <TextArea
                value={formData.description}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder="详细介绍这位专家的能力、经验和特长..."
                rows={4}
                maxLength={200}
                showCount
              />
            </div>

            <div className="form-group">
              <label className="form-label">标签</label>
              <Space.Compact style={{ width: '100%' }}>
                <Input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onPressEnter={handleAddTag}
                  placeholder="添加标签，按回车确认"
                />
                <Button type="primary" onClick={handleAddTag}>
                  <PlusOutlined /> 添加
                </Button>
              </Space.Compact>
              {formData.tags && formData.tags.length > 0 && (
                <div className="tags-display">
                  {formData.tags.map((tag, idx) => (
                    <Tag
                      key={idx}
                      closable
                      onClose={() => handleRemoveTag(tag)}
                      color="blue"
                    >
                      {tag}
                    </Tag>
                  ))}
                </div>
              )}
            </div>
          </div>
        )

      case 1:
        return (
          <div className="step-content">
            <h3 className="step-title">核心指令</h3>
            <p className="step-subtitle">定义专家的行为准则和回答风格</p>

            <div className="form-group">
              <label className="form-label">选择模板</label>
              <Radio.Group
                value={selectedTemplate}
                onChange={(e) => applyTemplate(e.target.value)}
                style={{ width: '100%' }}
              >
                <Space direction="vertical" style={{ width: '100%' }}>
                  {PROMPT_TEMPLATES.map(template => (
                    <Radio key={template.id} value={template.id}>
                      <strong>{template.name}</strong>
                    </Radio>
                  ))}
                </Space>
              </Radio.Group>
            </div>

            <div className="form-group">
              <label className="form-label required">系统提示词</label>
              <TextArea
                value={formData.systemPrompt}
                onChange={(e) => updateField('systemPrompt', e.target.value)}
                placeholder="输入专家的核心指令..."
                rows={16}
                style={{ fontFamily: 'monospace', fontSize: '13px' }}
              />
              <span className="form-hint">
                支持变量：{'{{name}}'}, {'{{specialty}}'}, {'{{description}}'}
              </span>
            </div>
          </div>
        )

      case 2:
        return (
          <div className="step-content">
            <h3 className="step-title">确认创建</h3>
            <p className="step-subtitle">预览专家配置</p>

            <div className="preview-card">
              <div className="preview-header">
                <div
                  className="preview-avatar"
                  style={{ backgroundColor: formData.avatarColor }}
                >
                  {formData.avatarText}
                </div>
                <div>
                  <h3>{formData.name}</h3>
                  <p className="preview-specialty">{formData.specialty}</p>
                </div>
              </div>

              <div className="preview-section">
                <strong>描述</strong>
                <p>{formData.description}</p>
              </div>

              <div className="preview-section">
                <strong>标签</strong>
                <div className="tags-display">
                  {formData.tags?.map((tag, idx) => (
                    <Tag key={idx} color="blue">{tag}</Tag>
                  ))}
                </div>
              </div>

              <div className="preview-section">
                <p>仅保存本地专家资料和提示词。插件、技能绑定和知识库未接入。</p>
              </div>
            </div>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={800}
      className="expert-create-modal"
      destroyOnClose
    >
      <div className="expert-create-container">
        <Steps
          current={currentStep}
          items={[
            { title: '基础信息' },
            { title: '核心指令' },
            { title: '确认' }
          ]}
          className="expert-create-steps"
        />

        <div className="expert-create-content">
          {renderStepContent()}
        </div>

        <div className="expert-create-footer">
          <Space>
            {currentStep > 0 && (
              <Button onClick={handlePrev}>上一步</Button>
            )}
            {currentStep < 2 ? (
              <Button
                type="primary"
                onClick={handleNext}
                disabled={!canGoNext}
              >
                下一步
              </Button>
            ) : (
              <Button
                type="primary"
                onClick={handleCreate}
              >
                <CheckCircleFilled /> 创建专家
              </Button>
            )}
          </Space>
        </div>
      </div>
    </Modal>
  )
}
