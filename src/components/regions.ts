// Regions offered on the new-appraisal form (#31). The value is what the parts search receives,
// so the California-style rules (US-CA and friends) can't be missed through a typo.
export type Region = { value: string; label: string };
export type RegionGroup = { country: string; regions: Region[] };

function group(country: string, code: string, subdivisions: string): RegionGroup {
  const regions = subdivisions.split(",").map((entry) => {
    const [sub, name] = entry.split(":");
    return { value: `${code}-${sub}`, label: name! };
  });
  return { country, regions: [{ value: code, label: `${country} (any)` }, ...regions] };
}

export const REGION_GROUPS: RegionGroup[] = [
  group(
    "Canada",
    "CA",
    "AB:Alberta,BC:British Columbia,MB:Manitoba,NB:New Brunswick,NL:Newfoundland and Labrador,NS:Nova Scotia," +
      "NT:Northwest Territories,NU:Nunavut,ON:Ontario,PE:Prince Edward Island,QC:Quebec,SK:Saskatchewan,YT:Yukon",
  ),
  group(
    "United States",
    "US",
    "AL:Alabama,AK:Alaska,AZ:Arizona,AR:Arkansas,CA:California,CO:Colorado,CT:Connecticut,DE:Delaware," +
      "DC:District of Columbia,FL:Florida,GA:Georgia,HI:Hawaii,ID:Idaho,IL:Illinois,IN:Indiana,IA:Iowa,KS:Kansas," +
      "KY:Kentucky,LA:Louisiana,ME:Maine,MD:Maryland,MA:Massachusetts,MI:Michigan,MN:Minnesota,MS:Mississippi," +
      "MO:Missouri,MT:Montana,NE:Nebraska,NV:Nevada,NH:New Hampshire,NJ:New Jersey,NM:New Mexico,NY:New York," +
      "NC:North Carolina,ND:North Dakota,OH:Ohio,OK:Oklahoma,OR:Oregon,PA:Pennsylvania,RI:Rhode Island," +
      "SC:South Carolina,SD:South Dakota,TN:Tennessee,TX:Texas,UT:Utah,VT:Vermont,VA:Virginia,WA:Washington," +
      "WV:West Virginia,WI:Wisconsin,WY:Wyoming",
  ),
];

/**
 * The option to preselect for the REGION setting. A setting that isn't in the list (another
 * country, say) is returned as `custom` so the form can still offer it as it is.
 */
export function regionDefault(setting: string): { value: string; custom: boolean } {
  const wanted = setting.trim().toUpperCase();
  const known = REGION_GROUPS.some((g) => g.regions.some((r) => r.value === wanted));
  return known ? { value: wanted, custom: false } : { value: setting.trim(), custom: true };
}
