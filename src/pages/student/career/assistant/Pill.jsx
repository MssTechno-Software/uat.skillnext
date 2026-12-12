// Small status / tag label used by the AI Career Assistant.

import { cx } from "../../../../components/student/ui";

const PILL_TONES = {
  teal: "bg-[#E8F0F1] text-[#06424B]",
  gold: "bg-[#FFF4D9] text-[#7A5200]",
  success: "bg-[#E5F3EC] text-[#1D6B45]",
  warning: "bg-[#FFF4D9] text-[#7A5200]",
  danger: "bg-[#FDECEC] text-[#A12C2C]",
  neutral: "bg-[#F4F7F7] text-[#4A5A5D] border border-[#E5E9EB]",
  solid: "bg-[#06424B] text-white",
  accent: "bg-[#FFAB0B] text-[#06424B]",
};

export function Pill({ tone = "teal", icon: Icon, children, className }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold leading-none", PILL_TONES[tone] || PILL_TONES.teal, className)}>
      {Icon && <Icon size={12} strokeWidth={2.2} aria-hidden="true" />}
      {children}
    </span>
  );
}
