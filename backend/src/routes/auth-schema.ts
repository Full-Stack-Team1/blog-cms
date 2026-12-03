// Inputs of 회원가입·로그인 (명세 (2)-필수1, button_action.md 0절 "로그인"·9절). No Workers imports, so it is unit-tested.
import { z } from "zod";

/** Longest address a mail system accepts (RFC 5321). The users table checks the same number. */
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
/** bcrypt reads only the first 72 bytes; a longer password is refused instead of being cut without telling. */
export const PASSWORD_MAX_BYTES = 72;

/** One answer for "no such email" and "wrong password", so the screen does not tell which one exists. */
export const LOGIN_FAILED = "이메일 또는 비밀번호가 맞지 않아요.";
export const EMAIL_TAKEN = "이미 가입한 이메일이에요.";

const Email = z
  .string({ error: "이메일을 글자로 보내 주세요." })
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX, `이메일은 ${EMAIL_MAX}자까지 쓸 수 있어요.`)
  .pipe(z.email("이메일 형식이 올바르지 않아요."));

/** Not trimmed: spaces are part of the password. */
const PasswordText = z
  .string({ error: "비밀번호를 글자로 보내 주세요." })
  .refine((value) => new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES, {
    message: `비밀번호가 너무 길어요(영문 ${PASSWORD_MAX_BYTES}자, 한글 24자까지).`,
  });

export const SignupBody = z.strictObject({
  email: Email,
  password: PasswordText.check(z.minLength(PASSWORD_MIN, `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`)),
});

/** Login does not apply the 8-character rule: a wrong password of any length gets the same 401. */
export const LoginBody = z.strictObject({
  email: Email,
  password: PasswordText.check(z.minLength(1, "비밀번호를 입력해 주세요.")),
});
