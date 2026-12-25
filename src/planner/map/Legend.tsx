const ITEMS = [
  { label: 'Longest prerequisite chain', mark: 'h-0 w-5 border-ink border-t-2' },
  { label: 'Bottleneck', mark: 'size-2.5 border border-warn bg-warn-wash' },
  { label: 'Needs a different term', mark: 'size-2.5 border border-stop bg-stop-wash' },
  { label: 'Course not chosen yet', mark: 'size-2.5 border border-rule-strong border-dashed' },
];

export function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-5 border-rule border-t px-4 py-1.5 text-[12px] text-ink-2">
      {ITEMS.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={item.mark} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
