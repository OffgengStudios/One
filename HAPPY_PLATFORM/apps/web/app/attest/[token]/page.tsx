import type { Metadata } from "next";
import { AttestationForm } from "@/components/attestation-form";

export const metadata: Metadata = {
  title: "Confirm first pay | HAPPY",
  robots: { index: false, follow: false },
};

export default async function AttestPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <AttestationForm token={token} />;
}
