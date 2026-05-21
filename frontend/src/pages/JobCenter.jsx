import React, { useState, useEffect } from 'react'
import { Card, Table, Tag, Button, Spin, message, Modal } from 'antd'
import { PlayCircleOutlined, EyeOutlined, ReloadOutlined } from '@ant-design/icons'
import axios from 'axios'

function JobCenter() {
  const [projects, setProjects] = useState([])
  const [definitions, setDefinitions] = useState([])
  const [instances, setInstances] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedProject, setSelectedProject] = useState(null)
  const [logModal, setLogModal] = useState({ visible: false, content: '' })

  useEffect(() => {
    loadProjects()
  }, [])

  useEffect(() => {
    if (selectedProject) {
      loadDefinitions(selectedProject)
      loadInstances(selectedProject)
    }
  }, [selectedProject])

  const loadProjects = async () => {
    try {
      const res = await axios.get('/api/dolphin/projects')
      setProjects(res.data?.data || [])
      if (res.data?.data?.length > 0) {
        setSelectedProject(res.data.data[0].code)
      }
    } catch (err) {
      console.error('Load projects error:', err)
    }
  }

  const loadDefinitions = async (projectCode) => {
    setLoading(true)
    try {
      const res = await axios.get(`/api/dolphin/process-definitions?projectCode=${projectCode}`)
      setDefinitions(res.data?.data?.totalList || [])
    } catch (err) {
      console.error('Load definitions error:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadInstances = async (projectCode) => {
    try {
      const res = await axios.get(`/api/dolphin/process-instances?projectCode=${projectCode}`)
      setInstances(res.data?.data?.totalList || [])
    } catch (err) {
      console.error('Load instances error:', err)
    }
  }

  const startWorkflow = async (projectCode, code) => {
    try {
      await axios.post(`/api/dolphin/process-instances/${projectCode}/${code}/start`)
      message.success('启动成功')
      loadInstances(projectCode)
    } catch (err) {
      message.error('启动失败')
    }
  }

  const viewLog = async (projectCode, id) => {
    try {
      const res = await axios.get(`/api/dolphin/task-instances/${projectCode}/${id}/log`)
      setLogModal({ visible: true, content: res.data?.data || '暂无日志' })
    } catch (err) {
      message.error('加载日志失败')
    }
  }

  const getStateColor = (state) => {
    switch (state) {
      case 'SUCCESS': return 'success'
      case 'FAILURE': return 'error'
      case 'RUNNING': return 'processing'
      default: return 'default'
    }
  }

  const definitionColumns = [
    { title: '工作流名称', dataIndex: 'name', key: 'name' },
    { title: '发布状态', dataIndex: 'releaseState', key: 'releaseState', render: (v) => <Tag>{v}</Tag> },
    { title: '操作', key: 'action', render: (_, record) => (
      <Button
        size="small"
        type="primary"
        icon={<PlayCircleOutlined />}
        onClick={() => startWorkflow(selectedProject, record.code)}
      >
        启动
      </Button>
    )},
  ]

  const instanceColumns = [
    { title: '实例名称', dataIndex: 'name', key: 'name' },
    { title: '状态', dataIndex: 'state', key: 'state', render: (v) => <Tag color={getStateColor(v)}>{v}</Tag> },
    { title: '开始时间', dataIndex: 'startTime', key: 'startTime' },
    { title: '结束时间', dataIndex: 'endTime', key: 'endTime' },
    { title: '耗时', dataIndex: 'duration', key: 'duration' },
    { title: '操作', key: 'action', render: (_, record) => (
      <Button
        size="small"
        icon={<EyeOutlined />}
        onClick={() => viewLog(selectedProject, record.id)}
      >
        日志
      </Button>
    )},
  ]

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <label style={{ fontSize: 12, color: '#666', marginRight: 8 }}>项目:</label>
        <select
          value={selectedProject || ''}
          onChange={e => setSelectedProject(e.target.value)}
          style={{ padding: 4, minWidth: 200 }}
        >
          {projects.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
        </select>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => { loadDefinitions(selectedProject); loadInstances(selectedProject) }}
          style={{ marginLeft: 8 }}
        >
          刷新
        </Button>
      </div>

      <Spin spinning={loading}>
        <Card title="工作流定义" size="small">
          <Table
            columns={definitionColumns}
            dataSource={definitions}
            size="small"
            pagination={false}
          />
        </Card>

        <Card title="运行实例" size="small" style={{ marginTop: 16 }}>
          <Table
            columns={instanceColumns}
            dataSource={instances}
            size="small"
            pagination={{ pageSize: 10 }}
          />
        </Card>
      </Spin>

      <Modal
        title="任务日志"
        open={logModal.visible}
        onCancel={() => setLogModal({ ...logModal, visible: false })}
        width={800}
        footer={[
          <Button key="close" onClick={() => setLogModal({ ...logModal, visible: false })}>关闭</Button>,
        ]}
      >
        <pre style={{ maxHeight: 500, overflow: 'auto', background: '#1e1e1e', color: '#d4d4d4', padding: 12, borderRadius: 4, fontSize: 12 }}>
          {logModal.content}
        </pre>
      </Modal>
    </div>
  )
}

export default JobCenter