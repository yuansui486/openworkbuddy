import React, { useRef } from 'react'
import { Tag } from 'antd'
import './QuickSuggestionTags.css'

const QUICK_TAGS = ['采购建议', '询盘回复草稿', '数据分析', '翻译', '文案生成']

interface QuickSuggestionTagsProps {
  onTagClick: (tag: string) => void
}

export default function QuickSuggestionTags({ onTagClick }: QuickSuggestionTagsProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  return (
    <div className="quick-suggestion-tags">
      <div className="tags-scroll-container" ref={scrollRef}>
        <div className="tags-list">
          {QUICK_TAGS.map((tag) => (
            <Tag
              key={tag}
              className="suggestion-tag"
              onClick={() => onTagClick(tag)}
            >
              {tag}
            </Tag>
          ))}
        </div>
      </div>
    </div>
  )
}
