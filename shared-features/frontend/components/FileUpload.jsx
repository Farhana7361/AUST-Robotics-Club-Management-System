import { useRef, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import Button from './Button.jsx'

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function FileUpload({
  accept,
  maxSizeMb = 10,
  disabled = false,
  uploading = false,
  onUpload,
  label = 'Upload a file',
  description,
}) {
  const inputRef = useRef(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [error, setError] = useState('')
  const [dragActive, setDragActive] = useState(false)

  function validateAndSelect(file) {
    setError('')
    if (!file) return
    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`File exceeds the ${maxSizeMb} MB limit.`)
      return
    }
    setSelectedFile(file)
  }

  async function handleSubmit() {
    if (!selectedFile || !onUpload) return
    setError('')
    try {
      await onUpload(selectedFile)
      setSelectedFile(null)
      if (inputRef.current) inputRef.current.value = ''
    } catch (err) {
      setError(err?.message || 'Upload failed.')
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled && !uploading) setDragActive(true)
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragActive(false)
          if (disabled || uploading) return
          validateAndSelect(e.dataTransfer.files?.[0])
        }}
        className={`flex flex-col items-center justify-center rounded-md border border-dashed px-6 py-7 text-center transition-colors ${
          dragActive
            ? 'border-brand-500 bg-brand-500/10'
            : 'border-edge bg-surface-1 hover:border-edge-strong'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        <FileUp size={24} className="mb-2 text-brand-400" aria-hidden="true" />
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="mt-1 text-xs text-subtle">
          {description || `Drag and drop or browse (max ${maxSizeMb} MB)`}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          disabled={disabled || uploading}
          onChange={(e) => validateAndSelect(e.target.files?.[0])}
          className="sr-only"
          id="shared-file-upload-input"
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-4"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
        >
          Choose file
        </Button>
      </div>

      {selectedFile && (
        <div className="flex items-center justify-between gap-3 rounded-sm border border-edge-subtle bg-surface-2 px-3.5 py-2.5 text-sm">
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{selectedFile.name}</p>
            <p className="font-mono text-xs text-subtle">{formatBytes(selectedFile.size)}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleSubmit} loading={uploading}>
              Upload
            </Button>
            <button
              type="button"
              disabled={uploading}
              aria-label="Clear selected file"
              onClick={() => {
                setSelectedFile(null)
                if (inputRef.current) inputRef.current.value = ''
              }}
              className="rounded-sm p-1.5 text-subtle hover:bg-surface-3 hover:text-ink"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

export default FileUpload
