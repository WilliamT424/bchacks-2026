// Search and filter for the home list of past appraisals (issue #38). Pure, so it is easy to test.

export type FilterableAppraisal = {
  status: string;
  customerFirstName?: string | null;
  vehicle: { year: number; make: string; model: string; trim: string | null } | null;
  flagCounts: { high: number };
};

export type AppraisalFilter = { query: string; status: string; highOnly: boolean };

export const NO_FILTER: AppraisalFilter = { query: "", status: "all", highOnly: false };

export function isFiltering(f: AppraisalFilter): boolean {
  return f.query.trim() !== "" || f.status !== "all" || f.highOnly;
}

// Every word typed must appear in the year, make, model, trim or the customer's first name, in any order
// ("2014 jetta", "vw se", "priya").
export function filterAppraisals<T extends FilterableAppraisal>(list: T[], f: AppraisalFilter): T[] {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((a) => {
    if (f.status !== "all" && a.status !== f.status) return false;
    if (f.highOnly && a.flagCounts.high === 0) return false;
    if (words.length === 0) return true;
    const v = a.vehicle;
    const text = [v?.year ?? "", v?.make ?? "", v?.model ?? "", v?.trim ?? "", a.customerFirstName ?? ""].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

// The statuses present in the list, in first-seen order, for the status dropdown.
export function statusesIn(list: FilterableAppraisal[]): string[] {
  return [...new Set(list.map((a) => a.status))];
}
