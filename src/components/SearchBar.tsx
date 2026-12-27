import { Icon } from "./Icon";
import "./SearchBar.css";

/**
 * One search bar, four screens, four different meanings.
 *
 * Each screen passes its own placeholder and does its own filtering, because
 * "search" here is not one index: on the map it means people and places near
 * you, in chats it means something somebody said. A single global search that
 * tried to span those would be worse at all of them, and would have to decide
 * what to do when your own messages and a stranger's profile both match.
 *
 * Not on You. There is nothing to find on your own settings screen that
 * scrolling will not reach faster.
 */
export default function SearchBar({
  value, onChange, placeholder, autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="srch">
      <span className="srchicon" aria-hidden="true"><Icon name="search" size={18} /></span>
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button type="button" className="srchx" aria-label="Clear search"
                onClick={() => onChange("")}>×</button>
      )}
    </div>
  );
}
