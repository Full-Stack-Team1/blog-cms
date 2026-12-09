// 길찾기 (api/places.ts): inputs, limits and turning the Naver·TMAP·Google answers into routes (harugil 경로 기능).
import { describe, expect, it } from "vitest";
import {
  LIMITS, decodePolyline, fromGoogleRoute, fromNaverDriving, fromTmapWalking, googleSteps, parseMode, parsePoint, periods, pointKey, routeQuota,
} from "../src/routes/place-route-schema";

describe("inputs", () => {
  it("points are lat,lng inside the globe", () => {
    expect(parsePoint("36.3504,127.3845", "to")).toEqual({ lat: 36.3504, lng: 127.3845 });
    expect(() => parsePoint("91,10", "to")).toThrow();
    expect(() => parsePoint("abc", "to")).toThrow();
    expect(() => parsePoint(undefined, "from")).toThrow();
  });
  it("mode is transit, driving or walking", () => {
    expect(parseMode("walking")).toBe("walking");
    expect(() => parseMode("bike")).toThrow();
  });
  it("same place within ~1m shares one saved route", () => {
    expect(pointKey({ lat: 36.350412, lng: 127.384548 })).toBe(pointKey({ lat: 36.350414, lng: 127.384551 }));
  });
  it("days are counted in Korea time; Google search in Pacific time", () => {
    const t = new Date("2026-12-09T16:00:00Z");
    expect(periods(t, "odsay").day).toBe("2026-12-10");
    expect(periods(t, "googleSearch").day).toBe("2026-12-09");
    expect(periods(t, "odsay").month).toBe("2026-12");
  });
  it("each route uses its provider's limit", () => {
    expect(routeQuota("naver", "driving")).toBe("naverDirections");
    expect(routeQuota("naver", "walking")).toBe("tmapPedestrian");
    expect(routeQuota("naver", "transit")).toBe("odsay");
    expect(routeQuota("google", "walking")).toBe("googleRoutes");
    expect(LIMITS.googleSearch.month! <= 5000).toBe(true);
  });
});

describe("answers", () => {
  it("naver driving: minutes, meters, toll and path", () => {
    const r = fromNaverDriving({ code: 0, route: { trafast: [{
      summary: { duration: 600000, distance: 4200, tollFare: 0 },
      path: [[127.38, 36.35], [127.39, 36.36]], guide: [{ instructions: "<b>우회전</b>", distance: 100 }],
    }] } });
    expect(r).toMatchObject({ status: "ok", mode: "driving", minutes: 10, meters: 4200, fare: 0 });
    expect(r.paths[0]).toEqual([{ lng: 127.38, lat: 36.35 }, { lng: 127.39, lat: 36.36 }]);
    expect(r.steps[0].text).toBe("우회전");
    expect(() => fromNaverDriving({ code: 1 })).toThrow();
  });
  it("tmap walking: lines become the path, points the steps", () => {
    const r = fromTmapWalking({ features: [
      { geometry: { type: "Point", coordinates: [127.38, 36.35] }, properties: { totalTime: 300, totalDistance: 400, description: "직진" } },
      { geometry: { type: "LineString", coordinates: [[127.38, 36.35], [127.381, 36.351]] }, properties: {} },
    ] });
    expect(r).toMatchObject({ status: "ok", minutes: 5, meters: 400 });
    expect(r.paths).toHaveLength(1);
    expect(r.steps).toEqual([{ text: "직진" }]);
    expect(() => fromTmapWalking({ features: [] })).toThrow();
  });
  it("google polyline decodes", () => {
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC")).toEqual([{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }]);
  });
  it("google route: transit steps keep line, stops and colour; bad colours dropped", () => {
    const route = {
      duration: "1800s", distanceMeters: 9000, polyline: { encodedPolyline: "_p~iF~ps|U_ulLnnqC" },
      travelAdvisory: { transitFare: { currencyCode: "KRW", units: "1500" } },
      legs: [{ steps: [
        { travelMode: "WALK", staticDuration: "120s", distanceMeters: 100 },
        { travelMode: "TRANSIT", staticDuration: "900s", transitDetails: {
          stopDetails: { departureStop: { name: "시청역" }, arrivalStop: { name: "대전역" } }, stopCount: 5,
          transitLine: { nameShort: "1호선", color: "#2b6db5", textColor: "url(x)" },
        } },
      ] }],
    };
    const r = fromGoogleRoute({ routes: [route] }, "transit");
    expect(r).toMatchObject({ status: "ok", minutes: 30, meters: 9000, fare: 1500 });
    expect(r.steps[0].text).toBe("시청역까지 걷기");
    expect(r.steps[1]).toMatchObject({ kind: "transit", line: "1호선", from: "시청역", to: "대전역", stops: 5, lineColor: "#2b6db5" });
    expect(r.steps[1].lineTextColor).toBeUndefined();
    expect(googleSteps({})).toEqual([]);
    expect(() => fromGoogleRoute({ routes: [] }, "driving")).toThrow();
  });
});
