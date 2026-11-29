import { redirect } from "next/navigation";

export default async function AppraisalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/appraisal/${id}/findings`);
}
