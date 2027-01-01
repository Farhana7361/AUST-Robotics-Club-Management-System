import { useState, useEffect, useCallback } from 'react'
import { formatApiError } from '../../../shared-features/frontend/services/apiClient.js'
import panelApi from '../services/panelApi.js'

const extractError = (err) => formatApiError(err, 'An error occurred while managing positions.')

export function usePositions() {
  const [positions, setPositions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  const fetchPositions = useCallback(async () => {
    try {
      const response = await panelApi.getPositions()
      setPositions(response?.data || [])
    } catch (err) {
      setError(extractError(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    panelApi.getPositions()
      .then((response) => {
        if (active) setPositions(response?.data || [])
      })
      .catch((err) => {
        if (active) setError(extractError(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const createPosition = async (payload) => {
    setActionLoading(true)
    setError(null)
    try {
      const response = await panelApi.createPosition(payload)
      await fetchPositions()
      return { success: true, data: response?.data }
    } catch (err) {
      const message = extractError(err)
      setError(message)
      return { success: false, error: message }
    } finally {
      setActionLoading(false)
    }
  }

  const updatePosition = async (id, payload) => {
    setActionLoading(true)
    setError(null)
    try {
      const response = await panelApi.updatePosition(id, payload)
      await fetchPositions()
      return { success: true, data: response?.data }
    } catch (err) {
      const message = extractError(err)
      setError(message)
      return { success: false, error: message }
    } finally {
      setActionLoading(false)
    }
  }

  const toggleStatus = async (id, currentStatus) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    setActionLoading(true)
    setError(null)
    try {
      const response = await panelApi.setPositionStatus(id, nextStatus)
      await fetchPositions()
      return { success: true, data: response?.data }
    } catch (err) {
      const message = extractError(err)
      setError(message)
      return { success: false, error: message }
    } finally {
      setActionLoading(false)
    }
  }

  return {
    positions,
    loading,
    error,
    actionLoading,
    fetchPositions,
    createPosition,
    updatePosition,
    toggleStatus,
    clearError: () => setError(null),
  }
}

export default usePositions
