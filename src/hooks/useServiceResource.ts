import { useCallback, useEffect, useState } from 'react'

export interface ServiceResource<T> {
  data: T | null
  error: Error | null
  loading: boolean
  reload: () => Promise<void>
}

export function useServiceResource<T>(resourceKey: string, load: () => Promise<T>): ServiceResource<T> {
  const [resource, setResource] = useState<ServiceResource<T>>({ data: null, error: null, loading: true, reload: async () => undefined })
  const reload = useCallback(async () => {
    setResource((current) => ({ ...current, loading: true, error: null, reload }))
    try {
      const data = await load()
      setResource({ data, error: null, loading: false, reload })
    } catch (error: unknown) {
      setResource({ data: null, error: error instanceof Error ? error : new Error('Unable to load data.'), loading: false, reload })
    }
  }, [load])
  useEffect(() => { void reload() }, [reload, resourceKey])
  return { ...resource, reload }
}
