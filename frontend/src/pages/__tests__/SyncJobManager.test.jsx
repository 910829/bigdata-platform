import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { vi } from 'vitest'
import SyncJobManager from '../SyncJobManager'

vi.mock('axios', () => ({
  default: {
    get: vi.fn((url) => {
      if (url === '/api/sync-jobs') {
        return Promise.resolve({ data: [] })
      }
      if (url === '/api/datasources') {
        return Promise.resolve({ data: [{ id: 1, name: 'test-ds' }] })
      }
      if (url === '/api/metadata/schemas') {
        return Promise.resolve({ data: ['ods', 'dwd'] })
      }
      if (url.startsWith('/api/sync-jobs/')) {
        return Promise.resolve({ data: { mappings: [] } })
      }
      return Promise.resolve({ data: [] })
    }),
    post: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    put: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    delete: vi.fn(() => Promise.resolve({ data: { deleted: true } })),
  },
}))

function renderWithRouter(ui) {
  return render(<BrowserRouter>{ui}</BrowserRouter>)
}

describe('SyncJobManager', () => {
  it('renders table and new task button', async () => {
    renderWithRouter(<SyncJobManager />)
    expect(await screen.findByText('同步任务')).toBeInTheDocument()
    expect(await screen.findByText('新建任务')).toBeInTheDocument()
  })

  it('opens modal when clicking new task button', async () => {
    renderWithRouter(<SyncJobManager />)
    const btn = await screen.findByText('新建任务')
    fireEvent.click(btn)
    expect(await screen.findByText('新建同步任务')).toBeInTheDocument()
  })

  it('renders form fields in create modal', async () => {
    renderWithRouter(<SyncJobManager />)
    fireEvent.click(await screen.findByText('新建任务'))
    expect(await screen.findByPlaceholderText('任务名称')).toBeInTheDocument()
    // Use label text to target the form label inside the modal
    expect(await screen.findByLabelText('数据源')).toBeInTheDocument()
    expect(await screen.findByText('字段映射')).toBeInTheDocument()
  })

  it('shows incremental fields when incremental mode selected', async () => {
    renderWithRouter(<SyncJobManager />)
    fireEvent.click(await screen.findByText('新建任务'))
    const incrementalBtn = await screen.findByText('增量同步')
    fireEvent.click(incrementalBtn)
    expect(await screen.findByPlaceholderText('例如：updated_at / id')).toBeInTheDocument()
  })

  it('can add field mappings', async () => {
    renderWithRouter(<SyncJobManager />)
    fireEvent.click(await screen.findByText('新建任务'))
    expect(await screen.findByText('暂无映射，点击上方按钮添加')).toBeInTheDocument()

    fireEvent.click(await screen.findByText('添加映射'))
    expect(await screen.findByPlaceholderText('源字段')).toBeInTheDocument()
    expect(await screen.findByPlaceholderText('目标字段')).toBeInTheDocument()
  })
})
