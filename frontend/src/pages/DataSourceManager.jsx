import React, { useState, useEffect } from 'react'
import {
  Card, Table, Button, Modal, Form, Input, Select, message, Space, Tag, Popconfirm, Spin
} from 'antd'
import {
  PlusOutlined, EditOutlined, DeleteOutlined, ApiOutlined, CheckCircleOutlined, DisconnectOutlined
} from '@ant-design/icons'
import axios from 'axios'

const { Option } = Select

const DS_TYPES = [
  { value: 'mysql', label: 'MySQL', color: 'blue' },
  { value: 'postgres', label: 'PostgreSQL', color: 'cyan' },
  { value: 'mongodb', label: 'MongoDB', color: 'green' },
  { value: 'kafka', label: 'Kafka', color: 'purple' },
  { value: 's3', label: 'S3 / OSS', color: 'orange' },
  { value: 'api', label: 'REST API', color: 'geekblue' },
]

function DataSourceManager() {
  const [dataSources, setDataSources] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalVisible, setModalVisible] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [testingId, setTestingId] = useState(null)
  const [testLoading, setTestLoading] = useState(false)
  const [form] = Form.useForm()

  const [dsType, setDsType] = useState('mysql')

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await axios.get('/api/datasources')
      setDataSources(res.data || [])
    } catch (err) {
      message.error('加载数据源失败')
    } finally {
      setLoading(false)
    }
  }

  const openCreate = () => {
    setEditingItem(null)
    setDsType('mysql')
    form.resetFields()
    form.setFieldsValue({ type: 'mysql', config: {} })
    setModalVisible(true)
  }

  const openEdit = (record) => {
    setEditingItem(record)
    setDsType(record.type)
    form.setFieldsValue({
      name: record.name,
      type: record.type,
      description: record.description,
      config: record.config || {},
    })
    setModalVisible(true)
  }

  const handleSave = async (values) => {
    try {
      if (editingItem) {
        await axios.put(`/api/datasources/${editingItem.id}`, values)
        message.success('更新成功')
      } else {
        await axios.post('/api/datasources', values)
        message.success('创建成功')
      }
      setModalVisible(false)
      loadData()
    } catch (err) {
      const msg = err.response?.data?.error || '保存失败'
      message.error(msg)
    }
  }

  const handleDelete = async (id) => {
    try {
      await axios.delete(`/api/datasources/${id}`)
      message.success('删除成功')
      loadData()
    } catch (err) {
      message.error('删除失败')
    }
  }

  const handleTestSaved = async (record) => {
    setTestingId(record.id)
    setTestLoading(true)
    try {
      const res = await axios.post(`/api/datasources/${record.id}/test`)
      if (res.data.success) {
        message.success('连接测试成功')
      } else {
        message.error('连接失败：' + res.data.error)
      }
    } catch (err) {
      message.error('测试请求失败')
    } finally {
      setTestLoading(false)
      setTestingId(null)
    }
  }

  const handleTestForm = async () => {
    const values = form.getFieldsValue()
    if (!values.type || !values.config) {
      message.warning('请填写类型和配置信息')
      return
    }
    setTestLoading(true)
    try {
      const res = await axios.post('/api/datasources/test', {
        type: values.type,
        config: values.config,
      })
      if (res.data.success) {
        message.success('连接测试成功')
      } else {
        message.error('连接失败：' + res.data.error)
      }
    } catch (err) {
      message.error('测试请求失败')
    } finally {
      setTestLoading(false)
    }
  }

  const onTypeChange = (val) => {
    setDsType(val)
    form.setFieldsValue({ config: {} })
  }

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 140,
      render: (type) => {
        const item = DS_TYPES.find((t) => t.value === type)
        return <Tag color={item?.color || 'default'}>{item?.label || type}</Tag>
      },
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: '操作',
      key: 'action',
      width: 240,
      render: (_, record) => (
        <Space size="small">
          <Button
            size="small"
            icon={<CheckCircleOutlined />}
            onClick={() => handleTestSaved(record)}
            loading={testLoading && testingId === record.id}
          >
            测试
          </Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm title="确认删除？" onConfirm={() => handleDelete(record.id)}>
            <Button size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const renderConfigForm = () => {
    const commonFields = (
      <>
        <Form.Item label="主机" name={['config', 'host']} rules={[{ required: true }]}>
          <Input placeholder="例如：localhost" />
        </Form.Item>
        <Form.Item label="端口" name={['config', 'port']} rules={[{ required: true }]}>
          <Input placeholder="例如：3306" />
        </Form.Item>
        <Form.Item label="数据库" name={['config', 'database']}>
          <Input placeholder="数据库名" />
        </Form.Item>
        <Form.Item label="用户名" name={['config', 'username']}>
          <Input placeholder="用户名" />
        </Form.Item>
        <Form.Item label="密码" name={['config', 'password']}>
          <Input.Password placeholder="密码" />
        </Form.Item>
      </>
    )

    switch (dsType) {
      case 'mysql':
      case 'postgres':
        return commonFields
      case 'mongodb':
        return (
          <>
            <Form.Item label="连接 URI" name={['config', 'uri']}>
              <Input placeholder="mongodb://user:pass@host:port/db（可选，优先使用）" />
            </Form.Item>
            {commonFields}
          </>
        )
      case 'kafka':
        return (
          <>
            <Form.Item label="Broker 地址" name={['config', 'host']} rules={[{ required: true }]}>
              <Input placeholder="例如：kafka:9092" />
            </Form.Item>
            <Form.Item label="Topic" name={['config', 'topic']}>
              <Input placeholder="Topic 名称" />
            </Form.Item>
          </>
        )
      case 's3':
        return (
          <>
            <Form.Item label="Endpoint" name={['config', 'endpoint']} rules={[{ required: true }]}>
              <Input placeholder="例如：https://s3.amazonaws.com" />
            </Form.Item>
            <Form.Item label="Access Key" name={['config', 'accessKey']} rules={[{ required: true }]}>
              <Input placeholder="Access Key" />
            </Form.Item>
            <Form.Item label="Secret Key" name={['config', 'secretKey']} rules={[{ required: true }]}>
              <Input.Password placeholder="Secret Key" />
            </Form.Item>
            <Form.Item label="Bucket" name={['config', 'bucket']}>
              <Input placeholder="Bucket 名称" />
            </Form.Item>
            <Form.Item label="Region" name={['config', 'region']}>
              <Input placeholder="例如：cn-north-1" />
            </Form.Item>
          </>
        )
      case 'api':
        return (
          <>
            <Form.Item label="Base URL" name={['config', 'baseUrl']} rules={[{ required: true }]}>
              <Input placeholder="例如：https://api.example.com/v1" />
            </Form.Item>
            <Form.Item label="认证方式" name={['config', 'authType']}>
              <Select placeholder="选择认证方式" allowClear>
                <Option value="none">无</Option>
                <Option value="bearer">Bearer Token</Option>
                <Option value="basic">Basic Auth</Option>
                <Option value="apikey">API Key</Option>
              </Select>
            </Form.Item>
            <Form.Item label="Token / Key" name={['config', 'token']}>
              <Input.Password placeholder="根据认证方式填写" />
            </Form.Item>
          </>
        )
      default:
        return commonFields
    }
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Card
        title={
          <span>
            <ApiOutlined style={{ marginRight: 8 }} />
            数据源管理
          </span>
        }
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建数据源
          </Button>
        }
        style={{ flex: 1, overflow: 'auto' }}
      >
        <Table
          dataSource={dataSources.map((d) => ({ ...d, key: d.id }))}
          columns={columns}
          loading={loading}
          size="small"
          pagination={{ pageSize: 10 }}
          bordered
        />
      </Card>

      <Modal
        title={editingItem ? '编辑数据源' : '新建数据源'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        width={560}
        confirmLoading={testLoading}
        footer={(
          <Space>
            <Button onClick={() => setModalVisible(false)}>取消</Button>
            <Button onClick={handleTestForm} loading={testLoading} icon={<CheckCircleOutlined />}>
              测试连接
            </Button>
            <Button type="primary" onClick={() => form.submit()}>
              保存
            </Button>
          </Space>
        )}
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item label="名称" name="name" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="数据源名称" />
          </Form.Item>
          <Form.Item label="类型" name="type" rules={[{ required: true }]}>
            <Select placeholder="选择数据源类型" onChange={onTypeChange}>
              {DS_TYPES.map((t) => (
                <Option key={t.value} value={t.value}>
                  <Tag color={t.color} style={{ marginRight: 4 }}>{t.label}</Tag>
                </Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item label="描述" name="description">
            <Input.TextArea rows={2} placeholder="可选描述" />
          </Form.Item>

          <div style={{ background: '#f8fafc', padding: 16, borderRadius: 8, marginTop: 8 }}>
            <h4 style={{ margin: '0 0 12px', fontSize: 14 }}>连接配置</h4>
            {renderConfigForm()}
          </div>
        </Form>
      </Modal>
    </div>
  )
}

export default DataSourceManager
