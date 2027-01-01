import { useCallback, useEffect, useState } from 'react'
import { Download, FolderOpen, RefreshCw, Trash2 } from 'lucide-react'
import fileApi from '../services/fileApi.js'
import usePagination from '../hooks/usePagination.js'
import { useToast } from '../components/Toast.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PermissionGate from '../components/PermissionGate.jsx'
import Card from '../components/Card.jsx'
import Input from '../components/Input.jsx'
import Button from '../components/Button.jsx'
import Badge from '../components/Badge.jsx'
import DataTable from '../components/DataTable.jsx'
import FileUpload from '../components/FileUpload.jsx'
import Loader from '../components/Loader.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import Pagination from '../components/Pagination.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'

function formatSize(bytes) {
  if (!bytes && bytes !== 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function FileManagerContent() {
  const toast = useToast()
  const { page, limit, setPage, reset } = usePagination(1, 20)
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fileApi.list({ search, page, limit })
      setRows(res?.data || [])
      setMeta(res?.pagination || { page, totalPages: 1, total: 0 })
    } catch (err) {
      setError(err?.message || 'Failed to load files.')
    } finally {
      setLoading(false)
    }
  }, [search, page, limit])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function handleUpload(file) {
    setUploading(true)
    try {
      await fileApi.upload(file, { folder: 'shared' })
      toast.success(`Uploaded ${file.name}.`)
      load()
    } finally {
      setUploading(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await fileApi.remove(deleteTarget.file_id)
      toast.success('File marked as deleted.')
      setDeleteTarget(null)
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to delete file.')
    } finally {
      setDeleting(false)
    }
  }

  async function handleDownload(row) {
    try {
      const { blob } = await fileApi.download(row.file_id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = row.original_name || `file-${row.file_id}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(err?.message || 'Failed to download file.')
    }
  }

  const columns = [
    {
      key: 'original_name',
      header: 'File',
      render: (row) => (
        <div>
          <p className="font-medium text-ink">{row.original_name}</p>
          <p className="font-mono text-xs text-faint">#{row.file_id} · {row.storage_provider}</p>
        </div>
      ),
    },
    { key: 'mime_type', header: 'Type', render: (r) => <Badge variant="neutral">{r.mime_type || 'unknown'}</Badge> },
    { key: 'file_size_bytes', header: 'Size', render: (r) => <span className="font-mono text-xs">{formatSize(r.file_size_bytes)}</span> },
    {
      key: 'created_at',
      header: 'Uploaded',
      render: (r) => <span className="font-mono text-xs text-subtle">{new Date(r.created_at).toLocaleString()}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => handleDownload(row)}>
            <Download size={14} className="text-brand-400" />
            Download
          </Button>
          <PermissionGate permission="files.delete">
            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(row)}>
              <Trash2 size={14} className="text-danger" />
            </Button>
          </PermissionGate>
        </div>
      ),
    },
  ]

  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        eyebrow="Shared / Core"
        title="File Storage"
        description="Centralized uploads and generated artifacts tracked in infra_files."
        actions={
          <Button variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw size={15} />
            Refresh
          </Button>
        }
      />

      <PermissionGate permission="files.upload">
        <Card className="mb-6">
          <FileUpload uploading={uploading} onUpload={handleUpload} />
        </Card>
      </PermissionGate>

      <div className="mb-4 max-w-md">
        <Input
          id="file-search"
          label="Search files"
          placeholder="Filename or MIME type..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            reset()
          }}
        />
      </div>

      {loading ? (
        <Loader label="Loading files" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !rows.length ? (
        <EmptyState icon={FolderOpen} title="No files uploaded" description="Upload a file above to store it in infra_files." />
      ) : (
        <>
          <DataTable columns={columns} rows={rows.map((r) => ({ ...r, id: r.file_id }))} />
          <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete file?"
        description={`"${deleteTarget?.original_name}" will be soft-deleted (marked DELETED in infra_files). Referenced documents remain intact.`}
        confirmLabel="Soft-delete"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}

function FileManager() {
  return (
    <PermissionGate permission="files.read" showDeniedState>
      <FileManagerContent />
    </PermissionGate>
  )
}

export default FileManager
