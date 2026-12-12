// React dropdown used by the Job Openings filters (replaces native <select>).
// Accessible "select-only combobox": focus stays on the button while the
// arrow keys move through the options (aria-activedescendant).

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

import { cx } from "../../../../components/student/ui";

/**
 * options: [{ value, label }] (labels already translated).
 * The visible <label htmlFor={id}> names the button; give it id `${id}-label`
 * so the option list is named too.
 */
function SelectMenu({ id, value, options, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);

  const listId = `${id}-listbox`;
  const optionId = (index) => `${id}-option-${index}`;
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const selected = options[selectedIndex];

  // Close on a click or tap outside.
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Keep the highlighted option visible.
  useEffect(() => {
    if (open) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const openList = () => {
    setActive(selectedIndex);
    setOpen(true);
  };

  const choose = (index) => {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (event) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    const last = options.length - 1;
    if (event.key === "ArrowDown") setActive((index) => Math.min(last, index + 1));
    else if (event.key === "ArrowUp") setActive((index) => Math.max(0, index - 1));
    else if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(last);
    else if (event.key === "Enter" || event.key === " ") choose(active);
    else if (event.key === "Escape") setOpen(false);
    else if (event.key === "Tab") {
      setOpen(false);
      return;
    } else return;
    event.preventDefault();
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? optionId(active) : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={cx(
          "flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left leading-5 !text-[13px] !font-normal text-[#1F2933] outline-none transition-[border-color,box-shadow]",
          "hover:border-[#B9C9CC] focus-visible:border-[#06424B] focus-visible:ring-4 focus-visible:ring-[#FFAB0B]/20 disabled:cursor-not-allowed disabled:opacity-60",
          open ? "border-[#06424B] ring-4 ring-[#FFAB0B]/20" : "border-[#D5E0E2]"
        )}
      >
        <span className="min-w-0 break-words">{selected?.label}</span>
        <ChevronDown size={16} className={cx("shrink-0 text-[#607A7E] transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-auto rounded-xl border border-[#DCE7E5] bg-white p-1 shadow-[0_12px_28px_rgba(6,66,75,0.16)]"
        >
          {options.map((option, index) => {
            const isSelected = index === selectedIndex;
            return (
              <li
                key={option.value || "any"}
                id={optionId(index)}
                data-index={index}
                role="option"
                aria-selected={isSelected}
                onPointerEnter={() => setActive(index)}
                // Keep focus on the button so keyboard and screen readers stay in sync.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
                className={cx(
                  "flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] transition-colors",
                  isSelected ? "font-semibold text-[#06424B]" : "text-[#2F3E46]",
                  index === active ? "bg-[#EEF3F4]" : "bg-white"
                )}
              >
                <span className="min-w-0 break-words">{option.label}</span>
                {isSelected && <Check size={14} className="shrink-0 text-[#06424B]" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default SelectMenu;
