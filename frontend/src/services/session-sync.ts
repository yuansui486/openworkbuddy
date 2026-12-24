/**
 * 会话同步服务
 * 同步电脑端和手机端的会话状态与消息
 */

import { remoteServer, type RemoteCommand } from './remote-server'
import { useChatStore } from '@/stores/useChatStore'

class SessionSync {
  private syncInterval: NodeJS.Timeout | null = null
  private readonly SYNC_INTERVAL_MS = 5000 // 每 5 秒同步一次

  /**
   * 初始化会话同步
   */
  initialize() {
    console.log('[SessionSync] 初始化会话同步服务')

    // 注册命令处理器
    this.registerCommandHandlers()

    // 开始定期同步
    this.startPeriodicSync()
  }

  /**
   * 停止会话同步
   */
  stop() {
    console.log('[SessionSync] 停止会话同步服务')
    if (this.syncInterval) {
      clearInterval(this.syncInterval)
      this.syncInterval = null
    }
  }

  /**
   * 注册远程命令处理器
   */
  private registerCommandHandlers() {
    // 中继客户端没有主服务任务管理权限，不能沿用旧的本地执行入口。
    for (const command of ['execute_skill', 'control_task']) {
      remoteServer.registerHandler(command, async () => ({
        success: false,
        error: '远程技能与定时任务控制未接入，请使用主工作台',
        timestamp: Date.now()
      }))
    }

    // 发送消息
    remoteServer.registerHandler('send_message', async (command: RemoteCommand) => {
      const { message, conversationId } = command.payload

      try {
        const chatStore = useChatStore.getState()
        const convId = conversationId || chatStore.activeConvId || chatStore.getOrCreateConversation().id

        if (!useChatStore.getState().conversations.some(c => c.id === convId)) throw new Error('会话不存在')
        if (typeof message !== 'string' || !message.trim()) throw new Error('消息不能为空')
        chatStore.addMessage(convId, {
          role: 'user',
          content: message,
          status: 'done'
        })

        return {
          success: true,
          data: { conversationId: convId, storedLocally: true },
          timestamp: Date.now()
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : '发送失败',
          timestamp: Date.now()
        }
      }
    })

    remoteServer.registerHandler('get_status', async ({ payload }) => {
      if (payload?.type && payload.type !== 'chat') {
        return { success: false, error: '仅支持读取本地会话状态', timestamp: Date.now() }
      }
      const chat = useChatStore.getState()
      return {
        success: true,
        data: { conversations: chat.conversations.slice(-5), activeConversation: chat.getActiveConversation() },
        timestamp: Date.now()
      }
    })
  }

  /**
   * 开始定期同步
   */
  private startPeriodicSync() {
    // 清除旧的定时器
    if (this.syncInterval) {
      clearInterval(this.syncInterval)
    }

    // 设置新的定时器
    this.syncInterval = setInterval(() => {
      this.syncStatus()
    }, this.SYNC_INTERVAL_MS)
  }

  /**
   * 同步状态到所有连接的设备
   */
  private syncStatus() {
    const chat = useChatStore.getState()
    return remoteServer.broadcast({
      type: 'status_update',
      data: {
        timestamp: Date.now(),
        chat: { conversationCount: chat.conversations.length, lastConversation: chat.getActiveConversation() }
      }
    })
  }

  async manualSync(): Promise<void> {
    if (!this.syncStatus()) throw new Error('未连接设备或发送失败')
  }
}

// 导出单例
export const sessionSync = new SessionSync()

// 自动初始化（可选）
if (typeof window !== 'undefined') {
  // 延迟初始化，等待 stores 就绪
  setTimeout(() => {
    sessionSync.initialize()
  }, 3000)

  // 页面卸载时停止
  window.addEventListener('beforeunload', () => {
    sessionSync.stop()
  })
}
