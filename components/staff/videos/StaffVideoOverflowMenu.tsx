"use client";

import StaffOverflowMenu, {
  type StaffOverflowMenuItem,
} from "@/components/staff/StaffOverflowMenu";

export type StaffVideoMenuItem = StaffOverflowMenuItem;

type StaffVideoOverflowMenuProps = {
  items: StaffVideoMenuItem[];
  ariaLabel?: string;
};

export default function StaffVideoOverflowMenu(props: StaffVideoOverflowMenuProps) {
  return <StaffOverflowMenu {...props} />;
}