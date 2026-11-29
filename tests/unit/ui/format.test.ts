import { describe, expect, it } from "vitest";
import { formatPrice, formatWholeMoney, odometerToKm, speedText, tempText } from "@/components/format";

describe("odometerToKm", () => {
  it("keeps kilometres and converts miles to whole kilometres", () => {
    expect(odometerToKm(145000, "km")).toBe(145000);
    expect(odometerToKm(100000, "mi")).toBe(160934);
  });
});

describe("money", () => {
  it("shows estimates in whole units and part prices with cents", () => {
    expect(formatWholeMoney(473.75, "USD")).toBe("$474");
    expect(formatPrice(95, "USD")).toBe("$95.00");
    expect(formatWholeMoney(1135, "CAD")).toBe("CA$1,135");
  });
});

describe("snapshot readings", () => {
  it("follow the configured units", () => {
    expect(speedText(74, "metric")).toBe("74 km/h");
    expect(speedText(74, "imperial")).toBe("46 mph");
    expect(tempText(75, "metric")).toBe("75 °C");
    expect(tempText(75, "imperial")).toBe("167 °F");
  });
});
