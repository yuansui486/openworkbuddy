import { Button } from 'antd'
import { PlusOutlined, ApiOutlined, SafetyOutlined, ThunderboltOutlined, AudioOutlined } from '@ant-design/icons'
import './ChatInputToolbar.css'

export default function ChatInputToolbar() {
  return (
    <div className="chat-input-toolbar">
      <div className="toolbar-left">
        <Button disabled type="text" icon={<PlusOutlined />} title="附件未接入" />
        <Button disabled type="text" icon={<ApiOutlined />} title="插件未接入" />
        <Button disabled type="text" icon={<SafetyOutlined />} title="权限控制未接入" />
      </div>
      <span>仅文本对话，未接入店铺查询和买家背调</span>
      <div className="toolbar-right">
        <Button disabled type="text" icon={<ThunderboltOutlined />} title="补全未接入" />
        <Button disabled type="text" icon={<AudioOutlined />} title="语音未接入" />
      </div>
    </div>
  )
}
