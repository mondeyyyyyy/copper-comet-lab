import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    template: "%s - Contrail",
    default: "Contrail",
  },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
