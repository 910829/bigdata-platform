import React, { useState, useEffect } from 'react'
import {
  Card, Table, Button, Modal, Form, Input, Select, message, Space, Tag, Popconfirm, Radio, Divider, Checkbox
} from 'antd'
import {
  PlusOutlined, EditOutlined, DeleteOutlined, PlayCircleOutlined, SwapOutlined
} from '@ant-design/icons'
import axios from 'axios'

const { Option } = Select

const SYNC_MODES = [
  { value: 'full', label: '全量覆盖', color: 'orange' },
  { value: 'incremental', label: '增量同步', color: 'blue' },
  { value: 'append', label: '全量追加', color: 'green' },
]

const HIVE_TYPES = ['VARCHAR', 'BIGINT', 'INT', 'DOUBLE', 'FLOAT', 'BOOLEAN', 'TIMESTAMP', 'DATE', 'DECIMAL']

function SyncJobManager() {
  const [jobs, setJobs] = useState([])
  const [dataSources, setDataSources] = useState([])
  const [schemas, setSchemas] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalVisible, setModalVisible] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [form] = Form.useForm()

  const [mappings, setMappings] = useState([])
  const [syncMode, setSyncMode] = useState('full')

  useEffect(() => {
    Promise.all([loadData(), loadDataSources(), loadSchemas()])
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await axios.get('/api/sync-jobs')
      setJobs(res.data || [])
    } catch (err) {
      message.error('加载同步任务失败')
    } finally {
      setLoading(false)
    }
  }

  const loadDataSources = async () => {
    try {
      const res = await axios.get('/api/datasources')
      setDataSources(res.data || [])
    } catch (err) {
      console.error('Load datasources error:', err)
    }
  }

  const loadSchemas = async () => {
    try {
      const res = await axios.get('/api/metadata/schemas?catalog=hive')
      setSchemas(res.data || [])
    } catch (err) {
      console.error('Load schemas error:', err)
    }
  }

  const openCreate = () => {
    setEditingItem(null)
    setSyncMode('full')
    setMappings([])
    form.setFieldsValue({
      name: '',
      data_source_id: undefined,
      source_object: '',
      target_catalog: 'hive',
      target_schema: undefined,
      target_table: '',
      sync_mode: 'full',
      incremental_column: '',
      incremental_init_value: '',
      cron_expression: '',
      is_enabled: false,
    })
    setModalVisible(true)
  }

  const openEdit = async (record) => {
    setEditingItem(record)
    setSyncMode(record.sync_mode)
    form.setFieldsValue({
      name: record.name,
      data_source_id: record.data_source_id,
      source_object: record.source_object,
      target_catalog: record.target_catalog || 'hive',
      target_schema: record.target_schema,
      target_table: record.target_table,
      sync_mode: record.sync_mode,
      incremental_column: record.incremental_column,
      incremental_init_value: record.incremental_init_value,
      cron_expression: record.cron_expression,
      is_enabled: record.is_enabled,
    })

    try {
      const res = await axios.get(`/api/sync-jobs/${record.id}`)
      setMappings(res.data.mappings || [])
    } catch (err) {
      setMappings([])
    }
    setModalVisible(true)
  }

  const handleSave = async (values) => {
    const payload = { ...values, mappings }
    try {
      if (editingItem) {
        await axios.put(`/api/sync-jobs/${editingItem.id}`, payload)
        message.success('更新成功')
      } else {
        await axios.post('/api/sync-jobs', payload)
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
      await axios.delete(`/api/sync-jobs/${id}`)
      message.success('删除成功')
      loadData()
    } catch (err) {
      message.error('删除失败')
    }
  }

  const addMapping = () => {
    setMappings((prev) => [...prev, { _id: Date.now() + Math.random(), source_column: '', target_column: '', target_type: 'VARCHAR', is_key: false }])
  }

  const removeMapping = (index) => {
    setMappings((prev) => prev.filter((_, i) => i !== index))
  }

  const updateMapping = (index, field, value) => {
    setMappings((prev) => {
      if (prev[index][field] === value) return prev
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name' },
    {
      title: '数据源',
      dataIndex: 'data_source_name',
      key: 'data_source_name',
      width: 140,
      render: (v, r) => (
        <span>
          {v}
          {r.data_source_type && <Tag size="small" style={{ marginLeft: 4 }}>{r.data_source_type}</Tag>}
        </span>
      ),
    },
    { title: '源对象', dataIndex: 'source_object', key: 'source_object', width: 160 },
    {
      title: '目标表',
      key: 'target',
      width: 200,
      render: (_, r) => `${r.target_catalog}.${r.target_schema}.${r.target_table}`,
    },
    {
      title: '同步模式',
      dataIndex: 'sync_mode',
      key: 'sync_mode',
      width: 100,
      render: (v) => {
        const item = SYNC_MODES.find((s) => s.value === v)
        return <Tag color={item?.color}>{item?.label || v}</Tag>
      },
    },
    {
      title: '状态',
      dataIndex: 'is_enabled',
      key: 'is_enabled',
      width: 80,
      render: (v) => (v ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>),
    },
    {
      title: '操作',
      key: 'action',
      width: 220,
      render: (_, record) => (
        <Space size="small">
          <Button size="small" icon={<PlayCircleOutlined />} onClick={() => message.info('执行功能开发中')}>
            执行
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

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Card
        title={
          <span>
            <SwapOutlined style={{ marginRight: 8 }} />
            同步任务
          </span>
        }
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建任务
          </Button>
        }
        style={{ flex: 1, overflow: 'auto' }}
      >
        <Table
          dataSource={jobs.map((j) => ({ ...j, key: j.id }))}
          columns={columns}
          loading={loading}
          size="small"
          pagination={{ pageSize: 10 }}
          bordered
        />
      </Card>

      <Modal
        title={editingItem ? '编辑同步任务' : '新建同步任务'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        width={720}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item label="名称" name="name" rules={[{ required: true }]}>
            <Input placeholder="任务名称" />
          </Form.Item>

          <div style={{ display: 'flex', gap: 16 }}>
            <Form.Item label="数据源" name="data_source_id" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select placeholder="选择数据源" options={dataSources.map((d) => ({ value: d.id, label: d.name }))} />
            </Form.Item>
            <Form.Item label="源对象（表名/Topic/API路径）" name="source_object" rules={[{ required: true }]} style={{ flex: 2 }}>
              <Input placeholder="例如：users 或 /api/data" />
            </Form.Item>
          </div>

          <Divider style={{ margin: '12px 0' }} />

          <div style={{ display: 'flex', gap: 16 }}>
            <Form.Item label="Catalog" name="target_catalog" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select placeholder="选择 Catalog">
                <Option value="hive">hive</Option>
              </Select>
            </Form.Item>
            <Form.Item label="Schema" name="target_schema" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select placeholder="选择 Schema" options={schemas.map((s) => ({ value: s, label: s }))} />
            </Form.Item>
            <Form.Item label="目标表" name="target_table" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Input placeholder="表名" />
            </Form.Item>
          </div>

          <Form.Item label="同步模式" name="sync_mode" rules={[{ required: true }]}>
            <Radio.Group onChange={(e) => setSyncMode(e.target.value)}>
              {SYNC_MODES.map((s) => (
                <Radio.Button key={s.value} value={s.value}>
                  {s.label}
                </Radio.Button>
              ))}
            </Radio.Group>
          </Form.Item>

          {syncMode === 'incremental' && (
            <div style={{ display: 'flex', gap: 16, background: '#f8fafc', padding: 12, borderRadius: 8 }}>
              <Form.Item label="增量字段" name="incremental_column" style={{ flex: 1 }}>
                <Input placeholder="例如：updated_at / id" />
              </Form.Item>
              <Form.Item label="初始值" name="incremental_init_value" style={{ flex: 1 }}>
                <Input placeholder="例如：1970-01-01 或 0" />
              </Form.Item>
            </div>
          )}

          <Divider style={{ margin: '12px 0' }} />

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h4 style={{ margin: 0 }}>字段映射</h4>
              <Button type="dashed" size="small" onClick={addMapping} icon={<PlusOutlined />}>
                添加映射
              </Button>
            </div>
            {mappings.length === 0 && <div style={{ color: '#999', fontSize: 12 }}>暂无映射，点击上方按钮添加</div>}
            {mappings.map((m, i) => (
              <div key={m._id || i} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                <Input
                  placeholder="源字段"
                  value={m.source_column}
                  onChange={(e) => updateMapping(i, 'source_column', e.target.value)}
                  size="small"
                  style={{ flex: 1 }}
                />
                <span style={{ color: '#999' }}>→</span>
                <Input
                  placeholder="目标字段"
                  value={m.target_column}
                  onChange={(e) => updateMapping(i, 'target_column', e.target.value)}
                  size="small"
                  style={{ flex: 1 }}
                />
                <Select
                  value={m.target_type}
                  onChange={(v) => updateMapping(i, 'target_type', v)}
                  size="small"
                  style={{ width: 120 }}
                  options={HIVE_TYPES.map((t) => ({ value: t, label: t }))}
                />
                <Checkbox
                  checked={m.is_key}
                  onChange={(e) => updateMapping(i, 'is_key', e.target.checked)}
                  size="small"
                >
                  主键
                </Checkbox>
                <Button size="small" danger onClick={() => removeMapping(i)}>
                  删除
                </Button>
              </div>
            ))}
          </div>

          <Divider style={{ margin: '12px 0' }} />

          <div style={{ display: 'flex', gap: 16 }}>
            <Form.Item label="调度 CRON" name="cron_expression" style={{ flex: 1 }}>
              <Input placeholder="例如：0 2 * * *（每天2点）" />
            </Form.Item>
            <Form.Item label="启用状态" name="is_enabled" valuePropName="checked" style={{ flex: 0 }}>
              <Checkbox>立即启用</Checkbox>
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  )
}

export default SyncJobManager