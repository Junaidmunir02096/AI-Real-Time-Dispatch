import { Link } from 'react-router-dom'

export function NotFoundPage() { return <section className="grid min-h-96 place-items-center text-center"><div><p className="text-sm font-semibold text-brand-primary">404</p><h1 className="mt-2 text-3xl font-bold text-text-primary">Page not found</h1><p className="mt-2 text-sm text-text-secondary">This DispatchIQ route does not exist.</p><Link to="/dashboard" className="mt-6 inline-flex rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white no-underline">Back to dashboard</Link></div></section> }
