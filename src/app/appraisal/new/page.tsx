import { config } from "@/lib/config";
import { NewAppraisalForm } from "./NewAppraisalForm";

// Read UNITS, CURRENCY and REGION when the page is requested, not when it is built.
export const dynamic = "force-dynamic";

export default function NewAppraisalPage() {
  return (
    <NewAppraisalForm defaultUnit={config.UNITS === "metric" ? "km" : "mi"} currency={config.CURRENCY} defaultRegion={config.REGION} />
  );
}
