import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { vi } from 'vitest'
import TableManager from '../TableManager'

vi.mock('axios', () => ({
  default: {
    get: vi.fn((url) => {
      if (url.includes('/api/metadata/catalogs')) {
        return Promise.resolve({ data: ['hive'] })
      }
      if (url.includes('/api/metadata/schemas')) {
        return Promise.resolve({ data: ['ods', 'default'] })
      }
      if (url.includes('/api/metadata/tables?')) {
        return Promise.resolve({ data: [{ name: 'user_log', type: 'EXTERNAL' }, { name: 'event_summary', type: 'MANAGED' }] })
      }
      if (url.includes('/api/metadata/tables/')) {
        return Promise.resolve({
          data: {
            columns: [{ name: 'id', type: 'BIGINT', nullable: 'YES', comment: '' }],
            sample: { columns: ['id'], data: [[1]] },
            ddl: 'CREATE TABLE ...',
          },
        })
      }
      return Promise.resolve({ data: [] })
    }),
  },
}))

function renderWithRouter(ui) {
  return render(<BrowserRouter>{ui}</BrowserRouter>)
}

describe('TableManager', () => {
  it('renders catalog selector and placeholder', async () => {
    renderWithRouter(<TableManager />)
    expect(await screen.findByText('Catalog')).toBeInTheDocument()
    expect(await screen.findByText('hive')).toBeInTheDocument()
    expect(await screen.findByText('请从左侧选择一个表查看详情')).toBeInTheDocument()
  })

  it('loads schemas automatically after mount', async () => {
    renderWithRouter(<TableManager />)
    expect(await screen.findByText('Schema')).toBeInTheDocument()
    expect(await screen.findByText('default')).toBeInTheDocument()
    expect(await screen.findByText('ods')).toBeInTheDocument()
  })

  it('shows table list after auto-loading', async () => {
    renderWithRouter(<TableManager />)
    expect(await screen.findByText('user_log')).toBeInTheDocument()
    expect(await screen.findByText('event_summary')).toBeInTheDocument()
  })

  it('shows table detail when clicking a table', async () => {
    renderWithRouter(<TableManager />)
    fireEvent.click(await screen.findByText('user_log'))
    expect(await screen.findByText('Schema')).toBeInTheDocument()
    expect(await screen.findByText('字段名')).toBeInTheDocument()
  })
})
