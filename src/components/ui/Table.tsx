import type { KeyboardEvent, ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface TableColumn<T> { id: string; header: ReactNode; cell: (row: T) => ReactNode; className?: string }
interface TableProps<T extends { id: string }> { columns: readonly TableColumn<T>[]; data: readonly T[]; density?: 'comfortable' | 'compact'; emptyMessage?: string; label?: string; onRowClick?: (row: T) => void }

export function Table<T extends { id: string }>({ columns, data, density = 'comfortable', emptyMessage = 'No records available.', label = 'Data table', onRowClick }: TableProps<T>) {
  const cellSpacing = density === 'compact' ? 'px-1 py-2.5' : 'px-4 py-4'
  const headerSpacing = density === 'compact' ? 'px-1 py-2' : 'px-4 py-3'
  const activateRow = (row: T, event: KeyboardEvent<HTMLTableRowElement>) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onRowClick?.(row) } }
  return <div className="overflow-x-auto overscroll-x-contain rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary" tabIndex={0} role="region" aria-label={`${label}. Scroll horizontally to view all columns.`}><table className="w-full min-w-[540px] border-collapse text-left text-sm"><thead className="border-b border-border-default text-[11px] font-medium text-text-secondary"><tr>{columns.map((column) => <th scope="col" className={cn(headerSpacing, 'font-medium', column.className)} key={column.id}>{column.header}</th>)}</tr></thead><tbody>{data.map((row) => <tr key={row.id} onClick={() => onRowClick?.(row)} onKeyDown={(event) => activateRow(row, event)} className={cn('border-b border-border-default/70 text-text-primary last:border-0', onRowClick && 'cursor-pointer transition-colors hover:bg-surface-muted focus-visible:bg-surface-muted')} tabIndex={onRowClick ? 0 : undefined}>{columns.map((column) => <td className={cn(cellSpacing, column.className)} key={column.id}>{column.cell(row)}</td>)}</tr>)}{data.length === 0 && <tr><td colSpan={columns.length} className="px-4 py-9 text-center text-sm text-text-secondary">{emptyMessage}</td></tr>}</tbody></table></div>
}
