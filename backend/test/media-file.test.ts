// 파일 올리기·내려받기 (button_action.md 3-5, #149): 실행 파일 거부, 내려받기 헤더·권한, 본문 파일 목록.
import { describe, expect, it } from "vitest";
import { contentDisposition, downloadAccess, extensionOf, isExecutable, type FileUse } from "../src/routes/media-file";
import { bodyMedia, postMediaIds, uniqueFileIds } from "../src/routes/posts-schema";
import type { TipTapDoc } from "@api/posts";

const bytes = (...parts: (number[] | string)[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));
const pdf = bytes("%PDF-1.7\n...");
const zip = bytes([0x50, 0x4b, 0x03, 0x04], "zipdata");

describe("실행 파일 거부", () => {
  it("문서·압축·사진 같은 보통 파일은 통과", () => {
    expect(isExecutable("보고서.pdf", pdf)).toBe(false);
    expect(isExecutable("자료.zip", zip)).toBe(false);
    expect(isExecutable("note.txt", bytes("hello"))).toBe(false);
    expect(isExecutable("이름없음", bytes("hello"))).toBe(false);
  });

  it("실행 파일 확장자는 대소문자와 상관없이 거부", () => {
    for (const name of ["setup.exe", "SETUP.EXE", "a.msi", "run.bat", "x.cmd", "s.ps1", "v.vbs", "app.jar", "a.apk", "lib.dll", "go.sh", "m.js", "x.scr", "a.tar.exe"]) {
      expect(isExecutable(name, pdf)).toBe(true);
    }
  });

  it("확장자를 바꿔도 앞부분 바이트가 실행 파일이면 거부(Windows MZ, Linux ELF, macOS Mach-O)", () => {
    expect(isExecutable("invoice.pdf", bytes("MZ", [0x90, 0x00]))).toBe(true);
    expect(isExecutable("photo.jpg", bytes([0x7f], "ELF", [2, 1]))).toBe(true);
    expect(isExecutable("doc.docx", bytes([0xcf, 0xfa, 0xed, 0xfe, 7, 0, 0, 1]))).toBe(true);
    expect(isExecutable("doc.docx", bytes([0xfe, 0xed, 0xfa, 0xcf]))).toBe(true);
    expect(isExecutable("data.dat", bytes([0xca, 0xfe, 0xba, 0xbe]))).toBe(true);
  });

  it("이름 끝 점·공백을 붙여도 거부(Windows는 저장할 때 지워서 그대로 실행됨, #152 리뷰)", () => {
    for (const name of ["run.bat.", "run.bat. ", "run.bat ...", "SETUP.EXE  ", "a.ps1.."]) expect(isExecutable(name, bytes("@echo off"))).toBe(true);
    expect(isExecutable("report.pdf.", pdf)).toBe(false);
  });

  it("확장자는 마지막 점 뒤만, 점으로 시작하거나 끝나면 없음", () => {
    expect(extensionOf("a.tar.GZ")).toBe("gz");
    expect(extensionOf(".bashrc")).toBe("");
    expect(extensionOf("name.")).toBe("");
  });
});

describe("내려받기 헤더 Content-Disposition", () => {
  it("한글 이름은 filename*에 UTF-8로, filename은 ASCII 대체", () => {
    const header = contentDisposition("제주 여행.pdf");
    expect(header).toBe(`attachment; filename="__ __.pdf"; filename*=UTF-8''%EC%A0%9C%EC%A3%BC%20%EC%97%AC%ED%96%89.pdf`);
  });

  it("RFC 5987: encodeURIComponent가 남기는 ' ( ) * 도 %27 %28 %29 %2A로 (#149 세웅님 제안)", () => {
    const header = contentDisposition("보고서 (최종)'s*.pdf");
    expect(header.split("filename*=UTF-8''")[1]).toBe("%EB%B3%B4%EA%B3%A0%EC%84%9C%20%28%EC%B5%9C%EC%A2%85%29%27s%2A.pdf");
    expect(header).toContain('filename="___ (__)\'s*.pdf"');
  });

  it("따옴표·역슬래시·줄바꿈이 헤더를 깨지 못함", () => {
    const header = contentDisposition('a"b\\c\r\nX-Evil: 1.txt');
    expect(header).not.toMatch(/[\r\n]/);
    expect(header.startsWith('attachment; filename="a_b_c__X-Evil: 1.txt"; filename*=UTF-8\'\'')).toBe(true);
  });
});

describe("내려받기 권한 (사진과 다르게 안 쓰인 파일은 주인만)", () => {
  const use = (over: Partial<FileUse> = {}): FileUse => ({ owner_id: "A", bound: 0, public_post: 0, reader_post: 0, ...over });

  it("아직 어느 글에도 안 쓰인 파일은 주인만", () => {
    expect(downloadAccess(use(), "A")).toBe("owner");
    expect(downloadAccess(use(), "B")).toBe("hidden");
    expect(downloadAccess(use(), null)).toBe("hidden");
  });

  it("공개 발행 글에 쓰인 파일은 누구나", () => {
    for (const viewer of [null, "A", "B"]) expect(downloadAccess(use({ bound: 1, public_post: 1 }), viewer)).toBe("everyone");
  });

  it("이웃·서로이웃 글에 쓰인 파일은 그 글을 읽을 수 있는 사람만(#245)", () => {
    expect(downloadAccess(use({ bound: 1, reader_post: 1 }), "B")).toBe("reader");
    expect(downloadAccess(use({ bound: 1 }), "B")).toBe("hidden");
    expect(downloadAccess(use({ reader_post: 1 }), "B")).toBe("hidden");
  });

  it("비공개·임시저장·휴지통 글에만 쓰인 파일은 주인만", () => {
    expect(downloadAccess(use({ bound: 1 }), "A")).toBe("owner");
    expect(downloadAccess(use({ bound: 1 }), "B")).toBe("hidden");
  });
});

describe("본문 파일 목록 (post_media 줄)", () => {
  const doc = (...nodes: object[]): TipTapDoc => ({ type: "doc", content: nodes as TipTapDoc["content"] });
  const file = (src: string) => ({ type: "file", attrs: { src, name: "a.pdf", size: 1 } });
  const image = (src: string) => ({ type: "image", attrs: { src } });

  it("file:<id>만, 처음 나온 순서대로 한 번씩", () => {
    const body = doc(file("file:f1"), image("photo:p1"), { type: "blockquote", content: [file("file:f2"), file("file:f1")] });
    expect(uniqueFileIds(body)).toEqual(["f1", "f2"]);
    expect(bodyMedia(body)).toEqual({ photos: ["p1"], files: ["f1", "f2"] });
  });

  it("post_media 줄은 사진·파일 id를 합쳐 한 번씩: 같은 id를 photo:·file:에 넣어도 기본 키가 겹치지 않음(#152 리뷰)", () => {
    const body = doc(image("photo:x"), file("file:x"), file("file:f1"));
    expect(postMediaIds(bodyMedia(body))).toEqual(["x", "f1"]);
  });
});
