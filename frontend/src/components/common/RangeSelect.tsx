export function RangeSelect({ value, onChange, options = [7, 14, 30, 90] }: { value: number; onChange: (v: number) => void; options?: number[] }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span>Range</span>
      <select className="input w-auto py-1.5" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map((d) => (
          <option key={d} value={d}>Last {d} days</option>
        ))}
      </select>
    </label>
  );
}
