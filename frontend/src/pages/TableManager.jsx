import React, { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { Card, Table, Tabs, Spin, Tag, Button, Input, message } from 'antd'
import { DatabaseOutlined, TableOutlined, BarsOutlined, CodeOutlined } from '@ant-design/icons'
import axios from 'axios'

const { TabPane } = Tabs

function TableManager() {
  const { catalog: urlCatalog, schema: urlSchema, table: urlTable } = useParams()
  const [catalogs, setCatalogs] = useState([])
  const [schemas, setSchemas] = useState([])
  const [tables, setTables] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedCatalog, setSelectedCatalog] = useState(urlCatalog || 'hive')
  const [selectedSchema, setSelectedSchema] = useState(urlSchema || 'default')
  const [selectedTable, setSelectedTable] = useState(urlTable || null)
  const [tableDetail, setTableDetail] = useState(null)
  const [searchText, setSearchText] = useState('')

  useEffect(() => {
    loadCatalogs()
  }, [])

  useEffect(() => {
    if (selectedCatalog) {
      loadSchemas(selectedCatalog)
    }
  }, [selectedCatalog])

  useEffect(() => {
    if (selectedCatalog && selectedSchema) {
      loadTables(selectedCatalog, selectedSchema)
    }
  }, [selectedCatalog, selectedSchema])

  useEffect(() => {
    if (selectedCatalog && selectedSchema && selectedTable) {
      loadTableDetail(selectedCatalog, selectedSchema, selectedTable)
    }
  }, [selectedCatalog, selectedSchema, selectedTable])

  const loadCatalogs = async () => {
    try {
      const res = await axios.get('/api/metadata/catalogs')
      setCatalogs(res.data || [])
    } catch (err) {
      console.error('Load catalogs error:', err)
    }
  }

  const loadSchemas = async (catalog) => {
    try {
      const res = await axios.get(`/api/metadata/schemas?catalog=${catalog}`)
      setSchemas(res.data || [])
    } catch (err) {
      console.error('Load schemas error:', err)
    }
  }

  const loadTables = async (catalog, schema) => {
    setLoading(true)
    try {
      const res = await axios.get(`/api/metadata/tables?catalog=${catalog}&schema=${schema}`)
      setTables(res.data || [])
    } catch (err) {
      console.error('Load tables error:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadTableDetail = async (catalog, schema, table) => {
    setLoading(true)
    try {
      const res = await axios.get(`/api/metadata/tables/${catalog}/${schema}/${table}`)
      setTableDetail(res.data)
    } catch (err) {
      message.error('加载表详情失败')
    } finally {
      setLoading(false)
    }
  }

  const filteredTables = tables.filter(t =>
    t.name.toLowerCase().includes(searchText.toLowerCase())
  )

  const columnsColumns = [
    { title: '字段名', dataIndex: 'name', key: 'name' },
    { title: '类型', dataIndex: 'type', key: 'type', render: (text) => <Tag>{text}</Tag> },
    { title: '可空', dataIndex: 'nullable', key: 'nullable', render: (v) => v ? '是' : '否' },
    { title: '注释', dataIndex: 'comment', key: 'comment' },
  ]

  return (
    <div style={{ height: '100%', display: 'flex', gap: 16 }}>
      {/* Left: Table List */}
      <div style={{ width: 320, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div>
          <label style={{ fontSize: 12, color: '#666' }}>Catalog</label>
          <select
            value={selectedCatalog}
            onChange={e => setSelectedCatalog(e.target.value)}
            style={{ width: '100%', padding: 4, marginTop: 4 }}
          >
            {catalogs.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 12, color: '#666' }}>Schema</label>
          <select
            value={selectedSchema}
            onChange={e => setSelectedSchema(e.target.value)}
            style={{ width: '100%', padding: 4, marginTop: 4 }}
          >
            {schemas.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <Input.Search
          placeholder="搜索表..."
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          style={{ marginTop: 8 }}
        />
        <div style={{ flex: 1, overflow: 'auto', border: '1px solid #f0f0f0', borderRadius: 4 }}>
          {filteredTables.map(t => (
            <div
              key={t.name}
              onClick={() => setSelectedTable(t.name)}
              style={{
                padding: '8px 12px',
                cursor: 'pointer',
                borderBottom: '1px solid #f0f0f0',
                background: selectedTable === t.name ? '#e6f7ff' : 'transparent',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <TableOutlined />
              <span style={{ flex: 1 }}>{t.name}</span>
              <Tag size="small">{t.type}</Tag>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Table Detail */}
      <div style={{ flex: 1 }}>
        {selectedTable && tableDetail ? (
          <Spin spinning={loading}>
            <Card
              title={<span><DatabaseOutlined /> {selectedCatalog}.{selectedSchema}.{selectedTable}</span>}
              extra={
                <Button
                  size="small"
                  icon={<CodeOutlined />}
                  onClick={() => window.location.hash = `#/sql`}
                >
                  去查询
                </Button>
              }
            >
              <Tabs defaultActiveKey="schema">
                <TabPane tab="Schema" key="schema">
                  <Table
                    columns={columnsColumns}
                    dataSource={tableDetail.columns || []}
                    size="small"
                    pagination={false}
                  />
                </TabPane>
                <TabPane tab="Sample 数据" key="sample">
                  {tableDetail.sample?.columns ? (
                    <Table
                      columns={tableDetail.sample.columns.map(c => ({ title: c, dataIndex: c, key: c }))}
                      dataSource={tableDetail.sample.data.map((row, idx) => {
                        const record = { key: idx }
                        tableDetail.sample.columns.forEach((col, cidx) => {
                          record[col] = row[cidx]
                        })
                        return record
                      })}
                      size="small"
                      scroll={{ x: 'max-content' }}
                    />
                  ) : (
                    <div style={{ padding: 40, textAlign: 'center', color: '#999' }}>暂无数据</div>
                  )}
                </TabPane>
                <TabPane tab="DDL" key="ddl">
                  <pre style={{ background: '#f6f8fa', padding: 16, borderRadius: 4, overflow: 'auto' }}>
                    {tableDetail.ddl || '暂无 DDL'}
                  </pre>
                </TabPane>
              </Tabs>
            </Card>
          </Spin>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#999' }}>
            请从左侧选择一个表查看详情
          </div>
        )}
      </div>
    </div>
  )
}

export default TableManager