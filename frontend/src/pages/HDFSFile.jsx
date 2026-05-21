import React, { useState, useEffect } from 'react'
import { Card, Button, Table, Breadcrumb, Upload, message, Modal } from 'antd'
import {
  FolderOutlined,
  FileOutlined,
  UploadOutlined,
  DownloadOutlined,
  DeleteOutlined,
  EyeOutlined,
} from '@ant-design/icons'
import axios from 'axios'

function HDFSFile() {
  const [currentPath, setCurrentPath] = useState('/')
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(false)
  const [previewModal, setPreviewModal] = useState({ visible: false, content: '', filename: '' })

  useEffect(() => {
    loadFiles(currentPath)
  }, [currentPath])

  const loadFiles = async (path) => {
    setLoading(true)
    try {
      const res = await axios.get(`/api/hdfs/list?path=${encodeURIComponent(path)}`)
      setFiles(res.data || [])
    } catch (err) {
      message.error('加载文件列表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleNavigate = (path) => {
    setCurrentPath(path)
  }

  const handleDelete = async (path) => {
    try {
      await axios.delete(`/api/hdfs/delete?path=${encodeURIComponent(path)}`)
      message.success('删除成功')
      loadFiles(currentPath)
    } catch (err) {
      message.error('删除失败')
    }
  }

  const handlePreview = async (path) => {
    try {
      const res = await axios.get(`/api/hdfs/file?path=${encodeURIComponent(path)}`)
      setPreviewModal({ visible: true, content: res.data.content, filename: path.split('/').pop() })
    } catch (err) {
      message.error('预览失败')
    }
  }

  const handleUpload = async (file) => {
    const formData = new FormData()
    formData.append('file', file)
    try {
      await axios.post(`/api/hdfs/upload?path=${encodeURIComponent(currentPath)}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      message.success('上传成功')
      loadFiles(currentPath)
      return false
    } catch (err) {
      message.error('上传失败')
      return false
    }
  }

  const getBreadcrumbItems = () => {
    const parts = currentPath.split('/').filter(Boolean)
    const items = [{ title: 'Root', onClick: () => handleNavigate('/') }]
    let path = ''
    for (const part of parts) {
      path += `/${part}`
      items.push({ title: part, onClick: () => handleNavigate(path) })
    }
    return items
  }

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (text, record) => (
        <span
          style={{ cursor: record.type === 'DIRECTORY' ? 'pointer' : 'default', display: 'flex', alignItems: 'center', gap: 8 }}
          onClick={() => record.type === 'DIRECTORY' && handleNavigate(record.path)}
        >
          {record.type === 'DIRECTORY' ? <FolderOutlined style={{ color: '#faad14' }} /> : <FileOutlined style={{ color: '#1677ff' }} />}
          {text}
        </span>
      ),
    },
    { title: '类型', dataIndex: 'type', key: 'type', width: 100 },
    { title: '大小', dataIndex: 'size', key: 'size', width: 120, render: (v) => formatSize(v) },
    { title: '修改时间', dataIndex: 'modificationTime', key: 'modificationTime', width: 180, render: (v) => new Date(v).toLocaleString() },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <span>
          {record.type === 'FILE' && (
            <>
              <Button size="small" icon={<EyeOutlined />} onClick={() => handlePreview(record.path)} style={{ marginRight: 8 }}>预览</Button>
              <Button size="small" icon={<DownloadOutlined />} href={`/api/hdfs/file?path=${encodeURIComponent(record.path)}`} style={{ marginRight: 8 }}>下载</Button>
            </>
          )}
          <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.path)}>删除</Button>
        </span>
      ),
    },
  ]

  const formatSize = (bytes) => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Breadcrumb items={getBreadcrumbItems()} />
        <Upload beforeUpload={handleUpload} showUploadList={false}>
          <Button icon={<UploadOutlined />}>上传文件</Button>
        </Upload>
      </div>
      <Card style={{ flex: 1, overflow: 'auto' }}>
        <Table
          columns={columns}
          dataSource={files}
          size="small"
          loading={loading}
          pagination={false}
          rowKey="path"
        />
      </Card>

      <Modal
        title={previewModal.filename}
        open={previewModal.visible}
        onCancel={() => setPreviewModal({ ...previewModal, visible: false })}
        width={800}
        footer={null}
      >
        <pre style={{ maxHeight: 500, overflow: 'auto', background: '#f6f8fa', padding: 12, borderRadius: 4, fontSize: 12 }}>
          {previewModal.content}
        </pre>
      </Modal>
    </div>
  )
}

export default HDFSFile