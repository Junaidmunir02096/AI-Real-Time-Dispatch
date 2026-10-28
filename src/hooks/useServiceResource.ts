import { useEffect, useState } from 'react'

export interface ServiceResource<T> {
  data: T | null
  error: Error | null
  loading: boolean
}

export function useServiceResource<T>(resourceKey: string, load: () => Promise<T>): ServiceResource<T> {
  const [resource, setResource] = useState<ServiceResource<T>>({ data: null, error: null, loading: true })
  useEffect(() => { let isCurrent = true; Promise.resolve().then(() => { if (isCurrent) setResource({ data: null, error: null, loading: true }); return load() }).then((data) => { if (isCurrent) setResource({ data, error: null, loading: false }) }).catch((error: unknown) => { if (isCurrent) setResource({ data: null, error: error instanceof Error ? error : new Error('Unable to load data.'), loading: false }) }); return () => { isCurrent = false } }, [load, resourceKey])
  return resource
}
