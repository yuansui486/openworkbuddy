import React, { useState, useRef, useEffect } from 'react'
import { Input, Button, Spin } from 'antd'
import { SendOutlined, StopOutlined, FolderOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useExpertsStore } from '@/stores/useExpertsStore'
import { useChatStore } from '@/stores/useChatStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import MessageBubble from '@/components/MessageBubble'
import WelcomeCard from '@/components/chat/WelcomeCard'
import ExpertSuggestionCard from '@/components/chat/ExpertSuggestionCard'
import QuickSuggestionTags from '@/components/chat/QuickSuggestionTags'
import PromptSuggestionList from '@/components/chat/PromptSuggestionList'
import ChatInputToolbar from '@/components/chat/ChatInputToolbar'
import { streamChat, initLLM } from '@/services/llm'
import './ChatView.css'

const { TextArea } = Input

export default function ChatView() {
  const navigate = useNavigate()
  const chatStore = useChatStore()
  const settingsStore = useSettingsStore()

  const [inputText, setInputText] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textAreaRef = useRef<any>(null)

  const currentConv = chatStore.getActiveConversation()
  const currentMessages = currentConv?.messages || []
  const configured = settingsStore.isLLMConfigured()
  const canSend = !!inputText.trim() && !chatStore.isLoading && configured

  useEffect(() => {
    scrollToBottom()
  }, [currentMessages.length])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const handleSend = async () => {
    const text = inputText.trim()
    if (!text || !canSend) return

    const conv = chatStore.getOrCreateConversation()
    const expert = conv.agentId ? useExpertsStore.getState().getExpertById(conv.agentId) : undefined
    const userMessage = chatStore.addMessage(conv.id, {
      role: 'user',
      content: text,
      status: 'done'
    })

    setInputText('')
    scrollToBottom()

    // 创建助手占位消息
    const assistantMsg = chatStore.addMessage(conv.id, {
      role: 'assistant',
      content: '',
      status: 'streaming'
    })

    const controller = new AbortController()
    useChatStore.setState({ isLoading: true, abortController: controller })
    const systemPrompt = [
      expert?.systemPrompt || '你是阿里巴巴国际站卖家运营助手。',
      '本对话只能处理用户提供的文本，未接入外部工具。不要编造经营数据、买家信用结论或操作回执。缺少依据时说明无法核实。'
    ].join('\n')
    const fail = (err: Error) => chatStore.updateMessage(conv.id, assistantMsg.id, {
      status: 'error', content: '错误：' + err.message
    })

    try {
      initLLM(settingsStore.llm)
      await streamChat([...conv.messages, userMessage], systemPrompt, controller.signal, {
        onToken: delta => {
          chatStore.appendMessageContent(conv.id, assistantMsg.id, delta)
          scrollToBottom()
        },
        onDone: () => chatStore.updateMessage(conv.id, assistantMsg.id, { status: 'done' }),
        onError: fail
      })
    } catch (err) {
      fail(err instanceof Error ? err : new Error(String(err)))
    } finally {
      if (controller.signal.aborted) {
        chatStore.appendMessageContent(conv.id, assistantMsg.id, '\n[已停止]')
        chatStore.updateMessage(conv.id, assistantMsg.id, { status: 'error' })
      }
      if (useChatStore.getState().abortController === controller) {
        useChatStore.setState({ isLoading: false, abortController: null })
      }
    }
  }

  const handleStop = chatStore.stopGeneration

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleTagClick = (tag: string) => {
    setInputText(tag)
    textAreaRef.current?.focus()
  }

  const handleExpertStart = () => {
    navigate('/experts')
  }

  return (
    <div className="chat-view">
      {/* 消息列表或欢迎区 */}
      {currentMessages.length === 0 ? (
        <div className="chat-welcome-section">
          <WelcomeCard />

          {/* 输入框（欢迎状态下居中显示） */}
          <div className="input-area-welcome">
            <ChatInputToolbar />
            <div className="input-container">
              <TextArea
                ref={textAreaRef}
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  configured
                    ? '输入消息... (Enter 发送，Shift+Enter 换行)'
                    : '请先在设置中配置 LLM 接口'
                }
                autoSize={{ minRows: 1, maxRows: 6 }}
                disabled={!configured || chatStore.isLoading}
              />
              <div className="input-actions">
                {chatStore.isLoading ? (
                  <Button
                    type="primary"
                    danger
                    icon={<StopOutlined />}
                    onClick={handleStop}
                  >
                    停止
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    icon={<SendOutlined />}
                    onClick={handleSend}
                    disabled={!canSend}
                  >
                    发送
                  </Button>
                )}
              </div>
            </div>
            <div className="input-footer">
              <Button
                icon={<FolderOutlined />}
                className="folder-select-btn"
                disabled title="文件夹选择未接入"
              >
                选择文件夹
              </Button>
            </div>
          </div>

          {/* AI 建议和快捷标签 - 在输入框下方 */}
          <ExpertSuggestionCard onStart={handleExpertStart} />
          <QuickSuggestionTags onTagClick={handleTagClick} />
          <PromptSuggestionList onPromptClick={handleTagClick} />
        </div>
      ) : (
        <>
          <div className="messages-container">
            {currentMessages.map(msg => (
              <MessageBubble key={msg.id} message={msg} />
            ))}
            {chatStore.isLoading && (
              <div className="loading-indicator">
                <Spin size="small" /> AI 正在思考...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 输入框（有消息时固定底部） */}
          <div className="input-area">
            <ChatInputToolbar />
            <div className="input-container">
              <TextArea
                ref={textAreaRef}
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  configured
                    ? '输入消息... (Enter 发送，Shift+Enter 换行)'
                    : '请先在设置中配置 LLM 接口'
                }
                autoSize={{ minRows: 1, maxRows: 6 }}
                disabled={!configured || chatStore.isLoading}
              />
              <div className="input-actions">
                {chatStore.isLoading ? (
                  <Button
                    type="primary"
                    danger
                    icon={<StopOutlined />}
                    onClick={handleStop}
                  >
                    停止
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    icon={<SendOutlined />}
                    onClick={handleSend}
                    disabled={!canSend}
                  >
                    发送
                  </Button>
                )}
              </div>
            </div>
            <div className="input-footer">
              <Button
                icon={<FolderOutlined />}
                className="folder-select-btn"
                disabled title="文件夹选择未接入"
              >
                选择文件夹
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
