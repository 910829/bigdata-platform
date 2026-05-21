import React from 'react'
import { Layout as AntLayout } from 'antd'
import Sidebar from './Sidebar'

const { Content, Sider } = AntLayout

function Layout({ children, isDark, toggleTheme }) {
  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <Sider width={200} theme={isDark ? 'dark' : 'light'} style={{ overflow: 'auto', height: '100vh', position: 'fixed', left: 0, top: 0, bottom: 0 }}>
        <Sidebar isDark={isDark} toggleTheme={toggleTheme} />
      </Sider>
      <AntLayout style={{ marginLeft: 200 }}>
        <Content style={{ margin: '16px', padding: '16px', background: isDark ? '#1f1f1f' : '#fff', borderRadius: 8, overflow: 'auto', height: 'calc(100vh - 32px)' }}>
          {children}
        </Content>
      </AntLayout>
    </AntLayout>
  )
}

export default Layout
