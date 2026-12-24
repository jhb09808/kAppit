import { useEffect, useMemo } from "react";
import type { BusinessCategory, EventCategory, Gender, PersonType } from "../lib/types";
import { AGE_CEIL, AGE_FLOOR, NO_FILTERS, activeCount, type AdvFilters } from "../lib/filters";
import { BUSINESS_CATEGORY_LABEL, EVENT_CATEGORY_LABEL, PERSON_TYPE_LABEL } from "./Icon";
import "./FilterSheet.css";

interface Props {
  value: AdvFilters;
  regions: string[];
  /** Whether the VIEWER has opted into dating. Gates the gender and age section entirely. */
  dating: boolean;
  resultCount: number;
  onChange: (f: AdvFilters) => void;
  onClose: () => void;
}

const GENDERS: [Gender, string][] = [["woman", "Women"], ["man", "Men"], ["nonbinary", "Non-binary"]];

function Chips<T extends string>({ options, selected, onToggle }: {
  options: [T, string][]; selected: T[]; onToggle: (v: T) => void;
}) {
  return (
    <div className="fchips">
      {options.map(([v, label]) => (
        <button key={v} type="button" className={`fchip${selected.includes(v) ? " on" : ""}`} onClick={() => onToggle(v)}>{label}</button>
      ))}
    </div>
  );
}

function Seg<T extends string>({ options, value, onPick }: {
  options: [T, string][]; value: T; onPick: (v: T) => void;
}) {
  return (
    <div className="fseg">
      {options.map(([v, label]) => (
        <button key={v} type="button" className={value === v ? "on" : ""} onClick={() => onPick(v)}>{label}</button>
      ))}
    </div>
  );
}

function Switch({ label, note, on, onToggle }: { label: string; note?: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`fswitch${on ? " on" : ""}`} onClick={onToggle} aria-pressed={on}>
      <span><span className="fsl">{label}</span>{note && <small>{note}</small>}</span>
      <i />
    </button>
  );
}

export default function FilterSheet({ value, regions, dating, resultCount, onChange, onClose }: Props) {
  // controlled: every change applies straight away, so "Show N results" is always honest
  const f = value;
  const set = (patch: Partial<AdvFilters>) => onChange({ ...f, ...patch });
  const toggleIn = <T extends string>(list: T[], v: T) => list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const n = useMemo(() => activeCount(f, dating), [f, dating]);

  const personTypes = Object.entries(PERSON_TYPE_LABEL) as [PersonType, string][];
  const eventCats = Object.entries(EVENT_CATEGORY_LABEL) as [EventCategory, string][];
  const bizCats = Object.entries(BUSINESS_CATEGORY_LABEL) as [BusinessCategory, string][];

  return (
    <div className="fsbackdrop" onClick={onClose}>
      <div className="fsheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Filters">
        <header className="fshead">
          <h2 className="t-title">Filters</h2>
          <button className="fsx" onClick={onClose} aria-label="Close filters">×</button>
        </header>

        <div className="fsbody">
          <section>
            <div className="t-label">People</div>
            <p className="fshint">Where they're from</p>
            <Chips options={regions.map((r) => [r, r] as [string, string])} selected={f.regions} onToggle={(v) => set({ regions: toggleIn(f.regions, v) })} />
            <p className="fshint">What they're here for</p>
            <Chips options={personTypes} selected={f.personTypes} onToggle={(v) => set({ personTypes: toggleIn(f.personTypes, v) })} />
            {/* The "Verified only" switch was here, subtitled "Hosts and
                members with ID on file". No ID is collected anywhere and
                nothing sets is_verified, so the switch promised a check that
                does not exist and filtered everyone out. It comes back when
                verification means something; `verifiedOnly` stays in the
                filter type for that day. */}
          </section>

          {dating && (
            <section className="fsdating">
              <div className="t-label">Dating</div>
              <p className="fshint">Only people who are also open to dating, and only while you are.</p>
              <Chips options={GENDERS} selected={f.genders} onToggle={(v) => set({ genders: toggleIn(f.genders, v) })} />
              <div className="fsage">
                <label>
                  <span className="fsl">From</span>
                  <input type="number" min={AGE_FLOOR} max={f.ageMax} value={f.ageMin}
                    onChange={(e) => set({ ageMin: Math.min(Math.max(AGE_FLOOR, +e.target.value || AGE_FLOOR), f.ageMax) })} />
                </label>
                <label>
                  <span className="fsl">To</span>
                  <input type="number" min={f.ageMin} max={AGE_CEIL} value={f.ageMax}
                    onChange={(e) => set({ ageMax: Math.max(Math.min(AGE_CEIL, +e.target.value || AGE_CEIL), f.ageMin) })} />
                </label>
              </div>
            </section>
          )}

          <section>
            <div className="t-label">Events</div>
            <p className="fshint">Seats</p>
            <Seg options={[["any", "Any"], ["available", "Seats left"], ["full", "Full"], ["sabit", "Sabit open"]] as ["any" | "available" | "full" | "sabit", string][]}
              value={f.seats} onPick={(v) => set({ seats: v })} />
            <p className="fshint">When</p>
            <Seg options={[["any", "Any time"], ["today", "Today"], ["week", "This week"]] as ["any" | "today" | "week", string][]}
              value={f.whenIn} onPick={(v) => set({ whenIn: v })} />
            <p className="fshint">Kind</p>
            <Chips options={eventCats} selected={f.eventCats} onToggle={(v) => set({ eventCats: toggleIn(f.eventCats, v) })} />
            <Switch label="Open to everyone" note="Hide events limited to the host's kapits" on={f.openToEveryone} onToggle={() => set({ openToEveryone: !f.openToEveryone })} />
          </section>

          <section>
            <div className="t-label">Businesses</div>
            <Chips options={bizCats} selected={f.bizCats} onToggle={(v) => set({ bizCats: toggleIn(f.bizCats, v) })} />
            <Switch label="Open now" on={f.openNow} onToggle={() => set({ openNow: !f.openNow })} />
            <Switch label="Filipino-owned" on={f.filipinoOwned} onToggle={() => set({ filipinoOwned: !f.filipinoOwned })} />
          </section>
        </div>

        <footer className="fsfoot">
          <button className="btn btn-ghost" onClick={() => onChange(NO_FILTERS)} disabled={n === 0}>Clear all</button>
          <button className="btn btn-primary" onClick={onClose}>
            Show {resultCount} {resultCount === 1 ? "result" : "results"}
          </button>
        </footer>
      </div>
    </div>
  );
}
