// Shared sizes for the floating action dock (FloatingActionDock.jsx).

// Slot sizes: each equals its control's ball, so both balls share one column.
export const DOCK_SLOT = { primary: "h-[52px] w-[52px]", secondary: "h-11 w-11" };

// Right padding that keeps page content out from under the dock on tablet and
// desktop (dock right offset + primary ball width + breathing room).
// Phones keep the full width; there the dock floats over content and pages add
// bottom clearance instead.
export const DOCK_GUTTER = "md:pr-16 lg:pr-14";
