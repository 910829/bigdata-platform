import React, { useState, useEffect, useRef } from 'react'
import {
  Upload, Button, AutoComplete, Table, Checkbox, message, Card, Spin, Divider,
  Select, Radio, Input, Space, Alert
} from 'antd'
import { InboxOutlined, UploadOutlined, PlusOutlined, MinusCircleOutlined } from '@ant-design/icons'
import axios from 'axios'

const { Dragger } = Upload
const { Option } = Select

function DataImport() {
  const [catalog, setCatalog] = useState('hive')
  const [schema, setSchema] = useState('')
  const [schemas, setSchemas] = useState([])
  const [mode, setMode] = useState('create')
  const [tableName, setTableName] = useState('')
  const [existingTables, setExistingTables] = useState([])
  const [loadingTables, setLoadingTables] = useState(false)
  const [targetTableCols, setTargetTableCols] = useState([])
  const [loadingCols, setLoadingCols] = useState(false)

  const [file, setFile] = useState(null)
  const [hasHeader, setHasHeader] = useState(true)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewColumns, setPreviewColumns] = useState([])
  const [previewData, setPreviewData] = useState([])
  const [totalRows, setTotalRows] = useState(0)

  const [columnMapping, setColumnMapping] = useState([])
  const [isPartitioned, setIsPartitioned] = useState(false)
  const [partitions, setPartitions] = useState([{ name: '', value: '' }])
  const [writeMode, setWriteMode] = useState('append')

  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState(null)

  // useRef to always access latest state inside async callbacks without closure staleness
  const modeRef = useRef(mode)
  const previewColumnsRef = useRef(previewColumns)
  const targetTableColsRef = useRef(targetTableCols)

  useEffect(() => { modeRef.current = mode }, [mode])
  useEffect(() => { previewColumnsRef.current = previewColumns }, [previewColumns])
  useEffect(() => { targetTableColsRef.current = targetTableCols }, [targetTableCols])

  useEffect(() => {
    loadSchemas()
  }, [catalog])

  useEffect(() => {
    if (schema) {
      loadTables()
    } else {
      setExistingTables([])
    }
  }, [schema, catalog])

  useEffect(() => {
    if (file) {
      loadPreview()
    } else {
      clearPreview()
    }
  }, [file, hasHeader])

  // 生成字段映射（始终基于最新的 ref 状态）
  const initMapping = (cols) => {
    if (!cols || cols.length === 0) {
      setColumnMapping([])
      return
    }
    const currentMode = modeRef.current
    const tableCols = targetTableColsRef.current
    if (currentMode === 'create') {
      setColumnMapping(
        cols.map((c) => ({
          source: c.dataIndex,
          target: c.dataIndex,
          type: c.type || 'TEXT',
        }))
      )
    } else if (currentMode === 'existing') {
      setColumnMapping(
        cols.map((c) => {
          const matched = tableCols.find((tc) => tc.name === c.dataIndex)
          return {
            source: c.dataIndex,
            target: matched ? matched.name : '',
            type: matched ? matched.type : (c.type || 'TEXT'),
          }
        })
      )
    }
  }

  // 当 mode 或目标表变化时，重新生成映射
  useEffect(() => {
    if (mode === 'existing' && tableName && schema) {
      loadTableColumns(tableName)
    } else {
      setTargetTableCols([])
      if (previewColumnsRef.current.length > 0) {
        initMapping(previewColumnsRef.current)
      }
    }
  }, [mode, tableName, schema])

  const loadSchemas = async () => {
    try {
      const res = await axios.get(`/api/upload/schemas?catalog=${catalog}`)
      setSchemas(res.data || [])
      if (res.data?.length > 0 && !schema) {
        setSchema(res.data[0])
      }
    } catch (err) {
      console.error('Load schemas error:', err)
    }
  }

  const loadTables = async () => {
    setLoadingTables(true)
    try {
      const res = await axios.get(`/api/upload/tables?catalog=${catalog}&schema=${schema}`)
      setExistingTables(res.data || [])
    } catch (err) {
      console.error('Load tables error:', err)
    } finally {
      setLoadingTables(false)
    }
  }

  const loadTableColumns = async (tbl) => {
    setLoadingCols(true)
    try {
      const res = await axios.post('/api/upload/columns', {
        catalog,
        schema,
        table: tbl,
      })
      const cols = res.data || []
      setTargetTableCols(cols)
      const pc = previewColumnsRef.current
      if (pc.length > 0) {
        initMapping(pc)
      }
    } catch (err) {
      console.error('Load columns error:', err)
      setTargetTableCols([])
      const pc = previewColumnsRef.current
      if (pc.length > 0) {
        initMapping(pc)
      }
    } finally {
      setLoadingCols(false)
    }
  }

  const loadPreview = async () => {
    if (!file) return
    setPreviewLoading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('hasHeader', hasHeader ? 'true' : 'false')
      const res = await axios.post('/api/upload/preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      const cols = res.data.columns.map((c) => ({
        title: `${c.name} (${c.type})`,
        dataIndex: c.name,
        key: c.name,
        width: 180,
        type: c.type,
      }))
      setPreviewColumns(cols)
      setPreviewData(res.data.rows || [])
      setTotalRows(res.data.totalRows || 0)
      // 直接基于最新 ref 状态初始化映射
      initMapping(cols)
    } catch (err) {
      const msg = err.response?.data?.error || err.message
      message.error('预览失败：' + msg)
      clearPreview()
    } finally {
      setPreviewLoading(false)
    }
  }

  const clearPreview = () => {
    setPreviewColumns([])
    setPreviewData([])
    setTotalRows(0)
    setColumnMapping([])
  }

  const beforeUpload = (f) => {
    const ext = f.name.split('.').pop().toLowerCase()
    if (!['csv', 'xlsx', 'xls'].includes(ext)) {
      message.error('只支持 CSV 和 Excel (.xlsx/.xls) 格式')
      return Upload.LIST_IGNORE
    }
    setFile(f)
    setResult(null)
    const base = f.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_]/g, '_')
    if (mode === 'create' && !tableName) setTableName(base)
    return false
  }

  const clearFile = () => {
    setFile(null)
    setResult(null)
    clearPreview()
  }

  const updateMapping = (index, field, value) => {
    setColumnMapping((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  const addPartition = () => {
    setPartitions((prev) => [...prev, { name: '', value: '' }])
  }

  const removePartition = (index) => {
    setPartitions((prev) => prev.filter((_, i) => i !== index))
  }

  const updatePartition = (index, field, value) => {
    setPartitions((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  const handleUpload = async () => {
    if (!file) {
      message.warning('请先选择文件')
      return
    }
    if (!schema) {
      message.warning('请选择 Schema')
      return
    }
    if (!tableName.trim()) {
      message.warning('请输入目标表名')
      return
    }
    if (columnMapping.length === 0) {
      message.warning('字段映射为空')
      return
    }
    if (columnMapping.some((m) => !m.target)) {
      message.warning('存在未设置目标列的映射')
      return
    }
    if (isPartitioned && partitions.some((p) => !p.name)) {
      message.warning('存在未填写名称的分区字段')
      return
    }
    if (mode === 'existing' && isPartitioned && partitions.some((p) => !p.value)) {
      message.warning('存在未填写值的分区字段')
      return
    }

    setUploading(true)
    setResult(null)

    const formData = new FormData()
    formData.append('file', file)
    formData.append('catalog', catalog)
    formData.append('schema', schema)
    formData.append('table', tableName.trim())
    formData.append('mode', mode)
    formData.append('hasHeader', hasHeader ? 'true' : 'false')
    formData.append('writeMode', writeMode)
    formData.append('columnMapping', JSON.stringify(columnMapping))
    formData.append(
      'partitions',
      JSON.stringify(isPartitioned ? partitions.filter((p) => p.name) : [])
    )

    try {
      const res = await axios.post('/api/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      message.success(res.data.message)
      setResult(res.data)
    } catch (err) {
      const msg = err.response?.data?.error || err.message
      message.error('上传失败：' + msg)
    } finally {
      setUploading(false)
    }
  }

  const mappingColumns = [
    {
      title: '文件列名',
      dataIndex: 'source',
      key: 'source',
      width: 180,
    },
    {
      title: '目标列名',
      dataIndex: 'target',
      key: 'target',
      render: (_, record, index) => {
        if (mode === 'create') {
          return (
            <Input
              value={record.target}
              onChange={(e) => updateMapping(index, 'target', e.target.value)}
              size="small"
            />
          )
        }
        return (
          <Select
            value={record.target || undefined}
            onChange={(val) => updateMapping(index, 'target', val)}
            placeholder="选择目标列"
            size="small"
            style={{ width: '100%' }}
            allowClear
            options={targetTableCols.map((c) => ({ value: c.name, label: `${c.name} (${c.type})` }))}
          />
        )
      },
    },
    {
      title: '数据类型',
      dataIndex: 'type',
      key: 'type',
      width: 160,
      render: (_, record, index) => {
        if (mode === 'create') {
          return (
            <Input
              value={record.type}
              onChange={(e) => updateMapping(index, 'type', e.target.value)}
              size="small"
            />
          )
        }
        return <span>{record.type}</span>
      },
    },
  ]

  return (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      <Card title="数据导入" bordered={false}>
        {/* 数据库环境 */}
        <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, color: '#666' }}>Catalog</label>
            <Select value={catalog} onChange={setCatalog} style={{ width: '100%', marginTop: 4 }}>
              <Option value="hive">hive</Option>
            </Select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, color: '#666' }}>Schema</label>
            <Select
              value={schema || undefined}
              onChange={setSchema}
              placeholder="选择数据库"
              style={{ width: '100%', marginTop: 4 }}
              options={schemas.map((s) => ({ value: s, label: s }))}
            />
          </div>
        </div>

        <Divider />

        {/* 目标表设置 */}
        <div style={{ marginBottom: 16 }}>
          <Radio.Group value={mode} onChange={(e) => setMode(e.target.value)}>
            <Radio.Button value="create">新建表</Radio.Button>
            <Radio.Button value="existing">导入到已有表</Radio.Button>
          </Radio.Group>
        </div>

        {mode === 'create' && (
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12, color: '#666' }}>新表名</label>
            <Input
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              placeholder="输入表名（仅限字母、数字、下划线）"
              style={{ marginTop: 4 }}
            />
          </div>
        )}

        {mode === 'existing' && (
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12, color: '#666' }}>目标表</label>
            <AutoComplete
              value={tableName}
              onChange={setTableName}
              onSelect={(val) => {
                setTableName(val)
                loadTableColumns(val)
              }}
              options={existingTables.map((t) => ({ value: t, label: t }))}
              placeholder="选择已有表"
              style={{ width: '100%', marginTop: 4 }}
              filterOption={(input, option) =>
                option.value.toLowerCase().includes(input.toLowerCase())
              }
              notFoundContent={loadingTables ? <Spin size="small" /> : '暂无表'}
            />
            {loadingCols && <Spin size="small" style={{ marginLeft: 8 }} />}
          </div>
        )}

        {/* 字段映射 */}
        {columnMapping.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <h4 style={{ margin: '0 0 8px' }}>字段映射</h4>
            <Table
              dataSource={columnMapping.map((m, i) => ({ ...m, key: i }))}
              columns={mappingColumns}
              size="small"
              pagination={false}
              bordered
            />
          </div>
        )}

        {/* 分区设置 */}
        <div style={{ marginBottom: 16 }}>
          <Checkbox checked={isPartitioned} onChange={(e) => setIsPartitioned(e.target.checked)}>
            {mode === 'create' ? '创建为分区表' : '该表是分区表'}
          </Checkbox>
          {isPartitioned && (
            <div style={{ marginTop: 8, background: '#f5f5f5', padding: 12, borderRadius: 4 }}>
              {partitions.map((p, i) => (
                <Space key={i} style={{ marginBottom: 8, display: 'flex' }}>
                  <Input
                    placeholder="分区字段名"
                    value={p.name}
                    onChange={(e) => updatePartition(i, 'name', e.target.value)}
                    size="small"
                  />
                  {mode === 'existing' && (
                    <Input
                      placeholder="分区值"
                      value={p.value}
                      onChange={(e) => updatePartition(i, 'value', e.target.value)}
                      size="small"
                    />
                  )}
                  {partitions.length > 1 && (
                    <MinusCircleOutlined onClick={() => removePartition(i)} />
                  )}
                </Space>
              ))}
              <Button type="dashed" onClick={addPartition} icon={<PlusOutlined />} size="small">
                添加分区字段
              </Button>
            </div>
          )}
        </div>

        {/* 写入方式 */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 12, color: '#666', marginRight: 8 }}>写入方式</label>
          <Radio.Group value={writeMode} onChange={(e) => setWriteMode(e.target.value)}>
            <Radio value="append">追加导入</Radio>
            <Radio value="overwrite">覆盖导入</Radio>
          </Radio.Group>
          {writeMode === 'overwrite' && (
            <Alert
              message="覆盖导入将删除并重建目标表，分区等高级属性可能丢失"
              type="warning"
              showIcon
              style={{ marginTop: 8 }}
            />
          )}
        </div>

        <Divider />

        {/* 文件上传 */}
        <Dragger
          beforeUpload={beforeUpload}
          fileList={file ? [file] : []}
          onRemove={clearFile}
          accept=".csv,.xlsx,.xls"
          multiple={false}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽文件到此处上传</p>
          <p className="ant-upload-hint">支持 CSV、Excel (.xlsx/.xls) 格式</p>
        </Dragger>

        <Divider />

        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <Checkbox checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)}>
            第一行是表头
          </Checkbox>
          <Button
            type="primary"
            icon={<UploadOutlined />}
            onClick={handleUpload}
            loading={uploading}
            disabled={!file}
          >
            开始导入
          </Button>
        </div>

        {/* 文件预览 */}
        {previewColumns.length > 0 && (
          <>
            <Divider />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0 }}>文件预览（前 5 行 / 共 {totalRows} 行）</h4>
              {previewLoading && <Spin size="small" />}
            </div>
            <Table
              columns={previewColumns}
              dataSource={previewData.map((row, idx) => {
                const obj = { key: idx }
                previewColumns.forEach((col, cidx) => {
                  obj[col.dataIndex] = row[cidx]
                })
                return obj
              })}
              size="small"
              pagination={false}
              scroll={{ x: 'max-content' }}
              bordered
              style={{ marginTop: 12 }}
            />
          </>
        )}

        {/* 导入结果 */}
        {result && (
          <>
            <Divider />
            <div
              style={{
                background: '#f6ffed',
                border: '1px solid #b7eb8f',
                padding: 12,
                borderRadius: 4,
              }}
            >
              <strong>导入成功</strong>
              <div>表名：{result.table}</div>
              <div>插入行数：{result.rowsInserted}</div>
              <div>列数：{result.columns?.length || 0}</div>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}

export default DataImport
