import React, { useState, useEffect } from 'react'
import { Tree, Spin, Input } from 'antd'
import { DatabaseOutlined, TableOutlined, BarsOutlined } from '@ant-design/icons'
import axios from 'axios'

function TableTree({ onTableClick }) {
  const [treeData, setTreeData] = useState([])
  const [loading, setLoading] = useState(false)
  const [searchValue, setSearchValue] = useState('')

  useEffect(() => {
    loadCatalogs()
  }, [])

  const loadCatalogs = async () => {
    setLoading(true)
    try {
      const res = await axios.get('/api/metadata/catalogs')
      const catalogs = res.data || []
      const nodes = catalogs.map(catalog => ({
        title: catalog,
        key: `catalog-${catalog}`,
        icon: <DatabaseOutlined />,
        children: [],
        isCatalog: true,
        catalog,
      }))
      setTreeData(nodes)
    } catch (err) {
      console.error('Load catalogs error:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadSchemas = async (catalogNode) => {
    try {
      const res = await axios.get(`/api/metadata/schemas?catalog=${catalogNode.catalog}`)
      const schemas = res.data || []
      return schemas.map(schema => ({
        title: schema,
        key: `schema-${catalogNode.catalog}-${schema}`,
        icon: <DatabaseOutlined />,
        children: [],
        isSchema: true,
        catalog: catalogNode.catalog,
        schema,
      }))
    } catch (err) {
      return []
    }
  }

  const loadTables = async (schemaNode) => {
    try {
      const res = await axios.get(`/api/metadata/tables?catalog=${schemaNode.catalog}&schema=${schemaNode.schema}`)
      const tables = res.data || []
      return tables.map(table => ({
        title: table.name,
        key: `table-${schemaNode.catalog}-${schemaNode.schema}-${table.name}`,
        icon: <TableOutlined />,
        children: [],
        isTable: true,
        catalog: schemaNode.catalog,
        schema: schemaNode.schema,
        table: table.name,
        tableType: table.type,
      }))
    } catch (err) {
      return []
    }
  }

  const loadColumns = async (tableNode) => {
    try {
      const res = await axios.get(`/api/metadata/columns?catalog=${tableNode.catalog}&schema=${tableNode.schema}&table=${tableNode.table}`)
      const columns = res.data || []
      return columns.map(col => ({
        title: `${col.name} (${col.type})`,
        key: `col-${tableNode.catalog}-${tableNode.schema}-${tableNode.table}-${col.name}`,
        icon: <BarsOutlined />,
        isLeaf: true,
        isColumn: true,
      }))
    } catch (err) {
      return []
    }
  }

  const onLoadData = async (node) => {
    let children = []
    if (node.isCatalog) {
      children = await loadSchemas(node)
    } else if (node.isSchema) {
      children = await loadTables(node)
    } else if (node.isTable) {
      children = await loadColumns(node)
    }

    setTreeData(prev => updateTreeData(prev, node.key, children))
  }

  const updateTreeData = (list, key, children) => {
    return list.map(node => {
      if (node.key === key) {
        return { ...node, children }
      }
      if (node.children) {
        return { ...node, children: updateTreeData(node.children, key, children) }
      }
      return node
    })
  }

  const onSelect = (keys, info) => {
    const node = info.node
    if (node.isTable && onTableClick) {
      onTableClick(node.catalog, node.schema, node.table)
    }
  }

  const filterTree = (nodes) => {
    if (!searchValue) return nodes
    return nodes.filter(node => {
      const match = node.title.toLowerCase().includes(searchValue.toLowerCase())
      const childrenMatch = node.children && filterTree(node.children).length > 0
      return match || childrenMatch
    }).map(node => ({
      ...node,
      children: node.children ? filterTree(node.children) : undefined,
    }))
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Input.Search
        placeholder="搜索表..."
        value={searchValue}
        onChange={e => setSearchValue(e.target.value)}
        style={{ marginBottom: 8 }}
        allowClear
      />
      <Spin spinning={loading} style={{ flex: 1, overflow: 'auto' }}>
        <Tree
          treeData={filterTree(treeData)}
          loadData={onLoadData}
          onSelect={onSelect}
          showIcon
          style={{ fontSize: 13 }}
        />
      </Spin>
    </div>
  )
}

export default TableTree