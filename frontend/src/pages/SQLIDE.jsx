import React, { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Splitter, Tabs, Button, Select, message, Spin } from 'antd'
import {
  PlayCircleOutlined,
  PauseCircleOutlined,
  SaveOutlined,
  ClearOutlined,
  FormatPainterOutlined,
  HistoryOutlined,
  FileTextOutlined,
  TableOutlined,
} from '@ant-design/icons'
import Editor from '@monaco-editor/react'
import axios from 'axios'
import { format } from 'sql-formatter'
import TableTree from '../components/TableTree'
import ResultTable from '../components/ResultTable'

const { TabPane } = Tabs

function SQLIDE() {
  const { scriptId } = useParams()
  const navigate = useNavigate()
  const editorRef = useRef(null)

  const [sql, setSql] = useState('')
  const [catalog, setCatalog] = useState('hive')
  const [schema, setSchema] = useState('default')
  const [schemas, setSchemas] = useState([])
  const [executing, setExecuting] = useState(false)
  const [results, setResults] = useState({ columns: [], data: [] })
  const [logs, setLogs] = useState('')
  const [history, setHistory] = useState([])
  const [activeTab, setActiveTab] = useState('result')
  const [scriptName, setScriptName] = useState('')

  useEffect(() => {
    loadSchemas()
    loadHistory()
    if (scriptId) {
      loadScript(scriptId)
    }
  }, [scriptId])

  const loadSchemas = async () => {
    try {
      const res = await axios.get(`/api/metadata/schemas?catalog=${catalog}`)
      setSchemas(res.data || [])
    } catch (err) {
      console.error('Load schemas error:', err)
    }
  }

  const loadHistory = async () => {
    try {
      const res = await axios.get('/api/sql/history?limit=50')
      setHistory(res.data || [])
    } catch (err) {
      console.error('Load history error:', err)
    }
  }

  const loadScript = async (id) => {
    try {
      const res = await axios.get(`/api/scripts/${id}`)
      setSql(res.data.content || '')
      setScriptName(res.data.name || '')
      if (res.data.database_name) {
        setSchema(res.data.database_name)
      }
    } catch (err) {
      message.error('加载脚本失败')
    }
  }

  const handleExecute = async () => {
    const currentSql = sql.trim()
    if (!currentSql) {
      message.warning('请输入 SQL')
      return
    }

    setExecuting(true)
    setActiveTab('result')
    setLogs(`执行中...\n${currentSql}\n`)

    try {
      const res = await axios.post('/api/sql/execute', {
        sql: currentSql,
        catalog,
        schema,
      })

      setResults({
        columns: res.data.columns || [],
        data: res.data.data || [],
      })
      setLogs(prev => prev + `\n✅ 执行成功\n耗时: ${res.data.duration}ms\n返回: ${res.data.rows} 行\n`)
      loadHistory()
    } catch (err) {
      const errorMsg = err.response?.data?.error || err.message
      setResults({ columns: [], data: [] })
      setLogs(prev => prev + `\n❌ 执行失败\n${errorMsg}\n`)
      message.error('执行失败')
    } finally {
      setExecuting(false)
    }
  }

  const handleStop = () => {
    setExecuting(false)
    message.info('停止执行（当前版本为同步请求，实际停止需刷新页面）')
  }

  const handleSave = async () => {
    try {
      const name = scriptName || `脚本_${Date.now()}`
      if (scriptId) {
        await axios.put(`/api/scripts/${scriptId}`, {
          name,
          content: sql,
          databaseName: schema,
        })
        message.success('保存成功')
      } else {
        const res = await axios.post('/api/scripts', {
          name,
          content: sql,
          databaseName: schema,
          folder: '/',
        })
        message.success('保存成功')
        navigate(`/sql/${res.data.id}`)
      }
    } catch (err) {
      message.error('保存失败')
    }
  }

  const handleFormat = () => {
    try {
      const formatted = format(sql, { language: 'presto', tabWidth: 2, keywordCase: 'upper' })
      setSql(formatted)
    } catch {
      message.warning('格式化失败，请检查 SQL 语法')
    }
  }

  const handleTableClick = (cat, sch, table) => {
    const sampleQuery = `SELECT * FROM "${cat}".${sch}.${table} LIMIT 100;`
    setSql(prev => {
      if (!prev || !prev.trim()) return sampleQuery
      // 如果已有内容，先清空再写入新查询，避免多条语句堆积
      return sampleQuery
    })
    setSchema(sch)
  }

  const loadHistoryItem = (item) => {
    setSql(item.script)
    if (item.database_name) setSchema(item.database_name)
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Toolbar */}
      <div style={{ padding: '8px 16px', borderBottom: '1px solid #f0f0f0', display: 'flex', gap: 8, alignItems: 'center' }}>
        <Select
          value={catalog}
          onChange={setCatalog}
          style={{ width: 120 }}
          options={[{ label: 'hive', value: 'hive' }]}
        />
        <Select
          value={schema}
          onChange={setSchema}
          style={{ width: 150 }}
          options={schemas.map(s => ({ label: s, value: s }))}
          placeholder="选择数据库"
        />
        <Button
          type="primary"
          icon={<PlayCircleOutlined />}
          onClick={handleExecute}
          loading={executing}
        >
          执行
        </Button>
        <Button
          icon={<PauseCircleOutlined />}
          onClick={handleStop}
          danger
        >
          停止
        </Button>
        <Button
          icon={<SaveOutlined />}
          onClick={handleSave}
        >
          保存
        </Button>
        <Button
          icon={<FormatPainterOutlined />}
          onClick={handleFormat}
        >
          格式化
        </Button>
        <Button
          icon={<ClearOutlined />}
          onClick={() => { setSql(''); setResults({ columns: [], data: [] }); setLogs('') }}
        >
          清空
        </Button>
        {scriptName && <span style={{ marginLeft: 'auto', color: '#666' }}>{scriptName}</span>}
      </div>

      {/* Main Content */}
      <Splitter style={{ flex: 1 }}>
        <Splitter.Panel defaultSize="20%" min="15%" max="35%">
          <TableTree onTableClick={handleTableClick} />
        </Splitter.Panel>
        <Splitter.Panel>
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            {/* Editor */}
            <div style={{ flex: 1, minHeight: 200 }}>
              <Editor
                height="100%"
                language="sql"
                value={sql}
                onChange={(v) => setSql(v || '')}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  wordWrap: 'on',
                  automaticLayout: true,
                }}
                onMount={(editor) => { editorRef.current = editor }}
              />
            </div>

            {/* Bottom Panel */}
            <div style={{ height: 250, borderTop: '1px solid #f0f0f0' }}>
              <Tabs activeKey={activeTab} onChange={setActiveTab} size="small">
                <TabPane tab={<span><TableOutlined /> 结果</span>} key="result">
                  <div style={{ height: 200, overflow: 'auto' }}>
                    <ResultTable columns={results.columns} data={results.data} />
                  </div>
                </TabPane>
                <TabPane tab={<span><FileTextOutlined /> 日志</span>} key="log">
                  <pre style={{ height: 200, overflow: 'auto', padding: 8, margin: 0, background: '#f6f8fa', fontSize: 12 }}>
                    {logs || '暂无日志'}
                  </pre>
                </TabPane>
                <TabPane tab={<span><HistoryOutlined /> 历史</span>} key="history">
                  <div style={{ height: 200, overflow: 'auto' }}>
                    {history.map((item, idx) => (
                      <div
                        key={idx}
                        style={{ padding: '6px 8px', cursor: 'pointer', borderBottom: '1px solid #f0f0f0', fontSize: 12 }}
                        onClick={() => loadHistoryItem(item)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <code style={{ maxWidth: '70%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.script}
                          </code>
                          <span style={{ color: item.status === 'SUCCESS' ? '#52c41a' : '#f5222d' }}>
                            {item.status}
                          </span>
                        </div>
                        <div style={{ color: '#999', marginTop: 2 }}>
                          {item.database_name} · {item.duration_ms}ms · {item.executed_at}
                        </div>
                      </div>
                    ))}
                  </div>
                </TabPane>
              </Tabs>
            </div>
          </div>
        </Splitter.Panel>
      </Splitter>
    </div>
  )
}

export default SQLIDE