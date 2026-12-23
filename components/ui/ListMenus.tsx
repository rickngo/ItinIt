import { useId } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronsDownUp, ChevronsUpDown, Rows3 } from "lucide-react";
import { ViewMenu } from "./ViewMenu";

type Choices<T extends string> = { value: T; label: string }[];

/** One choice out of several, listed like the checkboxes in the filters. */
function PickOne<T extends string>({
  label,
  choices,
  value,
  choose,
}: {
  label: string;
  choices: Choices<T>;
  value: T;
  choose: (value: T) => void;
}) {
  const name = useId();
  return (
    <div className="menu-choices" role="radiogroup" aria-label={label}>
      {choices.map((c) => (
        <label key={c.value}>
          <input type="radio" name={name} checked={c.value === value} onChange={() => choose(c.value)} />
          {c.label}
        </label>
      ))}
    </div>
  );
}

type SortProps<T extends string> = {
  choices: Choices<T>;
  value: T;
  descending: boolean;
  change: (value: T, descending: boolean) => void;
};

function SortChoices<T extends string>({ choices, value, descending, change }: SortProps<T>) {
  return (
    <>
      {choices.length > 1 && (
        <PickOne
          label="Sort by"
          choices={choices}
          value={value}
          choose={(next) => change(next, descending)}
        />
      )}
      <PickOne
        label="Order"
        choices={[
          { value: "ascending", label: "Ascending" },
          { value: "descending", label: "Descending" },
        ]}
        value={descending ? "descending" : "ascending"}
        choose={(next) => change(value, next === "descending")}
      />
    </>
  );
}

const chosenLabel = <T extends string>(choices: Choices<T>, value: T) =>
  choices.find((c) => c.value === value)?.label ?? "";

const directionName = (descending: boolean) => (descending ? "Descending" : "Ascending");

/** The first choice is the usual order, so the button names only another one. */
export function SortMenu<T extends string>(props: SortProps<T>) {
  const { choices, value, descending } = props;
  const Icon = descending ? ArrowDownWideNarrow : ArrowUpNarrowWide;
  const changed = descending || value !== choices[0]?.value;
  return (
    <ViewMenu
      label="Sort"
      text="Sort"
      icon={<Icon size={16} data-hint={directionName(descending)} />}
      choice={changed ? chosenLabel(choices, value) : ""}
    >
      <SortChoices {...props} />
    </ViewMenu>
  );
}

/** The same choices as a row inside the Library's menu. */
export function SortRow<T extends string>(props: SortProps<T>) {
  const Icon = props.descending ? ArrowDownWideNarrow : ArrowUpNarrowWide;
  return (
    <details>
      <summary className="library-view-row">
        <span>Sort</span>
        <b>
          {chosenLabel(props.choices, props.value)}{" "}
          <Icon size={14} data-hint={directionName(props.descending)} />
        </b>
      </summary>
      <div className="library-facet">
        <SortChoices {...props} />
      </div>
    </details>
  );
}

export function GroupMenu<T extends string>({
  choices,
  value,
  choose,
  folding,
  expand,
  collapse,
}: {
  choices: Choices<T>;
  value: T | "";
  choose: (value: T | "") => void;
  /** Whether there are groups to open and close now. */
  folding: boolean;
  expand: () => void;
  collapse: () => void;
}) {
  const all: Choices<T | ""> = [{ value: "", label: "None" }, ...choices];
  return (
    <ViewMenu
      label="Group"
      text="Group"
      icon={<Rows3 size={16} />}
      choice={value && chosenLabel(choices, value)}
    >
      <PickOne label="Group by" choices={all} value={value} choose={choose} />
      <div className="menu-choices">
        <button type="button" className="activity-link" disabled={!folding} onClick={expand}>
          <ChevronsUpDown size={16} /> Expand all
        </button>
        <button type="button" className="activity-link" disabled={!folding} onClick={collapse}>
          <ChevronsDownUp size={16} /> Collapse all
        </button>
      </div>
    </ViewMenu>
  );
}
