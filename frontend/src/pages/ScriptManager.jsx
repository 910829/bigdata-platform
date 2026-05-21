import React, { useState, useEffect } from 'react'
import { Card, Table, Button, Modal, Form, Input, message, Tag } from 'antd'
import {
  FileTextOutlined,
  EditOutlined,
  DeleteOutlined,
  StarOutlined,
  StarFilled,
  FolderOutlined,
} from '@ant-design/icons'
import axios from 'axios'

function ScriptManager() {
  const [scripts, setScripts] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalVisible, setModalVisible] = useState(false)
  const [editingScript, setEditingScript] = useState(null)
  const [form] = Form.useForm()

  useEffect(() => {
    loadScripts()
  }, [])

  const loadScripts = async () => {
    setLoading(true)
    try {
      const res = await axios.get('/api/scripts')
      setScripts(res.data || [])
    } catch (err) {
      message.error('加载脚本失败')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (values) => {
    try {
      if (editingScript) {
        await axios.put(`/api/scripts/${editingScript.id}`, values)
        message.success('更新成功')
      } else {
        await axios.post('/api/scripts', { ...values, folder: '/' })
        message.success('创建成功')
      }
      setModalVisible(false)
      loadScripts()
    } catch (err) {
      message.error('保存失败')
    }
  }

  const handleDelete = async (id) => {
    try {
      await axios.delete(`/api/scripts/${id}`)
      message.success('删除成功')
      loadScripts()
    } catch (err) {
      message.error('删除失败')
    }
  }

  const toggleFavorite = async (record) => {
    try {
      await axios.put(`/api/scripts/${record.id}`, { isFavorite: !record.is_favorite })
      loadScripts()
    } catch (err) {
      message.error('操作失败')
    }
  }

  const openEditor = (record) => {
    window.location.hash = `#/sql/${record.id}`
  }

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (text, record) => (
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <FileTextOutlined />
          {text}
          {record.is_favorite && <Tag color="gold">收藏</Tag>}
        </span>
      ),
    },
    { title: '数据库', dataIndex: 'database_name', key: 'database_name', render: (v) => v || '-' },
    { title: '文件夹', dataIndex: 'folder', key: 'folder', render: (v) => <span><FolderOutlined /> {v}</span> },
    { title: '更新时间', dataIndex: 'updated_at', key: 'updated_at', render: (v) => new Date(v).toLocaleString() },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <span>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEditor(record)} style={{ marginRight: 8 }}>编辑</Button>
          <Button size="small" icon={record.is_favorite ? <StarFilled /> : <StarOutlined />} onClick={() => toggleFavorite(record)} style={{ marginRight: 8 }} />
          <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)}>删除</Button>
        </span>
      ),
    },
  ]

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h3>脚本管理</h3>
        <Button type="primary" onClick={() => { setEditingScript(null); form.resetFields(); setModalVisible(true) }}>
          新建脚本
        </Button>
      </div>
      <Card style={{ flex: 1, overflow: 'auto' }}>
        <Table
          columns={columns}
          dataSource={scripts}
          size="small"
          loading={loading}
          pagination={{ pageSize: 20 }}
          rowKey="id"
        />
      </Card>

      <Modal
        title={editingScript ? '编辑脚本' : '新建脚本'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
      >
        <Form form={form} onFinish={handleSave} layout="vertical">
          <Form.Item name="name" label="脚本名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="databaseName" label="默认数据库">
            <Input placeholder="default" />
          </Form.Item>
          <Form.Item name="content" label="SQL 内容">
            <Input.TextArea rows={6} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default ScriptManager