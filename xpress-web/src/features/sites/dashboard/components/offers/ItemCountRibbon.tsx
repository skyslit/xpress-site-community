type ItemCountRibbonProps = {
  count: number
  className?: string
}

/** Swallowtail ribbon matching the Expo combo/offers item-count badge. */
export function ItemCountRibbon({ count, className }: ItemCountRibbonProps) {
  const label = `${count} item(s)`
  const textWidth = Math.ceil(label.length * 5.4) + 4
  const tip = 10
  const width = textWidth + tip
  const h = 22
  const r = 4
  const path = [
    `M${r},0`,
    `H${width}`,
    `L${width - tip},${h / 2}`,
    `L${width},${h}`,
    `H${r}`,
    `Q0,${h} 0,${h - r}`,
    `V${r}`,
    `Q0,0 ${r},0`,
    'Z',
  ].join(' ')
  const gradId = `item-count-ribbon-${count}-${textWidth}`

  return (
    <div
      className={
        className ??
        'pointer-events-none absolute top-1.5 left-1.5 z-[2]'
      }
    >
      <svg width={width} height={h} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#9F2064" />
            <stop offset="1" stopColor="#DE57E3" />
          </linearGradient>
        </defs>
        <path d={path} fill={`url(#${gradId})`} />
      </svg>
      <span
        className="absolute top-0 left-0 flex items-center justify-center pr-0.5 pl-1 font-plex text-[11px] font-semibold text-white"
        style={{ width: textWidth, height: h }}
      >
        {label}
      </span>
    </div>
  )
}
