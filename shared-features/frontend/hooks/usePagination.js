import { useCallback, useState } from 'react'

export function usePagination(initialPage = 1, initialLimit = 20) {
  const [page, setPage] = useState(initialPage)
  const [limit, setLimit] = useState(initialLimit)

  const reset = useCallback(() => setPage(1), [])

  const changeLimit = useCallback((nextLimit) => {
    setLimit(nextLimit)
    setPage(1)
  }, [])

  return { page, limit, setPage, setLimit: changeLimit, reset }
}

export default usePagination
