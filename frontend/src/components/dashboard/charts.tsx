function niceMax(value: number) {
  const step = value / 4;
  if (step <= 1) return 4;
  const size = 10 ** Math.floor(Math.log10(step));
  return ([1, 2, 3, 4, 5, 6, 8].find((n) => n * size >= step) ?? 10) * size * 4;
}

const compact = (value: number) =>
  value.toLocaleString("en", { notation: "compact", maximumFractionDigits: 1 });

export interface Datum {
  label: string;
  name?: string;
  value: number;
}

function ChartCard({
  title,
  note,
  empty,
  children,
}: {
  title: string;
  note: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <figure className="flex min-w-0 flex-col rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <figcaption>
        <h3 className="font-bold text-slate-900">{title}</h3>
        <p className="mt-0.5 text-xs text-slate-500">{note}</p>
      </figcaption>
      {empty ? (
        <p className="flex flex-1 items-center justify-center py-16 text-sm text-slate-500">
          Nothing in this period yet.
        </p>
      ) : (
        <div className="mt-6">{children}</div>
      )}
    </figure>
  );
}

export function ColumnChart({
  title,
  note,
  data,
  format = String,
}: {
  title: string;
  note: string;
  data: Datum[];
  format?: (value: number) => string;
}) {
  const top = niceMax(Math.max(0, ...data.map((d) => d.value)));

  return (
    <ChartCard title={title} note={note} empty={data.every((d) => !d.value)}>
      <div className="relative ml-10 h-48">
        {[1, 0.75, 0.5, 0.25, 0].map((part) => (
          <div
            key={part}
            aria-hidden
            style={{ bottom: `${part * 100}%` }}
            className="absolute inset-x-0 border-t border-slate-200"
          >
            <span className="absolute right-full -translate-y-1/2 pr-2 text-[11px] tabular-nums text-slate-500">
              {compact(top * part)}
            </span>
          </div>
        ))}
        <ul className="absolute inset-0 flex">
          {data.map((item, index) => (
            <li
              key={item.name ?? item.label}
              tabIndex={0}
              aria-label={`${item.name ?? item.label}: ${format(item.value)}`}
              className="group relative flex h-full min-w-0 flex-1 items-end justify-center rounded-lg outline-none hover:bg-slate-900/5 focus-visible:bg-slate-900/5"
            >
              <span
                style={{ height: `${(item.value / top) * 100}%` }}
                className="w-3/5 max-w-6 rounded-t bg-blue-600 transition-[height] duration-700 ease-out motion-reduce:transition-none starting:h-0!"
              />
              <span
                aria-hidden
                style={{ bottom: `calc(${(item.value / top) * 100}% + 8px)` }}
                className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-[#1E1248] px-2.5 py-1.5 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ${
                  index === 0
                    ? "left-0"
                    : index === data.length - 1
                      ? "right-0"
                      : ""
                }`}
              >
                <strong>{format(item.value)}</strong> {item.name ?? item.label}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div aria-hidden className="ml-10 mt-2 flex text-[11px] text-slate-500">
        {data.map((item) => (
          <span
            key={item.name ?? item.label}
            className="min-w-0 flex-1 truncate text-center"
          >
            {item.label}
          </span>
        ))}
      </div>
    </ChartCard>
  );
}

export function BarList({
  title,
  note,
  data,
}: {
  title: string;
  note: string;
  data: Datum[];
}) {
  const top = Math.max(1, ...data.map((d) => d.value));
  return (
    <ChartCard title={title} note={note} empty={data.every((d) => !d.value)}>
      <ul className="space-y-4">
        {data.map((item) => (
          <li key={item.label}>
            <div className="flex justify-between gap-3 text-sm">
              <span className="truncate text-slate-700">{item.label}</span>
              <strong className="tabular-nums text-slate-900">
                {item.value}
              </strong>
            </div>
            <div aria-hidden className="mt-1.5 h-2">
              <div
                style={{ width: `${(item.value / top) * 100}%` }}
                className="h-full rounded-r bg-blue-600 transition-[width] duration-700 ease-out motion-reduce:transition-none starting:w-0!"
              />
            </div>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}
