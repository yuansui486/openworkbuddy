import { Link } from 'react-router-dom'
import { Card, Alert } from 'antd'

export default function RemoteSettings() {
  return (
    <Card title="手机遥控">
      <Alert type="info" showIcon message="扫码配对未接入"
        description={<Link to="/remote">查看本机中继连接与设备状态</Link>} />
    </Card>
  )
}
