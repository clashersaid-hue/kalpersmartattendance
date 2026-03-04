import React from 'react'
import ReactDOM from 'react-dom/client'
import Dashboard from './Dashboard.jsx' // Pastikan ini mengarah ke Dashboard
import './index.css'

// HAPUS React.StrictMode, langsung render Dashboard
ReactDOM.createRoot(document.getElementById('root')).render(
    <Dashboard />
)