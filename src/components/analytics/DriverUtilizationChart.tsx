import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DriverUtilizationPoint } from '../../types/dispatch'
import { Card } from '../ui/Card'

export function DriverUtilizationChart({ data }: { data: readonly DriverUtilizationPoint[] }) {
  return <Card className="min-h-[350px]" padding="md"><header><h2 className="text-[17px] font-bold text-text-primary">Driver Utilization</h2><p className="mt-1 text-xs text-text-secondary">Share of available capacity used this week</p></header><div className="mt-5 h-[250px]" aria-label="Simulated driver utilization chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={[...data]} margin={{ top: 8, right: 0, left: -22, bottom: 0 }}><CartesianGrid stroke="#E6EAF1" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fill: '#7D899C', fontSize: 10 }} tickLine={false} axisLine={false} /><YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} tick={{ fill: '#7D899C', fontSize: 10 }} tickLine={false} axisLine={false} /><Tooltip cursor={{ fill: '#F5F7FA' }} contentStyle={{ border: '1px solid #E6EAF1', borderRadius: 10, fontSize: 12 }} formatter={(value, name) => [name === 'Utilization' ? `${value}%` : value, name]} /><Bar dataKey="utilization" name="Utilization" fill="#346DF1" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
}
