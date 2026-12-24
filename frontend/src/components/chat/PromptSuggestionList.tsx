import React from 'react'
import { ArrowUpOutlined } from '@ant-design/icons'
import './PromptSuggestionList.css'

const PROMPT_SUGGESTIONS = [
  { id: '1', text: '根据我提供的产品规格，起草英文商品标题和卖点', icon: '✍️' },
  { id: '2', text: '帮我整理一份买家背景核实清单', icon: '📋' },
  { id: '3', text: '分析我粘贴的店铺数据，指出缺失的信息', icon: '📊' }
]

interface PromptSuggestionListProps {
  onPromptClick: (text: string) => void
}

export default function PromptSuggestionList({ onPromptClick }: PromptSuggestionListProps) {
  return (
    <div className="prompt-suggestion-list">
      {PROMPT_SUGGESTIONS.map((prompt) => (
        <div
          key={prompt.id}
          className="prompt-item"
          onClick={() => onPromptClick(prompt.text)}
        >
          <div className="prompt-content">
            <span className="prompt-icon">{prompt.icon}</span>
            <div className="prompt-text-wrapper">
              <span className="prompt-text">{prompt.text}</span>
              <span className="prompt-toolbox">填入输入框</span>
            </div>
          </div>
          <div className="prompt-arrow">
            <ArrowUpOutlined />
          </div>
        </div>
      ))}
    </div>
  )
}
