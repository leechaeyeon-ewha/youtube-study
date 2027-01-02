import { notFound } from "next/navigation";
import SecurityCheckClient from "./SecurityCheckClient";

export default function ParentSecurityCheckPage() {
  if (process.env.VERCEL_ENV === "production") {
    notFound();
  }
  return <SecurityCheckClient />;
}