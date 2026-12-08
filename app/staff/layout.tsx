import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "SeatTogether · Staff",
  description: "Live view of the Inha cafeteria tables for cafeteria staff",
};

export default function StaffLayout({ children }: { children: ReactNode }) {
  return children;
}
