import React, { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { ConfigProvider, theme } from 'antd'
import { lightTheme, darkTheme } from './theme'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import SQLIDE from './pages/SQLIDE'
import TableManager from './pages/TableManager'
import JobCenter from './pages/JobCenter'
import HDFSFile from './pages/HDFSFile'
import ScriptManager from './pages/ScriptManager'
import DataImport from './pages/DataImport'
import DataSourceManager from './pages/DataSourceManager'
import SyncJobManager from './pages/SyncJobManager'

function App() {
  const [isDark, setIsDark] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('theme')
    if (saved === 'dark') setIsDark(true)
  }, [])

  const toggleTheme = () => {
    const next = !isDark
    setIsDark(next)
    localStorage.setItem('theme', next ? 'dark' : 'light')
  }

  return (
    <ConfigProvider
      theme={{
        ...(isDark ? darkTheme : lightTheme),
        algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
      }}
    >
      <Layout isDark={isDark} toggleTheme={toggleTheme}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/sql" element={<SQLIDE />} />
          <Route path="/sql/:scriptId" element={<SQLIDE />} />
          <Route path="/tables" element={<TableManager />} />
          <Route path="/tables/:catalog/:schema/:table" element={<TableManager />} />
          <Route path="/jobs" element={<JobCenter />} />
          <Route path="/jobs/:workflowId" element={<JobCenter />} />
          <Route path="/hdfs" element={<HDFSFile />} />
          <Route path="/scripts" element={<ScriptManager />} />
          <Route path="/import" element={<DataImport />} />
          <Route path="/datasources" element={<DataSourceManager />} />
          <Route path="/sync-jobs" element={<SyncJobManager />} />
        </Routes>
      </Layout>
    </ConfigProvider>
  )
}

export default App
