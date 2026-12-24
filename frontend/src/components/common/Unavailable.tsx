// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 OpenWorkBuddy Contributors
import { Alert, Button, Card, Space } from 'antd'

export default function Unavailable({ title, action, detail }: {
  title: string
  action: string
  detail?: string
}) {
  return (
    <Card title={title}>
      <Space direction="vertical">
        <Alert type="info" showIcon message={title + '未接入'} description={detail} />
        <Button disabled>{action}</Button>
      </Space>
    </Card>
  )
}
