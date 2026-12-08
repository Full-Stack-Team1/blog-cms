// 공통 오류 처리: 주소의 잘못된 %는 400, 모르는 오류는 그대로 500.
import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/http/errors";
import { errorHandler } from "../src/http/error-handler";

const answer = (err: unknown) => {
  const sent: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(body: unknown) {
      sent.body = body;
      return this;
    },
  } as unknown as Response;
  errorHandler(err, {} as Request, res, (() => undefined) as NextFunction);
  return sent;
};

/** The error the router throws for /api/posts/%E0%A4%A (router lib/layer.js decodeParam). */
const routerUriError = () => {
  try {
    decodeURIComponent("%E0%A4%A");
  } catch (error) {
    return Object.assign(error as URIError, { message: "Failed to decode param '%E0%A4%A'", status: 400, statusCode: 400 });
  }
  throw new Error("decodeURIComponent가 오류를 던지지 않았다");
};

describe("errorHandler", () => {
  it("주소의 잘못된 %는 400 VALIDATION_FAILED", () => {
    expect(answer(routerUriError())).toEqual({ status: 400, body: { error: "주소를 확인해 주세요.", code: "VALIDATION_FAILED" } });
  });

  it("코드 안에서 난 URIError(status 없음)와 모르는 오류는 그대로 500", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const err of [new URIError("URI malformed"), new Error("boom"), Object.assign(new Error("x"), { status: 400 })]) {
      expect(answer(err)).toMatchObject({ status: 500, body: { code: "INTERNAL" } });
    }
    quiet.mockRestore();
  });

  it("ApiError와 JSON 오류는 전과 같다", () => {
    expect(answer(new ApiError(404, "NOT_FOUND", "글을 찾을 수 없습니다."))).toEqual({
      status: 404,
      body: { error: "글을 찾을 수 없습니다.", code: "NOT_FOUND" },
    });
    expect(answer({ type: "entity.parse.failed" })).toMatchObject({ status: 400, body: { code: "INVALID_JSON" } });
    expect(answer({ type: "entity.too.large" })).toMatchObject({ status: 413, body: { code: "PAYLOAD_TOO_LARGE" } });
  });
});
