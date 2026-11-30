import { useEffect, useRef } from 'react'
import { Alert, Spin } from 'antd'
import { useOutletContext } from 'react-router-dom'
import '../../../public/js/app-19-shop-data.js'
import '../../../public/css/shop-data.css'
import './ShopDataView.css'

export type ShopDataAccess = 'loading' | 'owner' | 'denied' | 'unavailable'

declare global {
  interface Window {
    mountShopDataPage: (container: HTMLElement) => () => void
  }
}

export default function ShopDataView() {
  const access = useOutletContext<ShopDataAccess>()
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (access === 'owner' && host.current) return window.mountShopDataPage(host.current)
  }, [access])

  if (access === 'loading') return <Spin aria-label="正在检查店铺数据权限" />
  if (access === 'denied') return <Alert type="warning" showIcon message="请使用平台所有者账号查看店铺数据" />
  if (access === 'unavailable') return <Alert type="error" showIcon message="暂时无法读取店铺数据权限，请刷新后重试" />

  return <div ref={host} className="shop-data-react" />
}
