import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { vi } from 'vitest'
import DataSourceManager from '../DataSourceManager'

vi.mock('axios', () => ({
  default: {
    get: vi.fn(() => Promise.resolve({ data: [] })),
    post: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    put: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    delete: vi.fn(() => Promise.resolve({ data: { deleted: true } })),
  },
}))

function renderWithRouter(ui) {
  return render(<BrowserRouter>{ui}</BrowserRouter>)
}

describe('DataSourceManager', () => {
  it('renders page title and new button', async () => {
    renderWithRouter(<DataSourceManager />)
    expect(await screen.findByText('数据源管理')).toBeInTheDocument()
    expect(await screen.findByText('新建数据源')).toBeInTheDocument()
  })

  it('opens create modal with form fields', async () => {
    renderWithRouter(<DataSourceManager />)
    fireEvent.click(await screen.findByText('新建数据源'))
    expect(await screen.findByPlaceholderText('数据源名称')).toBeInTheDocument()
    expect(await screen.findByLabelText('类型')).toBeInTheDocument()
  })

  it('shows type options in dropdown', async () => {
    renderWithRouter(<DataSourceManager />)
    fireEvent.click(await screen.findByText('新建数据源'))
    const typeSelect = await screen.findByLabelText('类型')
    fireEvent.mouseDown(typeSelect)
    const options = await screen.findAllByText('MySQL')
    expect(options.length).toBeGreaterThanOrEqual(1)
    expect(await screen.findByText('PostgreSQL')).toBeInTheDocument()
  })
})
