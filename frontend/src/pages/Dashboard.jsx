import React, { useState, useEffect } from 'react'
import { Row, Col, Card, Statistic, List, Tag, Spin } from 'antd'
import {
  DatabaseOutlined,
  CodeOutlined,
  ScheduleOutlined,
  FolderOutlined,
} from '@ant-design/icons'
import axios from 'axios'

function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    tables: 0,
    queries: 0,
    jobs: { total: 0, running: 0, failed: 0 },
    hdfsSize: '0 B',
  })
  const [recentQueries, setRecentQueries] = useState([])

  useEffect(() => {
    fetchDashboardData()
  }, [])

  const fetchDashboardData = async () => {
    setLoading(true)
    try {
      // Fetch query history
      const historyRes = await axios.get('/api/sql/history?limit=10')
      setRecentQueries(historyRes.data || [])

      // Fetch catalogs for table count estimate
      const catalogsRes = await axios.get('/api/metadata/catalogs')
      const catalogs = catalogsRes.data || []
      let tableCount = 0
      for (const catalog of catalogs.slice(0, 1)) {
        const schemasRes = await axios.get(`/api/metadata/schemas?catalog=${catalog}`)
        const schemas = schemasRes.data || []
        for (const schema of schemas.slice(0, 5)) {
          const tablesRes = await axios.get(`/api/metadata/tables?catalog=${catalog}&schema=${schema}`)
          tableCount += (tablesRes.data || []).length
        }
      }

      setStats({
        tables: tableCount,
        queries: historyRes.data?.length || 0,
        jobs: { total: 0, running: 0, failed: 0 },
        hdfsSize: 'N/A',
      })
    } catch (err) {
      console.error('Dashboard load error:', err)
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'SUCCESS': return 'success'
      case 'FAILED': return 'error'
      default: return 'processing'
    }
  }

  return (
    <Spin spinning={loading}>
      <div>
        <h2 style={{ marginBottom: 24 }}>工作台</h2>

        <Row gutter={[16, 16]}>
          <Col span={6}>
            <Card>
              <Statistic
                title="表数量"
                value={stats.tables}
                prefix={<DatabaseOutlined />}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="查询次数"
                value={stats.queries}
                prefix={<CodeOutlined />}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="任务实例"
                value={stats.jobs.total}
                prefix={<ScheduleOutlined />}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="运行中任务"
                value={stats.jobs.running}
                prefix={<ScheduleOutlined />}
                valueStyle={{ color: '#1677ff' }}
              />
            </Card>
          </Col>
        </Row>

        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col span={12}>
            <Card title="最近查询" extra={<a href="#/sql">去 SQL IDE</a>}>
              <List
                size="small"
                dataSource={recentQueries}
                renderItem={(item) => (
                  <List.Item>
                    <div style={{ width: '100%' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <code style={{ fontSize: 12, maxWidth: '70%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.script}
                        </code>
                        <Tag color={getStatusColor(item.status)}>{item.status}</Tag>
                      </div>
                      <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
                        {item.database_name} · {item.duration_ms}ms · {item.rows_count} 行
                      </div>
                    </div>
                  </List.Item>
                )}
                locale={{ emptyText: '暂无查询记录' }}
              />
            </Card>
          </Col>
          <Col span={12}>
            <Card title="快捷入口">
              <Row gutter={[16, 16]}>
                <Col span={12}>
                  <Card hoverable onClick={() => window.location.hash = '#/sql'}>
                    <CodeOutlined style={{ fontSize: 32, color: '#1677ff' }} />
                    <div style={{ marginTop: 8 }}>SQL IDE</div>
                  </Card>
                </Col>
                <Col span={12}>
                  <Card hoverable onClick={() => window.location.hash = '#/tables'}>
                    <DatabaseOutlined style={{ fontSize: 32, color: '#52c41a' }} />
                    <div style={{ marginTop: 8 }}>表管理</div>
                  </Card>
                </Col>
                <Col span={12}>
                  <Card hoverable onClick={() => window.location.hash = '#/jobs'}>
                    <ScheduleOutlined style={{ fontSize: 32, color: '#faad14' }} />
                    <div style={{ marginTop: 8 }}>任务中心</div>
                  </Card>
                </Col>
                <Col span={12}>
                  <Card hoverable onClick={() => window.location.hash = '#/hdfs'}>
                    <FolderOutlined style={{ fontSize: 32, color: '#eb2f96' }} />
                    <div style={{ marginTop: 8 }}>HDFS 浏览</div>
                  </Card>
                </Col>
              </Row>
            </Card>
          </Col>
        </Row>
      </div>
    </Spin>
  )
}

export default Dashboard