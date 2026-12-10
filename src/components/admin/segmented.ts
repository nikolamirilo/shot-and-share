import { tabButtonClass, type TabShape } from "@/components/ui/tabs/styles";
import { cx } from "@/utils/cx";

export const SEGMENTED: TabShape = {
  rail: false,
  segmented: true,
  bar: false,
  sticky: false,
};

export function segmentLinkClass(selected: boolean): string {
  return cx(
    tabButtonClass(SEGMENTED, { selected, raised: false, order: false }),
    "inline-flex items-center justify-center",
  );
}
