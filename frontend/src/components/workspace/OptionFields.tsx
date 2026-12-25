import type { ToolDef, ToolOptionDef } from "../../config/tools";

export type Config = Record<string, any>;

/** Every text field. The focus outline comes from theme.css. */
export const inputClass = "w-full px-3 py-2 rounded-md border border-foreground/60 bg-card text-sm text-foreground placeholder:text-muted-foreground transition-colors disabled:opacity-60 pointer-coarse:min-h-11 pointer-coarse:text-base";

export const defaultConfig = (tool: ToolDef): Config => Object.fromEntries(tool.options.map(o => [o.id, o.defaultValue]));

export const visibleOptions = (tool: ToolDef, config: Config) =>
  tool.options.filter(o => !o.showIf || o.showIf.values.includes(String(config[o.showIf.option])));

/** Only what's on screen and filled in is sent to the server. */
export function configToSend(tool: ToolDef, config: Config): Config {
  const out: Config = {};
  for (const o of visibleOptions(tool, config)) {
    const v = config[o.id];
    if (v !== "" && v !== undefined && v !== null) out[o.id] = v;
  }
  return out;
}

/** A set of choices, one of which is on. */
export function Choices({ label, name, choices, value, onChange, disabled }: {
  label: string; name: string; choices: { value: string; label: string; hint?: string }[]; value: string; onChange: (v: string) => void; disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-semibold text-foreground mb-2">{label}</legend>
      <div className="rounded-lg border border-foreground/15 divide-y divide-foreground/10 overflow-hidden">
        {choices.map(c => (
          <label key={c.value} className={`flex items-center gap-2.5 px-3 py-2.5 pointer-coarse:min-h-11 cursor-pointer text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-primary ${value === c.value ? "bg-primary/[0.08]" : "hover:bg-foreground/[0.03]"}`}>
            <input type="radio" name={name} value={c.value} checked={value === c.value} onChange={() => onChange(c.value)} className="accent-primary" />
            <span className="font-medium text-foreground">{c.label}</span>
            {c.hint && <span className="ml-auto text-xs text-foreground/65 text-right">{c.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function NumberField({ id, label, unit, value, onChange, min, max, placeholder, disabled }: {
  id: string; label: string; unit?: string; value: number | ""; onChange: (v: number | "") => void; min?: number; max?: number; placeholder?: string; disabled?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-foreground mb-1.5">{label}</label>
      <div className="relative">
        <input id={id} type="number" inputMode="numeric" min={min} max={max} value={value} disabled={disabled} placeholder={placeholder}
          onChange={e => onChange(e.target.value === "" ? "" : Number(e.target.value))} className={`font-data ${inputClass} ${unit ? "pr-9" : ""}`} />
        {unit && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-foreground/60 pointer-events-none">{unit}</span>}
      </div>
    </div>
  );
}

function Slider({ opt, value, onChange, disabled }: { opt: ToolOptionDef; value: number; onChange: (v: number) => void; disabled?: boolean }) {
  const min = opt.min ?? 0, max = opt.max ?? 100;
  const filled = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <label htmlFor={`opt-${opt.id}`} className="text-sm font-semibold text-foreground">{opt.label}</label>
        <output htmlFor={`opt-${opt.id}`} className="font-data text-sm text-foreground">{value}{opt.unit}</output>
      </div>
      <input id={`opt-${opt.id}`} type="range" min={opt.min} max={opt.max} step={opt.step ?? 1} value={value} disabled={disabled}
        onChange={e => onChange(Number(e.target.value))} style={{ background: `linear-gradient(to right, var(--primary) ${filled}%, var(--switch-background) ${filled}%) center / 100% 6px no-repeat` }}
        className="block w-full h-7 pointer-coarse:h-11 rounded-md appearance-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:shadow-sm [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary" />
    </div>
  );
}

/** Draws a tool's settings from its definition in config/tools.ts. */
export function OptionFields({ tool, config, onChange, disabled }: { tool: ToolDef; config: Config; onChange: (c: Config) => void; disabled?: boolean }) {
  const set = (id: string, v: any) => onChange({ ...config, [id]: v });
  return (
    <>
      {visibleOptions(tool, config).map(o => {
        const value = config[o.id] ?? o.defaultValue;
        if (o.type === "radio") return <Choices key={o.id} label={o.label} name={o.id} choices={o.choices ?? []} value={value} onChange={v => set(o.id, v)} disabled={disabled} />;
        if (o.type === "slider") return <Slider key={o.id} opt={o} value={value} onChange={v => set(o.id, v)} disabled={disabled} />;
        if (o.type === "number") return <NumberField key={o.id} id={`opt-${o.id}`} label={o.label} unit={o.unit} min={o.min} max={o.max} placeholder={o.placeholder} value={value} onChange={v => set(o.id, v)} disabled={disabled} />;
        return null;
      })}
    </>
  );
}
