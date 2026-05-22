import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Menu, Button, Typography, Space } from 'antd'
import {
  DashboardOutlined,
  CodeOutlined,
  TableOutlined,
  ScheduleOutlined,
  FolderOutlined,
  FileTextOutlined,
  UploadOutlined,
  ApiOutlined,
  SwapOutlined,
  MoonOutlined,
  SunOutlined,
} from '@ant-design/icons'

const { Title } = Typography

const menuItems = [
  { key: '/', icon: <DashboardOutlined />, label: '工作台' },
  { key: '/sql', icon: <CodeOutlined />, label: 'SQL IDE' },
  { key: '/tables', icon: <TableOutlined />, label: '表管理' },
  { key: '/import', icon: <UploadOutlined />, label: '数据导入' },
  { key: '/datasources', icon: <ApiOutlined />, label: '数据源' },
  { key: '/sync-jobs', icon: <SwapOutlined />, label: '同步任务' },
  { key: '/jobs', icon: <ScheduleOutlined />, label: '任务中心' },
  { key: '/hdfs', icon: <FolderOutlined />, label: 'HDFS 浏览' },
  { key: '/scripts', icon: <FileTextOutlined />, label: '脚本管理' },
]

function Sidebar({ isDark, toggleTheme }) {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '16px', textAlign: 'center' }}>
        <Title level={4} style={{ margin: 0, color: isDark ? '#fff' : '#1677ff' }}>
          大数据平台
        </Title>
      </div>
      <Menu
        theme={isDark ? 'dark' : 'light'}
        mode="inline"
        selectedKeys={[location.pathname]}
        items={menuItems}
        onClick={({ key }) => navigate(key)}
        style={{ flex: 1, borderRight: 0 }}
      />
      <div style={{ padding: '16px', textAlign: 'center' }}>
        <Button
          icon={isDark ? <SunOutlined /> : <MoonOutlined />}
          onClick={toggleTheme}
          type="text"
          block
        >
          {isDark ? '亮色模式' : '暗色模式'}
        </Button>
      </div>
    </div>
  )
}

export default Sidebar
