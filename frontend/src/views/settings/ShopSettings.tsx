import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, Button, Alert, Space, message } from 'antd'
import { ShopOutlined, UserOutlined, CheckCircleOutlined, WarningOutlined } from '@ant-design/icons'
import { useSettingsStore } from '@/stores/useSettingsStore'

export default function ShopSettings() {
  const navigate = useNavigate()
  const settingsStore = useSettingsStore()

  const handleDisconnectAuth = () => {
    settingsStore.clearAuth()
    message.success('已清除本地账号配置')
  }

  const authBusinessType = settingsStore.auth.businessType === 'ggs' ? '国际站' : settingsStore.auth.businessType === 'cgs' ? '中国站' : '未知'
  const authExpiresText = settingsStore.auth.expiresAt
    ? new Date(settingsStore.auth.expiresAt).toLocaleString('zh-CN')
    : '未知'

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>店铺管理</h2>

      {/* 阿里巴巴国际站账号 */}
      <Card title={<><UserOutlined /> 阿里巴巴国际站账号</>} style={{ marginBottom: 16 }}>
        {settingsStore.isAuthValid() ? (
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16 }}>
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
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16 }}>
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
        />
      </Card>

      {/* 店铺信息 */}
      <Card title={<><ShopOutlined /> 店铺信息</>} style={{ marginBottom: 16 }}>
        {settingsStore.isAuthValid() ? (
          <Space direction="vertical" style={{ width: '100%' }}>
            <div>
              <div style={{ color: '#666', fontSize: 12 }}>店铺ID</div>
              <div style={{ fontWeight: 500 }}>{settingsStore.auth.shopId || '-'}</div>
            </div>
            <div>
              <div style={{ color: '#666', fontSize: 12 }}>会员ID</div>
              <div style={{ fontWeight: 500 }}>{settingsStore.auth.memberId || '-'}</div>
            </div>
            <div>
              <div style={{ color: '#666', fontSize: 12 }}>业务类型</div>
              <div style={{ fontWeight: 500 }}>{authBusinessType}</div>
            </div>
          </Space>
        ) : (
          <Alert
            message="无可显示的本地店铺信息"
            type="warning"
            showIcon
          />
        )}
      </Card>

      {/* 数据同步 */}
      <Card title="数据同步">
        <Space direction="vertical" style={{ width: '100%' }}>
          <Alert
            message="数据同步功能"
            description="在店铺数据页面查看经营指标、立即采集或设置每日采集。"
            type="info"
            showIcon
          />
          <Button type="primary" onClick={() => navigate('/shop-data')}>
            查看店铺数据
          </Button>
        </Space>
      </Card>
    </div>
  )
}
