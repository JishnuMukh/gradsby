const ITEMS = [
  { label: 'Longest prerequisite chain', mark: 'h-0 w-5 border-foam border-t-[3px]' },
  { label: 'Bottleneck', mark: 'size-3 rounded-[3px] bg-warn-wash' },
  { label: 'Needs a different term', mark: 'size-3 rounded-[3px] border border-stop bg-stop-wash' },
  {
    label: 'Course not chosen yet',
    mark: 'size-3 rounded-[3px] border border-rule-strong border-dashed bg-sheet',
  },
];

export function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 px-4 pb-2.5 text-[12px] text-foam-2">
      {ITEMS.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={item.mark} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
