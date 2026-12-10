import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "UnderRepoStand · Repository explorer",
  description:
    "Explore a public GitHub repository and trace each finding back to its source.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
