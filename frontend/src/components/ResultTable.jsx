import React from 'react'
import { Table } from 'antd'

function ResultTable({ columns, data }) {
  if (!columns || columns.length === 0) {
    return <div style={{ padding: 40, textAlign: 'center', color: '#999' }}>暂无数据</div>
  }

  const antColumns = columns.map((col, idx) => ({
    title: col,
    dataIndex: col,
    key: col,
    width: 150,
    ellipsis: true,
    render: (text) => {
      if (text === null || text === undefined) return <span style={{ color: '#999' }}>NULL</span>
      if (typeof text === 'object') return <span>{JSON.stringify(text)}</span>
      return <span>{String(text)}</span>
    },
  }))

  const dataSource = data.map((row, idx) => {
    const record = { key: idx }
    columns.forEach((col, cidx) => {
      record[col] = row[cidx]
    })
    return record
  })

  return (
    <Table
      columns={antColumns}
      dataSource={dataSource}
      size="small"
      scroll={{ x: 'max-content', y: 'calc(100% - 40px)' }}
      pagination={false}
      bordered
    />
  )
}

export default ResultTable