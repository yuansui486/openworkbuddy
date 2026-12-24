import React, { useState } from 'react'
import { Card, Form, Input, Button, Select, Radio, message, Space, Alert } from 'antd'
import { UserOutlined, ApiOutlined, CheckCircleOutlined, WarningOutlined } from '@ant-design/icons'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { testConnection } from '@/services/llm'
import { pingGateway } from '@/services/mcp'
import './SettingsView.css'

const { TextArea } = Input

export default function SettingsView() {
  const settingsStore = useSettingsStore()

  const [llmForm] = Form.useForm()
  const [testingLLM, setTestingLLM] = useState(false)
  const [pingingGateway, setPingingGateway] = useState(false)
  const [gatewayStatus, setGatewayStatus] = useState<'unknown' | 'ok' | 'fail'>('unknown')

  const handleTestLLM = async () => {
    setTestingLLM(true)
    try {
      const values = llmForm.getFieldsValue()
      const { ok } = await testConnection(values)
      if (ok) {
        message.success('LLM 接口连接成功！')
      } else {
        message.error('连接失败，请检查配置')
      }
    } catch (error) {
      message.error(`连接失败：${error instanceof Error ? error.message : String(error)}`)
    } finally {
      setTestingLLM(false)
    }
  }

  const handleSaveLLM = () => {
    const values = llmForm.getFieldsValue()
    settingsStore.saveLLM(values)
    message.success('LLM 配置已保存')
  }

  const handlePingGateway = async () => {
    setPingingGateway(true)
    try {
      const ok = await pingGateway()
      setGatewayStatus(ok ? 'ok' : 'fail')
      if (ok) {
        message.success('MCP 网关连接正常')
      } else {
        message.warning('MCP 网关无法连接，请确认 Gateway 服务正在运行')
      }
    } catch {
      setGatewayStatus('fail')
      message.error('网关检测失败')
    } finally {
      setPingingGateway(false)
    }
  }

  const handleDisconnectAuth = () => {
    settingsStore.clearAuth()
    message.success('已清除本地账号配置')
  }

  const authBusinessType = settingsStore.auth.businessType === 'ggs' ? '国际站' : settingsStore.auth.businessType === 'cgs' ? '中国站' : '未知'
  const authExpiresText = settingsStore.auth.expiresAt
    ? new Date(settingsStore.auth.expiresAt).toLocaleString('zh-CN')
    : '未知'

  return (
    <div className="settings-view">
      {/* LLM 配置 */}
      <Card title={<><ApiOutlined /> LLM 接口配置</>} style={{ marginBottom: 24 }}>
        <Form
          form={llmForm}
          layout="vertical"
          initialValues={settingsStore.llm}
        >
          <Form.Item
            label="Base URL"
            name="baseURL"
            rules={[{ required: true, message: '请输入 Base URL' }]}
          >
            <Input placeholder="https://api.openai.com/v1" />
          </Form.Item>

          <Form.Item
            label="API Key"
            name="apiKey"
            rules={[{ required: true, message: '请输入 API Key' }]}
          >
            <Input.Password placeholder="sk-..." />
          </Form.Item>

          <Form.Item
            label="模型名称"
            name="model"
            rules={[{ required: true, message: '请输入模型名称' }]}
          >
            <Input placeholder="gpt-4, gpt-3.5-turbo, deepseek-chat..." />
          </Form.Item>

          <Form.Item label="Temperature" name="temperature">
            <Input type="number" min={0} max={2} step={0.1} />
          </Form.Item>

          <Form.Item label="Max Tokens" name="maxTokens">
            <Input type="number" min={1} max={128000} />
          </Form.Item>

          <Space>
            <Button type="primary" onClick={handleSaveLLM}>
              保存配置
            </Button>
            <Button onClick={handleTestLLM} loading={testingLLM}>
              测试连接
            </Button>
          </Space>
        </Form>
      </Card>

      {/* MCP 网关 */}
      <Card title="MCP 网关" style={{ marginBottom: 24 }}>
        <Alert
          message="检测本地 MCP 网关"
          description="请确认本地 MCP 网关已启动。默认端口为 4097。"
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: gatewayStatus === 'ok' ? '#52c41a' : gatewayStatus === 'fail' ? '#ff4d4f' : '#d9d9d9'
            }}
          />
          <span style={{ flex: 1, color: '#666' }}>
            {gatewayStatus === 'ok' && '网关已连接 (localhost:4097)'}
            {gatewayStatus === 'fail' && '网关无法连接'}
            {gatewayStatus === 'unknown' && '未检测'}
          </span>
          <Button onClick={handlePingGateway} loading={pingingGateway}>
            检测连接
          </Button>
        </div>
      </Card>

      {/* 阿里巴巴国际站账号 */}
      <Card title={<><UserOutlined /> 阿里巴巴国际站账号</>}>
        {settingsStore.isAuthValid() ? (
          <div className="auth-status connected">
            <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 24 }} />
            <div style={{ flex: 1, marginLeft: 16 }}>
              <div style={{ fontWeight: 500, marginBottom: 4 }}>本地授权尚未过期</div>
              <div style={{ fontSize: 12, color: '#666' }}>
                {authBusinessType} | {settingsStore.auth.loginId}
              </div>
              <div style={{ fontSize: 12, color: '#999' }}>
                到期时间：{authExpiresText}
              </div>
            </div>
            <Button danger onClick={handleDisconnectAuth}>
              清除本地配置
            </Button>
          </div>
        ) : (
          <div className="auth-status disconnected">
            <WarningOutlined style={{ color: '#faad14', fontSize: 24 }} />
            <div style={{ flex: 1, marginLeft: 16 }}>
              <div style={{ fontWeight: 500, marginBottom: 4 }}>无有效本地配置</div>
              <div style={{ fontSize: 12, color: '#666' }}>
                请在主工作台检查卖家插件的实际授权状态
              </div>
            </div>
          </div>
        )}

        <Alert
          message="配置说明"
          description="此处仅显示浏览器中的账号配置。主服务的店铺数据使用本机卖家插件授权。"
          type="info"
          showIcon
          style={{ marginTop: 16 }}
        />
      </Card>
    </div>
  )
}
